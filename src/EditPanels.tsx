import { useLayoutEffect, useRef, useState } from 'react';
import { bookInTask, retype } from './bookLinks';
import { allBooks, sectionLabel } from './books';
import {
  NODE_TYPES,
  type AnyOfGroup,
  SECTION_RE,
  TASK_KINDS,
  isGroup,
  type Course,
  type CourseNode,
  type NodeType,
  type Task,
  type TaskItem,
  type TaskKind,
} from './model';
import { useStore, validCourses } from './store';

/** Colours for modules that don't set one, in order. */
export const MODULE_PALETTE = ['#6aa9ff', '#c58bff', '#ff9f6a', '#4fd1c5', '#f6c945', '#ff7aa8', '#9ad46a'];

/** Apply a mutation to a copy of the draft. */
export type Edit = (fn: (draft: Course) => void) => void;

let tmpCounter = 0;
/** Placeholder id for something new; replaced with a readable id on save. */
export const tmpId = () => `tmp-x${Date.now().toString(36)}${(tmpCounter++).toString(36)}`;
export const isTmp = (id: string) => id.startsWith('tmp-x');

export const newTask = (): Task => ({ id: tmpId(), text: '', kind: 'read', minutes: 30 });

export function newNode(draft: Course, after: string | null): CourseNode {
  const parent = draft.nodes.find((n) => n.id === after);
  return {
    id: tmpId(),
    title: 'New node',
    type: 'concept',
    module: parent?.module,
    requires: parent ? [parent.id] : [],
    tasks: [newTask()],
  };
}

const move = <T,>(arr: T[], i: number, d: number) => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
};

/** A textarea that grows with its text, so nothing is ever cut off. */
export function AutoTextarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [props.value]);
  return <textarea ref={ref} rows={1} {...props} />;
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/** Which book, and which chapters or sections of it. */
function BookFields({
  task,
  books,
  onDone,
}: {
  task: Task;
  books: { id: string; title: string }[];
  onDone: (book: string | undefined, sections: string[] | undefined) => void;
}) {
  const [book, setBook] = useState(task.book ?? '');
  const [text, setText] = useState((task.sections ?? []).join(', '));
  const sections = text.split(/[\s,;]+/).filter(Boolean);
  const bad = sections.filter((s) => !SECTION_RE.test(s));
  const done = () => !bad.length && onDone(book || undefined, book && sections.length ? sections : undefined);
  return (
    <div className="book-fields">
      <select autoFocus aria-label="Book" value={book} onChange={(e) => setBook(e.target.value)}>
        <option value="">No book</option>
        {books.map((b) => (
          <option key={b.id} value={b.id}>
            {b.title}
          </option>
        ))}
      </select>
      <input
        aria-label="Chapters or sections"
        placeholder="4.3, 4.5"
        disabled={!book}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && done()}
      />
      <button disabled={bad.length > 0} title={bad.length ? 'Use numbers like 4, 4.3 or A.2' : undefined} onClick={done}>
        OK
      </button>
    </div>
  );
}

function OptionalToggle({ on, set }: { on?: boolean; set: (v: true | undefined) => void }) {
  return (
    <button
      className={`link-chip ${on ? 'optional-on' : 'add reveal'}`}
      title={on ? 'Optional: not needed to finish the node. Click to make it required' : 'Make this optional'}
      aria-pressed={Boolean(on)}
      onClick={() => set(on ? undefined : true)}
    >
      optional
    </button>
  );
}

