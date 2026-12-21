import { isGroup, itemDone, taskKey, type CourseNode, type Progress, type Task, type TaskItem } from './model';
import { toggleTask } from './store';

export const KIND_ICON: Record<string, string> = {
  read: '📖',
  watch: '▶',
  exercise: '✎',
  practice: '↻',
  build: '⚙',
  reflect: '💭',
  quiz: '?',
};

export function TaskRow({
  courseId,
  node,
  task,
  progress,
  disabled,
  minutes,
  suffix,
}: {
  courseId: string;
  node: CourseNode;
  task: Task;
  progress: Progress;
  disabled?: boolean;
  minutes?: number;
  suffix?: string;
}) {
  const checked = Boolean(progress[taskKey(node.id, task.id)]);
  const m = minutes ?? task.minutes;
  return (
    <label className={`task ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={() => toggleTask(courseId, node.id, task.id)} />
      <span className="check" aria-hidden="true">
        <svg viewBox="0 0 12 12">
          <path d="M2.5 6.4l2.3 2.3 4.7-5.2" />
        </svg>
      </span>
      <span className="task-kind" title={task.kind}>
        {KIND_ICON[task.kind ?? ''] ?? '•'}
      </span>
      <span className="task-text">
        <span className="strike">
          {task.url ? (
            <a href={task.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
              {task.text}
            </a>
          ) : (
            task.text
          )}
        </span>
        {suffix && <span className="muted small"> {suffix}</span>}
      </span>
      {m && <span className="task-min">{m}m</span>}
    </label>
  );
}

/** A task, or a "do one of these" box. */
export function TaskItemView(props: {
  courseId: string;
  node: CourseNode;
  item: TaskItem;
  progress: Progress;
  disabled?: boolean;
  minutes?: number;
  suffix?: string;
}) {
  const { item, node, progress } = props;
  if (!isGroup(item)) return <TaskRow {...props} task={item} />;
  return (
    <div className={`anyof ${itemDone(node, item, progress) ? 'satisfied' : ''}`}>
      <div className="anyof-label">
        {item.label ?? 'Do one of these'}
        {props.suffix && <span> {props.suffix}</span>}
      </div>
      {item.anyOf.map((t, k) => (
        <div key={t.id}>
          {k > 0 && <div className="or">or</div>}
          <TaskRow {...props} task={t} suffix={undefined} minutes={undefined} />
        </div>
      ))}
    </div>
  );
}
