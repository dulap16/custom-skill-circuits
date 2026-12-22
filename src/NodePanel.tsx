import { minutesRemaining, requiredItems, type Course, type CourseNode, type NodeStatus, type Progress, type TaskItem } from './model';
import { fmtDay } from './schedule';
import { TaskItemView } from './Tasks';

export function NodePanel({
  course,
  node,
  status,
  progress,
  planned,
}: {
  course: Course;
  node: CourseNode;
  status: NodeStatus;
  progress: Progress;
  planned?: { first: string; last: string };
}) {
  const locked = status === 'locked';
  const left = minutesRemaining(node, progress);
  const extras = node.tasks.filter((item) => item.optional);
  const list = (items: TaskItem[]) => (
    <div className={`tasks ${locked ? 'locked' : ''}`}>
      {items.map((item, i) => (
        <TaskItemView key={i} courseId={course.id} node={node} item={item} progress={progress} disabled={locked} />
      ))}
    </div>
  );
  const moduleTitle = course.modules.find((m) => m.id === node.module)?.title;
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
      <div className="pill-row">
        <span className={`status-pill ${status}`}>{status.replace('-', ' ')}</span>
        {node.optional && <span className="optional-pill">optional</span>}
        {planned && status !== 'completed' && (
          <span className="plan-pill">
            planned {fmtDay(planned.first)}
            {planned.last !== planned.first && ` – ${fmtDay(planned.last)}`}
          </span>
        )}
      </div>
      {node.why && <p className="why">{node.why}</p>}

      <h3>
        Tasks {status !== 'completed' && left > 0 && <span className="muted small">· ~{left} min left</span>}
      </h3>
      {list(requiredItems(node))}
      {extras.length > 0 && (
        <>
          <h3>
            Going further <span className="muted small">· optional</span>
          </h3>
          {list(extras)}
        </>
      )}
    </aside>
  );
}
