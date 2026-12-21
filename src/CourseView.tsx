import dagre from '@dagrejs/dagre';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { useMemo } from 'react';
import {
  allTasks,
  computeStatuses,
  isGroup,
  itemDone,
  minutesRemaining,
  taskKey,
  type Course,
  type CourseNode,
  type NodeStatus,
  type Progress,
} from './model';
import { useProgress } from './storage';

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
};

function CircuitNodeView({ data }: NodeProps<Node<CircuitData>>) {
  const { node, status, color, done, total, selected } = data;
  return (
    <div className={`circuit-node ${status} type-${node.type} ${selected ? 'selected' : ''}`} style={{ borderLeftColor: color }}>
      <Handle type="target" position={Position.Top} />
      <div className="cn-title">{node.title}</div>
      <div className="cn-meta">
        <span className="cn-type">{node.type}</span>
        <span>{status === 'locked' ? '🔒' : status === 'completed' ? '✓' : `${done}/${total}`}</span>
      </div>
      <div className="cn-bar">
        <div style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

const nodeTypes = { circuit: CircuitNodeView };

function layout(course: Course): Map<string, { x: number; y: number }> {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'TB', nodesep: 40, ranksep: 70 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const n of course.nodes) g.setNode(n.id, { width: NODE_W, height: NODE_H });
  for (const n of course.nodes) for (const r of n.requires) g.setEdge(r, n.id);
  dagre.layout(g);
  return new Map(course.nodes.map((n) => [n.id, { x: g.node(n.id).x - NODE_W / 2, y: g.node(n.id).y - NODE_H / 2 }]));
}

export function CourseView({ course, selectedId }: { course: Course; selectedId: string | null }) {
  const { progress, toggle, reset } = useProgress(course.id);
  const statuses = useMemo(() => computeStatuses(course, progress), [course, progress]);
  const positions = useMemo(() => layout(course), [course]);
  const moduleColor = useMemo(() => {
    const m = new Map<string, string>();
    course.modules.forEach((mod, i) => m.set(mod.id, mod.color ?? PALETTE[i % PALETTE.length]));
    return m;
  }, [course]);

  const nodes: Node<CircuitData>[] = course.nodes.map((n) => {
    const tasksDone = n.tasks.filter((item) => itemDone(n, item, progress)).length;
    return {
      id: n.id,
      type: 'circuit',
      position: positions.get(n.id)!,
      data: {
        node: n,
        status: statuses.get(n.id)!,
        color: (n.module && moduleColor.get(n.module)) || '#555',
        done: tasksDone,
        total: n.tasks.length,
        selected: n.id === selectedId,
      },
      draggable: false,
    };
  });

  const edges: Edge[] = course.nodes.flatMap((n) =>
    n.requires.map((r) => {
      const lit = statuses.get(r) === 'completed';
      return {
        id: `${r}->${n.id}`,
        source: r,
        target: n.id,
        animated: lit && statuses.get(n.id) !== 'completed',
        className: lit ? 'edge-lit' : 'edge-dim',
        markerEnd: { type: MarkerType.ArrowClosed, color: lit ? '#3ecf8e' : '#4a5063' },
      };
    }),
  );

  const doneCount = [...statuses.values()].filter((s) => s === 'completed').length;
  const selected = course.nodes.find((n) => n.id === selectedId) ?? null;

  return (
    <div className="course-page">
      <header className="course-header">
        <a href="#/" className="back">
          ← Courses
        </a>
        <div>
          <h1>{course.title}</h1>
          {course.goal && <div className="muted small">Goal: {course.goal}</div>}
        </div>
        <div className="header-right">
          <div className="legend">
            {course.modules.map((m) => (
              <span key={m.id}>
                <i style={{ background: moduleColor.get(m.id) }} />
                {m.title}
              </span>
            ))}
          </div>
          <div className="muted small">
            {doneCount}/{course.nodes.length} done
          </div>
          <button
            className="ghost"
            onClick={() => confirm(`Reset all progress for "${course.title}"?`) && reset()}
            title="Uncheck every task in this course"
          >
            Reset
          </button>
        </div>
      </header>
      <div className="course-body">
        <div className="graph">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.15 }}
            minZoom={0.2}
            nodesConnectable={false}
            onNodeClick={(_, n) => (location.hash = `#/c/${course.id}/${n.id}`)}
            onPaneClick={() => (location.hash = `#/c/${course.id}`)}
            proOptions={{ hideAttribution: true }}
          >
            <Background color="#2a2f3d" gap={24} />
            <Controls showInteractive={false} />
            <MiniMap
              pannable
              zoomable
              nodeColor={(n) =>
                ({ completed: '#3ecf8e', available: '#6aa9ff', 'in-progress': '#f6c945', locked: '#3a3f4d' })[
                  (n.data as CircuitData).status
                ]
              }
              maskColor="rgba(10,12,18,0.7)"
              style={{ background: '#141824' }}
            />
          </ReactFlow>
        </div>
        {selected && (
          <NodePanel
            course={course}
            node={selected}
            status={statuses.get(selected.id)!}
            statuses={statuses}
            progress={progress}
            toggle={toggle}
          />
        )}
      </div>
    </div>
  );
}