/** One task: its text, then a quiet line with kind, minutes and link. Buttons show on hover. */
function TaskFields({
  task,
  onChange,
  controls,
  inChoice,
}: {
  task: Task;
  onChange: (fn: (t: Task) => void) => void;
  controls: React.ReactNode;
  inChoice?: boolean;
}) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const store = useStore();
  const books = allBooks(store.books, validCourses(store));
  const suggested = task.book ? null : bookInTask(task, books);
  const bookTitle = books.find((b) => b.id === task.book)?.title ?? task.book;
  return (
    <div className="edit-task">
      <AutoTextarea
        className="task-text-input"
        placeholder="Read §4.3 of …  (start with a verb, name the exact source)"
        value={task.text}
        onChange={(e) => onChange((t) => retype(t, e.target.value, books))}
      />
      <div className="edit-task-meta">
        <select
          className="kind-select"
          title="Kind"
          value={task.kind ?? ''}
          onChange={(e) => onChange((t) => void (t.kind = (e.target.value || undefined) as TaskKind))}
        >
          {TASK_KINDS.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <label className="minutes-field" title="Minutes">
          <input
            type="number"
            min={1}
            value={task.minutes ?? ''}
            onChange={(e) => onChange((t) => void (t.minutes = e.target.value ? Math.max(1, Number(e.target.value)) : undefined))}
          />
          min
        </label>
        {!linkOpen &&
          (task.url ? (
            <button className="link-chip" title={task.url} onClick={() => setLinkOpen(true)}>
              🔗 {hostOf(task.url)}
            </button>
          ) : (
            <button className="link-chip add reveal" onClick={() => setLinkOpen(true)}>
              + link
            </button>
          ))}
        {!bookOpen && suggested && (
          <button
            className="link-chip add"
            title={`Link it to ${books.find((b) => b.id === suggested.book)?.title}`}
            onClick={() =>
              onChange((t) => {
                t.book = suggested.book;
                t.sections = suggested.sections;
              })
            }
          >
            + 📕 {suggested.sections?.map(sectionLabel).join(', ') ?? 'this book'}
          </button>
        )}
        {!bookOpen && !suggested && (
          <button
            className={`link-chip ${task.book ? '' : 'add reveal'}`}
            title={task.book ? bookTitle : 'Link this task to a chapter of a book'}
            onClick={() => setBookOpen(true)}
          >
            {task.book ? `📕 ${task.sections?.map(sectionLabel).join(', ') ?? bookTitle}` : '+ book'}
          </button>
        )}
        {!inChoice && <OptionalToggle on={task.optional} set={(v) => onChange((t) => void (t.optional = v))} />}
        <span className="spacer" />
        <span className="reveal">{controls}</span>
      </div>
      {bookOpen && (
        <BookFields
          task={task}
          books={books}
          onDone={(book, sections) => {
            onChange((t) => {
              t.book = book;
              t.sections = sections;
            });
            setBookOpen(false);
          }}
        />
      )}
      {task.kind === 'explain' && (
        <AutoTextarea
          className="points-input"
          placeholder="Must cover, one point per line (hidden until the task is done)"
          value={(task.points ?? []).join('\n')}
          onChange={(e) => onChange((t) => void (t.points = e.target.value ? e.target.value.split('\n') : undefined))}
          onBlur={() =>
            onChange((t) => {
              const points = (t.points ?? []).map((p) => p.trim()).filter(Boolean);
              t.points = points.length ? points : undefined;
            })
          }
        />
      )}
      {linkOpen && (
        <input
          className="url"
          autoFocus
          placeholder="https://…"
          value={task.url ?? ''}
          onChange={(e) => onChange((t) => void (t.url = e.target.value.trim() || undefined))}
          onBlur={() => setLinkOpen(false)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === 'Escape') && e.currentTarget.blur()}
        />
      )}
    </div>
  );
}

