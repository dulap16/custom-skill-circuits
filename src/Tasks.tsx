import { canEdit } from './api';
import { readHref, sectionLabel } from './books';
import { explainHref } from './explain';
import { isGroup, itemDone, taskKey, type CourseNode, type Progress, type Task, type TaskItem } from './model';
import { toggleTask, useStore } from './store';

export const KIND_ICON: Record<string, string> = {
  read: '📖',
  watch: '▶',
  exercise: '✎',
  practice: '↻',
  build: '⚙',
  reflect: '💭',
  explain: '🗣',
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
  const { pdfs } = useStore();
  const checked = Boolean(progress[taskKey(node.id, task.id)]);
  const m = minutes ?? task.minutes;
  // An explain task is done on its own page, not by ticking it (a static build has no page).
  const page = task.kind === 'explain' && canEdit && !disabled ? explainHref(courseId, node.id, task.id) : null;
  // A book task opens the book at its section. Without the PDF: its web link if it has
  // one, else the book's page, where the PDF can be added.
  const inBook = task.book !== undefined && (task.book in pdfs || !task.url);
  const href = page ?? (inBook ? readHref(task.book!, task.sections?.[0]) : task.url);
  const onChange = () => {
    if (page && !checked) location.hash = page;
    else toggleTask(courseId, node.id, task.id);
  };
  return (
    <label className={`task ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={onChange} />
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
          {href ? (
            <a href={href} {...(page || inBook ? {} : { target: '_blank', rel: 'noreferrer' })} onClick={(e) => e.stopPropagation()}>
              {task.text}
            </a>
          ) : (
            task.text
          )}
        </span>
        {inBook && (task.sections?.length ?? 0) > 1 && (
          <span className="task-sections">
            {task.sections!.map((s) => (
              <a key={s} href={readHref(task.book!, s)} onClick={(e) => e.stopPropagation()}>
                {sectionLabel(s)}
              </a>
            ))}
          </span>
        )}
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
