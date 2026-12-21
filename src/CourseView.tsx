import dagre from '@dagrejs/dagre';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  useReactFlow,
  type Connection,
  type Edge,
  type OnEdgesChange,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { canEdit, saveFile } from './api';
import { DeadlinePanel, statusText } from './DeadlinePanel';
import { CourseEditor, NodeEditor, isTmp, newNode, type Edit } from './EditPanels';
import {
  computeStatuses,
  courseToYaml,
  findCycle,
  itemDone,
  isGroup,
  makeId,
  parseCourse,
  type Course,
  type CourseNode,
  type NodeStatus,
} from './model';
import { NodePanel } from './NodePanel';
import { buildPlan } from './planner';
import { fmtDay, fmtMinutes, today } from './schedule';
import { putCourse, resetCourse, useStore, validCourses } from './store';

const NODE_W = 220;
const NODE_H = 72;
const PALETTE = ['#6aa9ff', '#c58bff', '#ff9f6a', '#4fd1c5', '#f6c945', '#ff7aa8', '#9ad46a'];

type CircuitData = {
  node: CourseNode;
  status: NodeStatus;
  color: string;
  done: number;
  total: number;
  selected: boolean;
  dimmed: boolean;
  planned?: string;
  editing: boolean;
};

function CircuitNodeView({ data }: NodeProps<Node<CircuitData>>) {
  const { node, status, color, done, total, selected, dimmed, planned, editing } = data;
  const cls = editing ? 'editing' : status;
  return (
    <div
      className={`circuit-node ${cls} type-${node.type} ${selected ? 'selected' : ''} ${dimmed ? 'dimmed' : ''}`}
      style={{ borderLeftColor: color }}
    >
      <Handle type="target" position={Position.Top} isConnectable={editing} />
      <div className="cn-title">{node.title || '(untitled)'}</div>
      <div className="cn-meta">
        <span className="cn-type">{planned && status !== 'completed' ? `📅 ${planned}` : node.type}</span>
        {!editing && <span>{status === 'locked' ? '🔒' : status === 'completed' ? '✓' : `${done}/${total}`}</span>}
      </div>
      <div className="cn-bar">
        <div style={{ width: `${editing ? 0 : (done / total) * 100}%` }} />
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={editing} />
    </div>
  );
}