export function NodeEditor({ draft, node, edit }: { draft: Course; node: CourseNode; edit: Edit }) {
  const upd = (fn: (n: CourseNode) => void) =>
    edit((d) => {
      fn(d.nodes.find((n) => n.id === node.id)!);
    });
  const updItem = (i: number, fn: (item: TaskItem, n: CourseNode) => void) => upd((n) => fn(n.tasks[i], n));

  const remove = () => {
    if (!confirm(`Delete "${node.title}"? Arrows to and from it are removed too.`)) return;
    edit((d) => {
      d.nodes = d.nodes.filter((n) => n.id !== node.id);
      for (const n of d.nodes) n.requires = n.requires.filter((r) => r !== node.id);
      for (const dl of d.deadlines) dl.nodes = dl.nodes.filter((r) => r !== node.id);
      d.deadlines = d.deadlines.filter((dl) => dl.nodes.length > 0);
    });
    location.hash = `#/c/${draft.id}`;
  };

  const itemControls = (i: number) => (
    <span className="item-controls">
      <button className="icon" title="Move up" onClick={() => upd((n) => move(n.tasks, i, -1))}>
        ↑
      </button>
      <button className="icon" title="Move down" onClick={() => upd((n) => move(n.tasks, i, 1))}>
        ↓
      </button>
      <button className="icon" title="Delete" onClick={() => upd((n) => void n.tasks.splice(i, 1))}>
        ✕
      </button>
    </span>
  );

  return (
    <aside className="panel edit-panel">
      <a className="close" href={`#/c/${draft.id}`} title="Close">
        ×
      </a>
      <div className="muted small">Editing node{!isTmp(node.id) && <> · id <code>{node.id}</code></>}</div>

      <label className="field">
        <span>Title</span>
        <input value={node.title} onChange={(e) => upd((n) => void (n.title = e.target.value))} />
      </label>
      <div className="field-row">
        <label className="field">
          <span>Type</span>
          <select value={node.type} onChange={(e) => upd((n) => void (n.type = e.target.value as NodeType))}>
            {NODE_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Module</span>
          <select value={node.module ?? ''} onChange={(e) => upd((n) => void (n.module = e.target.value || undefined))}>
            <option value="">(none)</option>
            {draft.modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title || '(untitled)'}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="check-field">
        <input type="checkbox" checked={Boolean(node.optional)} onChange={(e) => upd((n) => void (n.optional = e.target.checked || undefined))} />
        Optional <span className="muted small">never locks other nodes, and isn't planned or counted</span>
      </label>
      <label className="field">
        <span>Why it's useful</span>
        <AutoTextarea value={node.why ?? ''} onChange={(e) => upd((n) => void (n.why = e.target.value || undefined))} />
      </label>

      <h3>Tasks</h3>
      <div className="edit-tasks">
        {node.tasks.map((item, i) =>
          isGroup(item) ? (
            <div key={i} className="edit-group">
              <div className="edit-group-head">
                <input
                  className="group-label"
                  placeholder="Do one of these"
                  value={item.label ?? ''}
                  onChange={(e) => updItem(i, (it) => void ((it as AnyOfGroup).label = e.target.value || undefined))}
                />
                <OptionalToggle on={item.optional} set={(v) => updItem(i, (it) => void (it.optional = v))} />
                <span className="reveal">{itemControls(i)}</span>
              </div>
              {item.anyOf.map((t, k) => (
                <div key={t.id}>
                  {k > 0 && <div className="or">or</div>}
                  <TaskFields
                    inChoice
                    task={t}
                    onChange={(fn) => updItem(i, (it) => fn((it as AnyOfGroup).anyOf[k]))}
                    controls={
                      <button
                        className="icon"
                        title="Remove this option"
                        onClick={() =>
                          upd((n) => {
                            const g = n.tasks[i] as AnyOfGroup;
                            g.anyOf.splice(k, 1);
                            if (g.anyOf.length === 1) n.tasks[i] = { ...g.anyOf[0], optional: g.optional }; // a choice of one is a task
                          })
                        }
                      >
                        ✕
                      </button>
                    }
                  />
                </div>
              ))}
              <button className="link" onClick={() => updItem(i, (it) => void (it as AnyOfGroup).anyOf.push(newTask()))}>
                + another option
              </button>
            </div>
          ) : (
            <div key={i} className="edit-plain">
              <TaskFields
                task={item}
                onChange={(fn) => updItem(i, (it) => fn(it as Task))}
                controls={
                  <>
                    <button
                      className="icon"
                      title="Add an alternative (do this OR that)"
                      onClick={() =>
                        upd((n) => {
                          const { optional, ...t } = n.tasks[i] as Task;
                          n.tasks[i] = { anyOf: [t, newTask()], optional };
                        })
                      }
                    >
                      or
                    </button>
                    {itemControls(i)}
                  </>
                }
              />
            </div>
          ),
        )}
        <button className="link" onClick={() => upd((n) => void n.tasks.push(newTask()))}>
          + task
        </button>
      </div>

      <h3>Prerequisites</h3>
      <p className="muted small">
        Drag from the dot under a node to the node that needs it. Click an arrow and press Delete to remove it.
      </p>

      <button className="danger" onClick={remove}>
        Delete node
      </button>
    </aside>
  );
}

export function CourseEditor({ draft, edit, onDelete }: { draft: Course; edit: Edit; onDelete: () => void }) {
  return (
    <aside className="panel edit-panel">
      <div className="muted small">Editing course · click a node to edit it</div>
      <label className="field">
        <span>Title</span>
        <input value={draft.title} onChange={(e) => edit((d) => void (d.title = e.target.value))} />
      </label>
      <label className="field">
        <span>Description</span>
        <input value={draft.description ?? ''} onChange={(e) => edit((d) => void (d.description = e.target.value || undefined))} />
      </label>
      <label className="field">
        <span>Goal</span>
        <textarea rows={2} value={draft.goal ?? ''} onChange={(e) => edit((d) => void (d.goal = e.target.value || undefined))} />
      </label>

      <h3>Modules</h3>
      <div className="edit-modules">
        {draft.modules.map((m, i) => (
          <div key={m.id} className="edit-module">
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(m.color ?? '') ? m.color : MODULE_PALETTE[i % MODULE_PALETTE.length]}
              onChange={(e) => edit((d) => void (d.modules[i].color = e.target.value))}
            />
            <input value={m.title} placeholder="Module name" onChange={(e) => edit((d) => void (d.modules[i].title = e.target.value))} />
            <button
              className="icon"
              title="Remove module (its nodes stay)"
              onClick={() =>
                edit((d) => {
                  d.modules.splice(i, 1);
                  for (const n of d.nodes) if (n.module === m.id) n.module = undefined;
                })
              }
            >
              ✕
            </button>
          </div>
        ))}
        <button className="link" onClick={() => edit((d) => void d.modules.push({ id: tmpId(), title: '' }))}>
          + module
        </button>
      </div>

      <button className="danger" onClick={onDelete}>
        Delete course
      </button>
    </aside>
  );
}