const KIND_ICON: Record<string, string> = {
  read: '📖',
  watch: '▶',
  exercise: '✎',
  practice: '↻',
  build: '⚙',
  reflect: '💭',
  quiz: '?',
};

function NodePanel({
  course,
  node,
  status,
  statuses,
  progress,
  toggle,
}: {
  course: Course;
  node: CourseNode;
  status: NodeStatus;
  statuses: Map<string, NodeStatus>;
  progress: Progress;
  toggle: (key: string) => void;
}) {
  const locked = status === 'locked';
  const title = (id: string) => course.nodes.find((n) => n.id === id)?.title ?? id;
  const unlocks = course.nodes.filter((n) => n.requires.includes(node.id));
  const left = minutesRemaining(node, progress);
  const moduleTitle = course.modules.find((m) => m.id === node.module)?.title;

  const TaskRow = ({ t }: { t: ReturnType<typeof allTasks>[number] }) => {
    const key = taskKey(node.id, t.id);
    return (
      <label className={`task ${progress[key] ? 'checked' : ''}`}>
        <input type="checkbox" checked={Boolean(progress[key])} disabled={locked} onChange={() => toggle(key)} />
        <span className="task-kind" title={t.kind}>
          {KIND_ICON[t.kind ?? ''] ?? '•'}
        </span>
        <span className="task-text">
          {t.url ? (
            <a href={t.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
              {t.text}
            </a>
          ) : (
            t.text
          )}
        </span>
        {t.minutes && <span className="task-min">{t.minutes}m</span>}
      </label>
    );
  };

  return (
    <aside className="panel">
      <a className="close" href={`#/c/${course.id}`} title="Close">
        ×
      </a>
      <div className="muted small">
        {node.type}
        {moduleTitle && ` · ${moduleTitle}`}
      </div>
      <h2>{node.title}</h2>
      <div className={`status-pill ${status}`}>{status.replace('-', ' ')}</div>
      {node.summary && <p className="summary">{node.summary}</p>}

      {locked && (
        <div className="locked-note">
          Finish first:
          <ul>
            {node.requires
              .filter((r) => statuses.get(r) !== 'completed')
              .map((r) => (
                <li key={r}>
                  <a href={`#/c/${course.id}/${r}`}>{title(r)}</a>
                </li>
              ))}
          </ul>
        </div>
      )}

      <h3>
        Tasks {status !== 'completed' && left > 0 && <span className="muted small">· ~{left} min left</span>}
      </h3>
      <div className="tasks">
        {node.tasks.map((item, i) =>
          isGroup(item) ? (
            <div key={i} className={`anyof ${itemDone(node, item, progress) ? 'satisfied' : ''}`}>
              <div className="anyof-label">{item.label ?? 'Do one of these'}</div>
              {item.anyOf.map((t, k) => (
                <div key={t.id}>
                  {k > 0 && <div className="or">or</div>}
                  <TaskRow t={t} />
                </div>
              ))}
            </div>
          ) : (
            <TaskRow key={item.id} t={item} />
          ),
        )}
      </div>

      {node.notes && (
        <>
          <h3>Notes</h3>
          <p className="notes">{node.notes}</p>
        </>
      )}

      {node.requires.length > 0 && (
        <>
          <h3>Builds on</h3>
          <ul className="links">
            {node.requires.map((r) => (
              <li key={r} className={statuses.get(r)}>
                <a href={`#/c/${course.id}/${r}`}>{title(r)}</a>
              </li>
            ))}
          </ul>
        </>
      )}
      {unlocks.length > 0 && (
        <>
          <h3>Unlocks</h3>
          <ul className="links">
            {unlocks.map((n) => (
              <li key={n.id} className={statuses.get(n.id)}>
                <a href={`#/c/${course.id}/${n.id}`}>{n.title}</a>
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}
