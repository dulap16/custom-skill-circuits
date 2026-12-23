// Course data model, parsing, validation and progress logic.
// Shared by the web app and by `npm run validate`, so the rules live in one place.
import { Document, YAMLMap, YAMLSeq, parse as parseYaml } from 'yaml';

export const TASK_KINDS = ['read', 'watch', 'exercise', 'practice', 'build', 'reflect', 'explain', 'quiz'] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

export const NODE_TYPES = ['concept', 'exercise', 'project', 'checkpoint'] as const;
export type NodeType = (typeof NODE_TYPES)[number];

export interface Task {
  id: string;
  text: string;
  kind?: TaskKind;
  minutes?: number;
  url?: string;
  /** Book this task uses: an id from books.yaml. */
  book?: string;
  /** Where in the book: "4", "4.3", "A.2". The first one is where the link opens. */
  sections?: string[];
  /** Explain tasks: what a full explanation covers. For the sceptic; shown once it's done. */
  points?: string[];
  /** Extra: shown, but never needed to finish the node. In a choice, set it on the group. */
  optional?: boolean;
}

/** Satisfied when ANY one of its options is checked. */
export interface AnyOfGroup {
  label?: string;
  anyOf: Task[];
  optional?: boolean;
}

export type TaskItem = Task | AnyOfGroup;

export interface CourseNode {
  id: string;
  title: string;
  /** 1-2 sentences on why this node is worth doing. */
  why?: string;
  type: NodeType;
  module?: string;
  requires: string[];
  tasks: TaskItem[];
  /** Extra: never locks other nodes, and isn't counted in progress or planned for a deadline. */
  optional?: boolean;
}

export interface Module {
  id: string;
  title: string;
  color?: string;
}

/** "Have these nodes (and everything they need) done by this date." */
export interface Deadline {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  nodes: string[];
}

export interface Course {
  id: string;
  title: string;
  description?: string;
  goal?: string;
  modules: Module[];
  deadlines: Deadline[];
  nodes: CourseNode[];
}

export const isGroup = (item: TaskItem): item is AnyOfGroup => 'anyOf' in item;

export const allTasks = (node: CourseNode): Task[] =>
  node.tasks.flatMap((item) => (isGroup(item) ? item.anyOf : [item]));

/** The items that must be done to finish the node. */
export const requiredItems = (node: CourseNode): TaskItem[] => node.tasks.filter((item) => !item.optional);

/**
 * The nodes that really lock `node`. An optional prerequisite draws an arrow but never
 * locks; whatever it needs itself still does.
 */
export function blockers(node: CourseNode, byId: Map<string, CourseNode>): string[] {
  const out = new Set<string>();
  const seen = new Set<string>();
  const stack = [...node.requires];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const r = byId.get(id);
    if (r?.optional) stack.push(...r.requires);
    else out.add(id);
  }
  return [...out];
}

// ---------------------------------------------------------------- parsing

export interface Issue {
  level: 'error' | 'warning';
  where: string;
  message: string;
}

export const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** A chapter or section number in a book: 4, 4.3, 2.1.3, A, A.2 */
export const SECTION_RE = /^(\d+|[A-Z])(\.\d+)*$/;
const NODE_KEYS = new Set(['id', 'title', 'type', 'module', 'requires', 'why', 'tasks', 'optional']);
const SEARCH_URL_RE = /youtube\.com\/results|google\.[a-z.]+\/search|bing\.com\/search|duckduckgo\.com\/\?/i;