const nodeTypes = { circuit: CircuitNodeView };

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Smooth camera moves. Lives inside <ReactFlow> so it can use its hooks. */
function GraphCamera({ selectedId, focusKey, focusScope }: { selectedId: string | null; focusKey: string; focusScope: Set<string> | null }) {
  const rf = useReactFlow();
  const first = useRef(true);

  // Glide to the focused deadline's part of the graph (or back to everything).
  useEffect(() => {
    const isFirst = first.current;
    first.current = false;
    if (isFirst && !focusScope) return; // the initial fitView already shows everything
    const t = setTimeout(
      () =>
        void rf.fitView({
          nodes: focusScope ? [...focusScope].map((id) => ({ id })) : undefined,
          padding: 0.18,
          duration: reducedMotion() ? 0 : 750,
        }),
      isFirst ? 120 : 0, // on first load, wait until nodes have been measured
    );
    return () => clearTimeout(t);
  }, [focusKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // If the opened node ends up hidden (e.g. behind the panel), pan to it.
  useEffect(() => {
    if (!selectedId) return;
    const t = setTimeout(() => {
      const n = rf.getInternalNode(selectedId);
      const pane = document.querySelector('.graph');
      if (!n || !pane) return;
      const { x, y, zoom } = rf.getViewport();
      const p = n.internals.positionAbsolute;
      const left = p.x * zoom + x;
      const top = p.y * zoom + y;
      const right = left + NODE_W * zoom;
      const bottom = top + NODE_H * zoom;
      const W = pane.clientWidth;
      const H = pane.clientHeight;
      if (left >= 0 && top >= 0 && right <= W && bottom <= H) return; // fully visible: don't move
      // Nudge just enough to bring it into view with a little room around it.
      const m = 40;
      const dx = left < m ? m - left : right > W - m ? W - m - right : 0;
      const dy = top < m ? m - top : bottom > H - m ? H - m - bottom : 0;
      void rf.setViewport({ x: x + dx, y: y + dy, zoom }, { duration: reducedMotion() ? 0 : 550 });
    }, 460); // after the panel has slid open
    return () => clearTimeout(t);
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}

function layout(course: Course): Map<string, { x: number; y: number }> {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'TB', nodesep: 40, ranksep: 70 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const n of course.nodes) g.setNode(n.id, { width: NODE_W, height: NODE_H });
  for (const n of course.nodes) for (const r of n.requires) if (g.hasNode(r)) g.setEdge(r, n.id);
  dagre.layout(g);
  return new Map(course.nodes.map((n) => [n.id, { x: g.node(n.id).x - NODE_W / 2, y: g.node(n.id).y - NODE_H / 2 }]));
}

/** Replace placeholder ids of new nodes, tasks and modules with readable ones. */
function finalizeIds(draft: Course): { course: Course; renamed: Map<string, string> } {
  const c: Course = structuredClone(draft);
  const renamed = new Map<string, string>();
  const nodeIds = new Set(c.nodes.filter((n) => !isTmp(n.id)).map((n) => n.id));
  for (const n of c.nodes)
    if (isTmp(n.id)) {
      const id = makeId(n.title, nodeIds, 'node');
      nodeIds.add(id);
      renamed.set(n.id, id);
      n.id = id;
    }
  for (const n of c.nodes) n.requires = n.requires.map((r) => renamed.get(r) ?? r);
  for (const d of c.deadlines) d.nodes = d.nodes.map((r) => renamed.get(r) ?? r);

  const modIds = new Set(c.modules.filter((m) => !isTmp(m.id)).map((m) => m.id));
  const modRenamed = new Map<string, string>();
  for (const m of c.modules)
    if (isTmp(m.id)) {
      const id = makeId(m.title, modIds, 'module');
      modIds.add(id);
      modRenamed.set(m.id, id);
      m.id = id;
    }
  for (const n of c.nodes) if (n.module) n.module = modRenamed.get(n.module) ?? n.module;

  for (const n of c.nodes) {
    const tasks = n.tasks.flatMap((i) => (isGroup(i) ? i.anyOf : [i]));
    const taken = new Set(tasks.filter((t) => !isTmp(t.id)).map((t) => t.id));
    for (const t of tasks)
      if (isTmp(t.id)) {
        t.id = makeId(t.text, taken, 'task');
        taken.add(t.id);
      }
  }
  return { course: c, renamed };
}

let pendingEdit: string | null = null;
/** Open a course straight into edit mode (used right after creating it). */
export const openInEditMode = (courseId: string) => (pendingEdit = courseId);

export function CourseView({ course, selectedId }: { course: Course; selectedId: string | null }) {
  const store = useStore();
  const progress = store.progress[course.id] ?? {};

  const [editing, setEditing] = useState(() => pendingEdit === course.id);
  const [draft, setDraft] = useState<Course | null>(() => (pendingEdit === course.id ? structuredClone(course) : null));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showDeadlines, setShowDeadlines] = useState(false);
  const [preview, setPreview] = useState<Set<string> | null>(null);
  const focusKey = `skill-circuits:focus:${course.id}`;
  const [focus, setFocusState] = useState<string | null>(() => localStorage.getItem(focusKey));
  const setFocus = (id: string | null) => {
    setFocusState(id);
    if (id) localStorage.setItem(focusKey, id);
    else localStorage.removeItem(focusKey);
  };
  useEffect(() => void (pendingEdit = null), []);
  // Nodes cascade in on first paint; anything added later appears at once.
  const [booted, setBooted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setBooted(true), 1400);
    return () => clearTimeout(t);
  }, []);

  const shown = editing && draft ? draft : course;
  const dirty = editing && draft !== null && courseToYaml(draft) !== courseToYaml(course);
  const draftIssues = useMemo(() => {
    if (!editing || !draft) return [];
    return parseCourse(courseToYaml(finalizeIds(draft).course), `${draft.id}.yaml`).issues.filter((i) => i.level === 'error');
  }, [editing, draft]);

  const edit: Edit = (fn) =>
    setDraft((d) => {
      const next = structuredClone(d!);
      fn(next);
      return next;
    });

  const plan = useMemo(
    () => buildPlan(validCourses(store), store.progress, store.availability, today()),
    [store],
  );
  const deadlineStatuses = plan.deadlines.filter((s) => s.courseId === course.id);
  const focused = deadlineStatuses.find((s) => s.deadline.id === focus) ?? null;
  const scope = preview ?? focused?.scope ?? null;

  const statuses = useMemo(() => computeStatuses(shown, progress), [shown, progress]);
  const positions = useMemo(() => layout(shown), [shown]);
  const moduleColor = useMemo(() => {
    const m = new Map<string, string>();
    shown.modules.forEach((mod, i) => m.set(mod.id, mod.color ?? PALETTE[i % PALETTE.length]));
    return m;
  }, [shown]);
  const [selectedEdges, setSelectedEdges] = useState<Set<string>>(new Set());

  const nodes: Node<CircuitData>[] = shown.nodes.map((n) => {
    const planned = plan.nodeDates.get(`${course.id}/${n.id}`);
    return {
      id: n.id,
      type: 'circuit',
      position: positions.get(n.id)!,
      data: {
        node: n,
        status: statuses.get(n.id)!,
        color: (n.module && moduleColor.get(n.module)) || '#555',
        done: n.tasks.filter((item) => itemDone(n, item, progress)).length,
        total: n.tasks.length,
        selected: n.id === selectedId,
        dimmed: !editing && scope !== null && !scope.has(n.id),
        planned: !editing && planned ? fmtDay(planned.first) : undefined,
        editing,
      },
      draggable: false,
      deletable: false,
      style: { '--d': `${booted ? 0 : Math.min(Math.round(positions.get(n.id)!.y / (NODE_H + 70)) * 70, 900)}ms` } as React.CSSProperties,
    };
  });

  const edges: Edge[] = shown.nodes.flatMap((n) =>
    n.requires.map((r) => {
      const lit = !editing && statuses.get(r) === 'completed';
      const id = `${r}->${n.id}`;
      const dimmed = !editing && scope !== null && !(scope.has(r) && scope.has(n.id));
      return {
        id,
        source: r,
        target: n.id,
        selected: selectedEdges.has(id),
        animated: lit && statuses.get(n.id) !== 'completed' && !dimmed,
        className: `${lit ? 'edge-lit' : 'edge-dim'} ${dimmed ? 'edge-hidden' : ''}`,
        markerEnd: { type: MarkerType.ArrowClosed, color: lit ? '#3ecf8e' : '#4a5063' },
      };
    }),
  );

  const onConnect = (c: Connection) => {
    if (!c.source || !c.target || c.source === c.target) return;
    const next = structuredClone(draft!);
    const target = next.nodes.find((n) => n.id === c.target)!;
    if (target.requires.includes(c.source)) return;
    target.requires.push(c.source);
    if (findCycle(next.nodes)) {
      setSaveError('That arrow would make a loop, so it was not added.');
      return;
    }
    setSaveError(null);
    setDraft(next);
  };

  const onEdgesChange: OnEdgesChange = (changes) => {
    if (!editing) return;
    const sel = new Set(selectedEdges);
    const removed: string[] = [];
    for (const ch of changes) {
      if (ch.type === 'select') ch.selected ? sel.add(ch.id) : sel.delete(ch.id);
      if (ch.type === 'remove') removed.push(ch.id);
    }
    setSelectedEdges(sel);
    if (removed.length)
      edit((d) => {
        for (const id of removed) {
          const [src, tgt] = id.split('->');
          const n = d.nodes.find((x) => x.id === tgt);
          if (n) n.requires = n.requires.filter((r) => r !== src);
        }
      });
  };

  const startEditing = () => {
    setDraft(structuredClone(course));
    setEditing(true);
    setShowDeadlines(false);
    setSaveError(null);
  };
  const stopEditing = () => {
    if (dirty && !confirm('Discard your unsaved changes?')) return;
    setEditing(false);
    setDraft(null);
    setSaveError(null);
  };
  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setSaveError(null);
    try {
      const { course: final, renamed } = finalizeIds(draft);
      await saveFile(`courses/${final.id}.yaml`, courseToYaml(final));
      putCourse(final);
      setDraft(structuredClone(final));
      if (selectedId && renamed.has(selectedId)) location.hash = `#/c/${course.id}/${renamed.get(selectedId)}`;
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const addNode = () => {
    const n = newNode(draft!, selectedId);
    edit((d) => void d.nodes.push(n));
    location.hash = `#/c/${course.id}/${n.id}`;
  };

  const doneCount = [...statuses.values()].filter((s) => s === 'completed').length;
  const selected = shown.nodes.find((n) => n.id === selectedId) ?? null;

  let panel: React.ReactNode = null;
  if (editing && draft) panel = selected ? <NodeEditor draft={draft} node={selected} edit={edit} /> : <CourseEditor draft={draft} edit={edit} />;
  else if (selected)
    panel = (
      <NodePanel
        course={course}
        node={selected}
        status={statuses.get(selected.id)!}
        progress={progress}
        planned={plan.nodeDates.get(`${course.id}/${selected.id}`)}
      />
    );
  else if (showDeadlines)
    panel = (
      <DeadlinePanel
        course={course}
        progress={progress}
        statuses={deadlineStatuses}
        focus={focus}
        setFocus={setFocus}
        setPreview={setPreview}
      />
    );

  // Keep the last panel on screen briefly so it can slide out.
  const panelKey = editing ? `edit:${selectedId ?? 'course'}` : selected ? `node:${selected.id}` : showDeadlines ? 'deadlines' : '';
  const lastPanel = useRef<{ key: string; node: React.ReactNode } | null>(null);
  const [closing, setClosing] = useState(false);
  if (panel) lastPanel.current = { key: panelKey, node: panel };
  const isOpen = panel !== null;
  useEffect(() => {
    if (isOpen || !lastPanel.current) return setClosing(false);
    setClosing(true);
    const t = setTimeout(() => {
      lastPanel.current = null;
      setClosing(false);
    }, 300);
    return () => clearTimeout(t);
  }, [isOpen]);
  const shownPanel = panel ? { key: panelKey, node: panel } : closing ? lastPanel.current : null;

  return (
    <div className={`course-page ${editing ? 'is-editing' : ''}`}>
      <header className="course-header">
        <a href="#/" className="back">
          ← Courses
        </a>
        <div>
          <h1>{shown.title}</h1>
          {focused ? (
            <div className={`focus-line ${focused.state}`}>
              Focus: <strong>{focused.deadline.title}</strong> · due {fmtDay(focused.deadline.date)} · {statusText(focused)}
              {focused.remaining > 0 && ` · ${fmtMinutes(focused.remaining)} left`}
              <button className="icon" title="Show the whole course" onClick={() => setFocus(null)}>
                ✕
              </button>
            </div>
          ) : (
            shown.goal && <div className="muted small">Goal: {shown.goal}</div>
          )}
        </div>
        <div className="header-right">
          {editing ? (
            <>
              <button onClick={addNode} title={selectedId ? 'New node that requires the selected one' : 'New node'}>
                + Node
              </button>
              <span className={`save-state ${draftIssues.length ? 'bad' : ''}`}>
                {draftIssues.length
                  ? `${draftIssues.length} problem${draftIssues.length > 1 ? 's' : ''}`
                  : dirty
                    ? 'unsaved changes'
                    : 'saved'}
              </span>
              <button className="primary" disabled={!dirty || saving || draftIssues.length > 0} onClick={save}>
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button className="ghost" onClick={stopEditing}>
                Done
              </button>
            </>
          ) : (
            <>
              <div className="legend">
                {shown.modules.map((m) => (
                  <span key={m.id}>
                    <i style={{ background: moduleColor.get(m.id) }} />
                    {m.title}
                  </span>
                ))}
              </div>
              <div className="muted small">
                {doneCount}/{shown.nodes.length} done
              </div>
              <button
                onClick={() => {
                  setShowDeadlines((v) => !v);
                  location.hash = `#/c/${course.id}`;
                }}
              >
                Deadlines{course.deadlines.length ? ` (${course.deadlines.length})` : ''}
              </button>
              {canEdit && <button onClick={startEditing}>Edit</button>}
              <button
                className="ghost"
                onClick={() => confirm(`Reset all progress for "${course.title}"?`) && resetCourse(course.id)}
                title="Uncheck every task in this course"
              >
                Reset
              </button>
            </>
          )}
        </div>
      </header>
      {editing && (saveError || draftIssues.length > 0) && (
        <div className="issue-bar">
          {saveError && <div>{saveError}</div>}
          {draftIssues.slice(0, 4).map((i, k) => (
            <div key={k}>{i.message.replace(/tmp-x\w+/g, '(new)')}</div>
          ))}
        </div>
      )}
      <div className="course-body">
        <div className="graph">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.15 }}
            minZoom={0.2}
            nodesConnectable={editing}
            elementsSelectable={editing}
            edgesFocusable={editing}
            deleteKeyCode={editing ? ['Backspace', 'Delete'] : null}
            onConnect={onConnect}
            onEdgesChange={onEdgesChange}
            onNodeClick={(_, n) => (location.hash = `#/c/${course.id}/${n.id}`)}
            onPaneClick={() => {
              location.hash = `#/c/${course.id}`;
              setSelectedEdges(new Set());
            }}
            proOptions={{ hideAttribution: true }}
          >
            <GraphCamera
              selectedId={selectedId}
              focusKey={editing ? '' : (focused?.deadline.id ?? '')}
              focusScope={editing ? null : (focused?.scope ?? null)}
            />
            <Background color="#1f2532" gap={26} size={1.4} />
            <Controls showInteractive={false} fitViewOptions={{ padding: 0.15, duration: 600 }} />
            <MiniMap
              pannable
              zoomable
              nodeColor={(n) =>
                ({ completed: '#3ecf8e', available: '#6aa9ff', 'in-progress': '#f6c945', locked: '#3a3f4d' })[
                  (n.data as CircuitData).status
                ]
              }
              maskColor="rgba(8,10,15,0.72)"
              style={{ background: '#10141d', width: 170, height: 115 }}
            />
          </ReactFlow>
        </div>
        {shownPanel && (
          <div className={`panel-shell ${panel ? '' : 'closing'}`}>
            <div key={shownPanel.key} className="panel-swap">
              {shownPanel.node}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
