// Turns deadlines into a day-by-day plan.
//
// 1. Deadlines from all courses are handled earliest first (they share one daily budget).
// 2. A deadline's scope is its target nodes plus every unfinished node they depend on.
// 3. Unfinished tasks in scope are queued in prerequisite order (ties: order in the file).
//    Optional nodes and tasks are left out, unless a deadline targets the optional node itself.
// 4. The queue is poured into days, each holding as many minutes as schedule.yaml allows.
//    Today's budget is reduced by what you already checked off today.
// Recomputed on every change, so missed work simply rolls forward.
import {
  blockers,
  isGroup,
  itemDone,
  nodeComplete,
  requiredItems,
  taskKey,
  type Course,
  type CourseNode,
  type Deadline,
  type Progress,
  type Task,
  type TaskItem,
} from './model';
import { addDays, budgetOn, type Availability } from './schedule';

const DEFAULT_MINUTES = 30;
const OVERFLOW = 15; // a day may run over its budget by this much rather than leave a task for tomorrow
const HORIZON = 730;

export interface PlanItem {
  courseId: string;
  node: CourseNode;
  item: TaskItem;
  deadlineKey: string;
  minutes: number; // minutes of this item planned on this day
  part?: { index: number; count: number };
}

export interface DoneEntry {
  courseId: string;
  node: CourseNode;
  task: Task;
  minutes: number;
  extra: boolean; // optional work: shown, but doesn't use up the day's budget
}

export interface PlanDay {
  date: string;
  budget: number;
  planned: number;
  items: PlanItem[];
  done: DoneEntry[]; // only filled for today
  doneMinutes: number; // minutes of `done` that count towards the budget
}

export interface DeadlineStatus {
  key: string; // `${courseId}/${deadlineId}`
  courseId: string;
  courseTitle: string;
  deadline: Deadline;
  /** every node in scope, finished or not (for graph focus) */
  scope: Set<string>;
  remaining: number; // minutes of unfinished work in scope (not counting earlier deadlines)
  finish: string | null; // day the last task is planned; null when nothing is left
  state: 'done' | 'on-track' | 'late' | 'unplanned';
  /** minutes per study day needed to make it, counting earlier deadlines' work too */
  neededPerDay: number;
  /** minutes per study day that schedule.yaml gives until the deadline; 0 when no study day is left */
  availablePerDay: number;
  /** an earlier deadline of this course still has work, so `remaining` comes on top of that */
  afterEarlier: boolean;
}

export interface Plan {
  days: PlanDay[];
  deadlines: DeadlineStatus[];
  /** `${courseId}/${nodeId}` -> first and last planned day */
  nodeDates: Map<string, { first: string; last: string }>;
}

export const itemMinutes = (item: TaskItem) =>
  isGroup(item) ? Math.min(...item.anyOf.map((t) => t.minutes ?? DEFAULT_MINUTES)) : (item.minutes ?? DEFAULT_MINUTES);

/** Target nodes plus everything they (transitively) need; optional nodes only when targeted. */
export function deadlineScope(course: Course, d: Deadline): Set<string> {
  const byId = new Map(course.nodes.map((n) => [n.id, n]));
  const out = new Set<string>();
  const stack = [...d.nodes];
  while (stack.length) {
    const id = stack.pop()!;
    if (out.has(id) || !byId.has(id)) continue;
    out.add(id);
    stack.push(...blockers(byId.get(id)!, byId));
  }
  return out;
}

/** Minutes of the tasks checked on `date` (task estimates, not measured time). */
export function doneOn(courses: Course[], progress: Record<string, Progress>, date: string): DoneEntry[] {
  const out: DoneEntry[] = [];
  for (const c of courses) {
    const p = progress[c.id] ?? {};
    const targets = new Set(c.deadlines.flatMap((d) => d.nodes));
    for (const n of c.nodes)
      for (const item of n.tasks)
        for (const t of isGroup(item) ? item.anyOf : [item]) {
          const at = p[taskKey(n.id, t.id)];
          if (at && localDate(at) === date) {
            const extra = Boolean(item.optional || (n.optional && !targets.has(n.id)));
            out.push({ courseId: c.id, node: n, task: t, minutes: t.minutes ?? DEFAULT_MINUTES, extra });
          }
        }
  }
  return out;
}

const localDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function buildPlan(
  courses: Course[],
  progress: Record<string, Progress>,
  availability: Availability,
  start: string,
): Plan {
  const all = courses
    .flatMap((c, ci) => c.deadlines.map((d, di) => ({ c, d, order: ci * 1000 + di })))
    .sort((a, b) => a.d.date.localeCompare(b.d.date) || a.order - b.order);

  type Queued = { courseId: string; node: CourseNode; item: TaskItem; deadlineKey: string; left: number; total: number };
  const queue: Queued[] = [];
  const scheduled = new Set<string>();
  const statuses: DeadlineStatus[] = [];

  for (const { c, d } of all) {
    const key = `${c.id}/${d.id}`;
    const p = progress[c.id] ?? {};
    const scope = deadlineScope(c, d);
    const todo = c.nodes.filter((n) => scope.has(n.id) && !nodeComplete(n, p) && !scheduled.has(`${c.id}/${n.id}`));
    // Kahn's algorithm, picking the earliest node in file order whenever there is a choice.
    const byId = new Map(c.nodes.map((n) => [n.id, n]));
    const pending = new Set(todo.map((n) => n.id));
    const ordered: CourseNode[] = [];
    while (pending.size) {
      const next = todo.find((n) => pending.has(n.id) && [...n.requires, ...blockers(n, byId)].every((r) => !pending.has(r)));
      if (!next) break; // cycle; validation prevents this
      pending.delete(next.id);
      ordered.push(next);
    }
    let remaining = 0;
    for (const n of ordered) {
      scheduled.add(`${c.id}/${n.id}`);
      for (const item of requiredItems(n)) {
        if (itemDone(n, item, p)) continue;
        const m = itemMinutes(item);
        remaining += m;
        queue.push({ courseId: c.id, node: n, item, deadlineKey: key, left: m, total: m });
      }
    }
    statuses.push({
      key,
      courseId: c.id,
      courseTitle: c.title,
      deadline: d,
      scope,
      remaining,
      finish: null,
      state: remaining === 0 && c.nodes.filter((n) => scope.has(n.id)).every((n) => nodeComplete(n, p)) ? 'done' : 'unplanned',
      neededPerDay: 0,
      availablePerDay: 0,
      afterEarlier: false,
    });
  }

  // Pour the queue into days.
  const done = doneOn(courses, progress, start);
  const doneMinutes = done.reduce((s, e) => s + (e.extra ? 0 : e.minutes), 0);
  const days: PlanDay[] = [];
  const partsOf = new Map<Queued, PlanItem[]>();
  let qi = 0;
  for (let i = 0; i < HORIZON && qi < queue.length; i++) {
    const date = addDays(start, i);
    const budget = budgetOn(availability, date);
    const day: PlanDay = { date, budget, planned: 0, items: [], done: i === 0 ? done : [], doneMinutes: i === 0 ? doneMinutes : 0 };
    let room = budget - day.doneMinutes;
    while (qi < queue.length && room > 0) {
      const q = queue[qi];
      let chunk: number;
      if (q.left <= room + OVERFLOW) chunk = q.left;
      else if (day.items.length === 0) chunk = room; // too big for any single day: split it
      else break;
      const pi: PlanItem = { courseId: q.courseId, node: q.node, item: q.item, deadlineKey: q.deadlineKey, minutes: chunk };
      day.items.push(pi);
      partsOf.set(q, [...(partsOf.get(q) ?? []), pi]);
      day.planned += chunk;
      room -= chunk;
      q.left -= chunk;
      if (q.left <= 0) qi++;
    }
    days.push(day);
  }
  if (days.length === 0) days.push({ date: start, budget: budgetOn(availability, start), planned: 0, items: [], done, doneMinutes });
  for (const parts of partsOf.values())
    if (parts.length > 1) parts.forEach((p, i) => (p.part = { index: i + 1, count: parts.length }));

  // Finish dates, lateness and needed pace.
  const nodeDates = new Map<string, { first: string; last: string }>();
  for (const day of days)
    for (const it of day.items) {
      const k = `${it.courseId}/${it.node.id}`;
      const cur = nodeDates.get(k);
      nodeDates.set(k, { first: cur?.first ?? day.date, last: day.date });
    }

  let cumulative = 0;
  for (const s of statuses) {
    s.afterEarlier = statuses.slice(0, statuses.indexOf(s)).some((e) => e.courseId === s.courseId && e.remaining > 0);
    cumulative += s.remaining;
    if (s.state === 'done') continue;
    const c = courses.find((x) => x.id === s.courseId)!;
    const p = progress[c.id] ?? {};
    let finish: string | null = null;
    let unplanned = false;
    for (const n of c.nodes) {
      if (!s.scope.has(n.id) || nodeComplete(n, p)) continue;
      const dates = nodeDates.get(`${c.id}/${n.id}`);
      const fullyPlanned = queue.every((q) => q.courseId !== c.id || q.node.id !== n.id || q.left <= 0);
      if (!dates || !fullyPlanned) unplanned = true;
      else if (!finish || dates.last > finish) finish = dates.last;
    }
    s.finish = unplanned ? null : finish;
    s.state = unplanned ? 'unplanned' : finish! <= s.deadline.date ? 'on-track' : 'late';
    let studyDays = 0;
    let available = 0;
    for (let d = start; d <= s.deadline.date; d = addDays(d, 1)) {
      const budget = budgetOn(availability, d);
      if (budget > 0) studyDays++;
      available += budget;
    }
    s.availablePerDay = studyDays ? Math.round(available / studyDays) : 0;
    s.neededPerDay = studyDays ? Math.ceil(cumulative / studyDays) : cumulative;
  }

  return { days, deadlines: statuses, nodeDates };
}