/** Parse YAML text into a Course and report problems. Never throws. */
export function parseCourse(text: string, source = 'course'): { course: Course | null; issues: Issue[] } {
  const issues: Issue[] = [];
  const err = (where: string, message: string) => issues.push({ level: 'error', where, message });
  const warn = (where: string, message: string) => issues.push({ level: 'warning', where, message });

  let raw: any;
  try {
    raw = parseYaml(text);
  } catch (e) {
    err(source, `YAML does not parse: ${(e as Error).message}`);
    return { course: null, issues };
  }
  if (!raw || typeof raw !== 'object') {
    err(source, 'file is empty or not a mapping');
    return { course: null, issues };
  }

  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : undefined);

  const course: Course = {
    id: str(raw.id) ?? '',
    title: str(raw.title) ?? '',
    description: str(raw.description),
    goal: str(raw.goal),
    modules: [],
    deadlines: [],
    nodes: [],
  };
  if (!ID_RE.test(course.id)) err(source, `course id "${course.id}" must be kebab-case`);
  if (!course.title) err(source, 'course needs a title');

  for (const [i, m] of (Array.isArray(raw.modules) ? raw.modules : []).entries()) {
    const mod: Module = { id: str(m?.id) ?? '', title: str(m?.title) ?? '', color: str(m?.color) };
    if (!ID_RE.test(mod.id)) err(`${source} modules[${i}]`, `module id "${mod.id}" must be kebab-case`);
    if (!mod.title) err(`${source} modules[${i}]`, 'module needs a title');
    course.modules.push(mod);
  }
  const moduleIds = new Set(course.modules.map((m) => m.id));

  const parseOptional = (v: unknown, where: string): true | undefined => {
    if (v !== undefined && typeof v !== 'boolean') err(where, 'optional must be true or false');
    return v === true ? true : undefined;
  };

  const parseTask = (t: any, where: string, seen: Set<string>): Task | null => {
    if (!t || typeof t !== 'object') {
      err(where, 'task must be a mapping with id and text');
      return null;
    }
    const task: Task = { id: str(t.id) ?? '', text: str(t.text) ?? '' };
    if (!ID_RE.test(task.id)) err(where, `task id "${task.id}" must be kebab-case`);
    else if (seen.has(task.id)) err(where, `duplicate task id "${task.id}" in this node`);
    seen.add(task.id);
    if (!task.text) err(where, 'task needs text');
    if (t.kind !== undefined) {
      if ((TASK_KINDS as readonly string[]).includes(t.kind)) task.kind = t.kind;
      else err(where, `kind "${t.kind}" is not one of ${TASK_KINDS.join(', ')}`);
    } else warn(where, `task "${task.id}" has no kind`);
    if (t.minutes !== undefined) {
      if (typeof t.minutes === 'number' && t.minutes > 0) task.minutes = t.minutes;
      else err(where, 'minutes must be a positive number');
    } else warn(where, `task "${task.id}" has no minutes estimate`);
    if (t.url !== undefined) task.url = str(t.url);
    if (task.url && !/^https?:\/\//i.test(task.url)) warn(where, `task "${task.id}" url should start with https://`);
    if (task.url && SEARCH_URL_RE.test(task.url)) warn(where, `task "${task.id}" links to a search page; link the video or page itself`);
    task.optional = parseOptional(t.optional, where);
    if (t.book !== undefined) {
      task.book = str(t.book) ?? '';
      if (!ID_RE.test(task.book)) err(where, `book "${t.book}" must be a book id (kebab-case, see books.yaml)`);
    }
    if (t.sections !== undefined) {
      const raws: unknown[] = Array.isArray(t.sections) ? t.sections : [t.sections];
      // Unquoted, YAML reads 4.10 as the number 4.1, so only text and whole numbers are safe.
      if (raws.some((s) => typeof s === 'number' && !Number.isInteger(s))) err(where, 'put quotes around section numbers: sections: ["4.3"]');
      else {
        const sections = raws.map((s) => String(s).trim());
        const bad = sections.filter((s) => !SECTION_RE.test(s));
        if (bad.length) err(where, `sections must be numbers like "4", "4.3" or "A.2", not ${bad.map((b) => `"${b}"`).join(', ')}`);
        else if (sections.length) task.sections = sections;
      }
      if (t.book === undefined) warn(where, `task "${task.id}" has sections but no book`);
    }
    if (t.points !== undefined) {
      if (Array.isArray(t.points) && t.points.length && t.points.every((p: unknown) => str(p))) task.points = t.points.map((p: string) => p.trim());
      else err(where, 'points must be a list of texts');
      if (task.kind !== 'explain') warn(where, `task "${task.id}" has points, which only explain tasks use`);
    } else if (task.kind === 'explain') warn(where, `explain task "${task.id}" has no points, so the sceptic has nothing to check against`);
    if (task.text.length > 140) warn(where, `task "${task.id}" text is long (${task.text.length} chars); keep it to one direct line`);
    return task;
  };

  const rawNodes = Array.isArray(raw.nodes) ? raw.nodes : [];
  if (rawNodes.length === 0) err(source, 'course has no nodes');
  const nodeIds = new Set<string>();

  for (const [i, n] of rawNodes.entries()) {
    const where = `${source} node "${str(n?.id) ?? i}"`;
    const node: CourseNode = {
      id: str(n?.id) ?? '',
      title: str(n?.title) ?? '',
      why: str(n?.why),
      type: 'concept',
      module: str(n?.module),
      requires: Array.isArray(n?.requires) ? n.requires.map(String) : [],
      tasks: [],
      optional: parseOptional(n?.optional, where),
    };
    if (!ID_RE.test(node.id)) err(where, `node id "${node.id}" must be kebab-case`);
    else if (nodeIds.has(node.id)) err(where, `duplicate node id "${node.id}"`);
    nodeIds.add(node.id);
    if (!node.title) err(where, 'node needs a title');
    if (node.title.length > 48) warn(where, `title is long (${node.title.length} chars); aim for under 48`);
    if (n?.type !== undefined) {
      if ((NODE_TYPES as readonly string[]).includes(n.type)) node.type = n.type;
      else err(where, `type "${n.type}" is not one of ${NODE_TYPES.join(', ')}`);
    }
    if (node.module && !moduleIds.has(node.module)) err(where, `module "${node.module}" is not declared under modules`);
    if (!node.why) warn(where, 'node has no "why" (1-2 sentences on why it is useful)');
    else if (node.why.length > 300) warn(where, `"why" is long (${node.why.length} chars); keep it to 1-2 sentences`);
    for (const key of Object.keys(n ?? {})) {
      if (!NODE_KEYS.has(key)) warn(where, `unknown field "${key}" is ignored and not shown`);
    }

    const seen = new Set<string>();
    for (const [j, item] of (Array.isArray(n?.tasks) ? n.tasks : []).entries()) {
      const tw = `${where} tasks[${j}]`;
      if (item && typeof item === 'object' && 'anyOf' in item) {
        const opts = Array.isArray(item.anyOf) ? item.anyOf : [];
        if (opts.length < 2) err(tw, 'anyOf needs at least two options');
        const parsed = opts.map((o: any, k: number) => parseTask(o, `${tw}.anyOf[${k}]`, seen)).filter(Boolean) as Task[];
        if (parsed.some((o) => o.optional)) err(tw, 'put optional on the whole anyOf, not on one of its options');
        node.tasks.push({ label: str(item.label), anyOf: parsed, optional: parseOptional(item.optional, tw) });
      } else {
        const t = parseTask(item, tw, seen);
        if (t) node.tasks.push(t);
      }
    }
    if (node.tasks.length === 0) err(where, 'node has no tasks');
    else if (requiredItems(node).length === 0) err(where, 'every task is optional; make the node optional instead');
    if (node.tasks.length > 7) warn(where, `node has ${node.tasks.length} tasks; consider splitting it`);
    course.nodes.push(node);
  }

  for (const node of course.nodes) {
    for (const r of node.requires) {
      if (!nodeIds.has(r)) err(`${source} node "${node.id}"`, `requires unknown node "${r}"`);
      if (r === node.id) err(`${source} node "${node.id}"`, 'node requires itself');
    }
  }

  if (course.nodes.length > 0 && course.nodes.every((n) => n.optional)) err(source, 'every node is optional');

  // A choice counts as linked when any of its options is.
  const sources = course.nodes
    .flatMap((n) => n.tasks)
    .map((item) => (isGroup(item) ? item.anyOf : [item]).filter((t) => t.kind === 'read' || t.kind === 'watch'))
    .filter((ts) => ts.length > 0);
  const linked = sources.filter((ts) => ts.some((t) => t.url)).length;
  if (sources.length >= 4 && linked < sources.length / 2)
    warn(source, `only ${linked} of ${sources.length} things to read or watch have a link; aim for at least half`);

  const deadlineIds = new Set<string>();
  for (const [i, d] of (Array.isArray(raw.deadlines) ? raw.deadlines : []).entries()) {
    const where = `${source} deadlines[${i}]`;
    const date = d?.date instanceof Date ? d.date.toISOString().slice(0, 10) : str(d?.date) ?? '';
    const dl: Deadline = {
      id: str(d?.id) ?? '',
      title: str(d?.title) ?? '',
      date,
      nodes: Array.isArray(d?.nodes) ? d.nodes.map(String) : [],
    };
    if (!ID_RE.test(dl.id)) err(where, `deadline id "${dl.id}" must be kebab-case`);
    else if (deadlineIds.has(dl.id)) err(where, `duplicate deadline id "${dl.id}"`);
    deadlineIds.add(dl.id);
    if (!dl.title) err(where, 'deadline needs a title');
    if (!DATE_RE.test(dl.date)) err(where, `date "${dl.date}" must look like 2027-01-31`);
    if (dl.nodes.length === 0) err(where, 'deadline needs at least one node');
    for (const id of dl.nodes) if (!nodeIds.has(id)) err(where, `unknown node "${id}"`);
    course.deadlines.push(dl);
  }

  const cycle = findCycle(course.nodes);
  if (cycle) err(source, `prerequisite cycle: ${cycle.join(' -> ')}`);

  const roots = course.nodes.filter((n) => n.requires.length === 0);
  if (course.nodes.length > 0 && roots.length === 0) err(source, 'no starting node (every node has prerequisites)');

  return { course: issues.some((i) => i.level === 'error') ? null : course, issues };
}

export function findCycle(nodes: CourseNode[]): string[] | null {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const state = new Map<string, 'visiting' | 'done'>();
  const stack: string[] = [];
  const visit = (id: string): string[] | null => {
    if (state.get(id) === 'done') return null;
    if (state.get(id) === 'visiting') return [...stack.slice(stack.indexOf(id)), id];
    state.set(id, 'visiting');
    stack.push(id);
    for (const r of byId.get(id)?.requires ?? []) {
      if (!byId.has(r)) continue;
      const c = visit(r);
      if (c) return c;
    }
    stack.pop();
    state.set(id, 'done');
    return null;
  };
  for (const n of nodes) {
    const c = visit(n.id);
    if (c) return c;
  }
  return null;
}

// ---------------------------------------------------------------- progress

/** Checked tasks, keyed "nodeId/taskId", value = ISO time it was checked. */
export type Progress = Record<string, string>;

export const taskKey = (nodeId: string, taskId: string) => `${nodeId}/${taskId}`;

export type NodeStatus = 'locked' | 'available' | 'in-progress' | 'completed';

export function itemDone(node: CourseNode, item: TaskItem, progress: Progress): boolean {
  if (isGroup(item)) return item.anyOf.some((t) => progress[taskKey(node.id, t.id)]);
  return Boolean(progress[taskKey(node.id, item.id)]);
}

export function nodeComplete(node: CourseNode, progress: Progress): boolean {
  return requiredItems(node).every((item) => itemDone(node, item, progress));
}

export function computeStatuses(course: Course, progress: Progress): Map<string, NodeStatus> {
  const done = new Map(course.nodes.map((n) => [n.id, nodeComplete(n, progress)]));
  const byId = new Map(course.nodes.map((n) => [n.id, n]));
  const out = new Map<string, NodeStatus>();
  for (const n of course.nodes) {
    if (done.get(n.id)) out.set(n.id, 'completed');
    else if (!blockers(n, byId).every((r) => done.get(r))) out.set(n.id, 'locked');
    else if (allTasks(n).some((t) => progress[taskKey(n.id, t.id)])) out.set(n.id, 'in-progress');
    else out.set(n.id, 'available');
  }
  return out;
}

/** Minutes left on the cheapest path through the node's remaining required items. */
export function minutesRemaining(node: CourseNode, progress: Progress): number {
  let sum = 0;
  for (const item of requiredItems(node)) {
    if (itemDone(node, item, progress)) continue;
    if (isGroup(item)) sum += Math.min(...item.anyOf.map((t) => t.minutes ?? 0));
    else sum += item.minutes ?? 0;
  }
  return sum;
}

// ---------------------------------------------------------------- writing

const clean = <T extends object>(o: T): Partial<T> =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)),
  ) as Partial<T>;

/** Serialize a course back to YAML in the canonical layout (used by edit mode). */
export function courseToYaml(course: Course): string {
  const task = (t: Task) => clean({ id: t.id, text: t.text, kind: t.kind, minutes: t.minutes, url: t.url, book: t.book, sections: t.sections, optional: t.optional || undefined, points: t.points });
  const doc = new Document(
    clean({
      id: course.id,
      title: course.title,
      description: course.description,
      goal: course.goal,
      modules: course.modules.map((m) => clean({ id: m.id, title: m.title, color: m.color })),
      deadlines: course.deadlines.map((d) => ({ id: d.id, title: d.title, date: d.date, nodes: d.nodes })),
      nodes: course.nodes.map((n) =>
        clean({
          id: n.id,
          title: n.title,
          type: n.type === 'concept' ? undefined : n.type,
          module: n.module,
          requires: n.requires,
          optional: n.optional || undefined,
          why: n.why,
          tasks: n.tasks.map((i) => (isGroup(i) ? clean({ label: i.label, optional: i.optional || undefined, anyOf: i.anyOf.map(task) }) : task(i))),
        }),
      ),
    }),
  );
  // Short id lists read better inline: requires: [a, b]
  const flow = (seq: unknown) => {
    if (seq instanceof YAMLSeq) seq.flow = true;
  };
  const nodes = doc.get('nodes', true);
  if (nodes instanceof YAMLSeq) {
    for (const [i, item] of nodes.items.entries()) {
      if (!(item instanceof YAMLMap)) continue;
      if (i > 0) item.spaceBefore = true;
      flow(item.get('requires', true));
      const tasks = item.get('tasks', true);
      for (const t of tasks instanceof YAMLSeq ? tasks.items : []) {
        if (!(t instanceof YAMLMap)) continue;
        flow(t.get('sections', true));
        const options = t.get('anyOf', true);
        for (const o of options instanceof YAMLSeq ? options.items : []) if (o instanceof YAMLMap) flow(o.get('sections', true));
      }
    }
  }
  const deadlines = doc.get('deadlines', true);
  if (deadlines instanceof YAMLSeq) for (const d of deadlines.items) if (d instanceof YAMLMap) flow(d.get('nodes', true));
  return doc.toString({ lineWidth: 0, flowCollectionPadding: false });
}

/** kebab-case id from free text, unique against `taken`. */
export function makeId(text: string, taken: Set<string>, fallback = 'item'): string {
  const base =
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .split('-')
      .slice(0, 5)
      .join('-') || fallback;
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}
