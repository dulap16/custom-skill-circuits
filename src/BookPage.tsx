// One book: add or open its PDF, and every task that uses it, chapter by chapter.
import { useEffect, useMemo, useRef, useState } from 'react';
import { canEdit, downloadPdf, uploadPdf } from './api';
import {
  allBooks,
  byChapter,
  findSection,
  flatContents,
  readHref,
  sectionLabel,
  tasksOfBook,
  titleText,
  type Book,
  type BookTask,
  type ContentsEntry,
} from './books';
import { computeStatuses, itemDone, makeId, taskKey, type Progress } from './model';
import { fmtMinutes } from './schedule';
import { loadPdfs, saveBook, useStore, validCourses } from './store';
import { TaskRow } from './Tasks';

/** The tasks in `tasks`, each run from the same node labelled once. */
export function BookTasks({ tasks, chapter }: { tasks: BookTask[]; chapter: string | null }) {
  const { progress } = useStore();
  const statuses = useMemo(
    () => new Map([...new Set(tasks.map((t) => t.course))].map((c) => [c.id, computeStatuses(c, progress[c.id] ?? {})])),
    [tasks, progress],
  );
  return (
    <div className="book-tasks">
      {tasks.map(({ course, node, task, group }, i) => {
        const p: Progress = progress[course.id] ?? {};
        const prev = tasks[i - 1];
        const other = group && itemDone(node, group, p) && !p[taskKey(node.id, task.id)];
        // Say where in the chapter, unless the task's text or its links already do.
        const s = task.sections?.length === 1 ? task.sections[0] : null;
        const where = s && s !== chapter && !task.text.includes(s) && sectionLabel(s);
        return (
          <div key={`${course.id}/${node.id}/${task.id}`} className={`agenda-item ${other ? 'not-needed' : ''}`}>
            {!(prev?.course === course && prev.node === node) && (
              <a className="agenda-node" href={`#/c/${course.id}/${node.id}`}>
                {course.title} · {node.title}
              </a>
            )}
            <TaskRow
              courseId={course.id}
              node={node}
              task={task}
              progress={p}
              disabled={statuses.get(course.id)?.get(node.id) === 'locked'}
              suffix={[where, (node.optional || task.optional || group?.optional) && 'optional', group && (other ? 'done another way' : 'one of several options')].filter(Boolean).join(' · ') || undefined}
            />
          </div>
        );
      })}
    </div>
  );
}

const optional = (v: string) => v.trim() || undefined;

/** Adds a book, or changes the details of one. */
export function BookForm({ book, onClose, onSaved }: { book?: Book; onClose: () => void; onSaved?: (b: Book) => void }) {
  const store = useStore();
  const [draft, setDraft] = useState({
    title: book?.title ?? '',
    author: book?.author ?? '',
    edition: book?.edition ?? '',
    aliases: (book?.aliases ?? []).join(', '),
    url: book?.url ?? '',
    pdf: book?.pdf ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const field = (key: keyof typeof draft, label: string, placeholder = '') => (
    <label className="field">
      <span>{label}</span>
      <input autoFocus={key === 'title'} placeholder={placeholder} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
    </label>
  );
  const save = async () => {
    const taken = new Set(allBooks(store.books, validCourses(store)).map((b) => b.id));
    const aliases = draft.aliases.split(',').map((a) => a.trim()).filter(Boolean);
    const next: Book = {
      id: book?.id ?? makeId(draft.title, taken, 'book'),
      title: draft.title.trim(),
      author: optional(draft.author),
      edition: optional(draft.edition),
      aliases: aliases.length ? aliases : undefined,
      url: optional(draft.url),
      pdf: optional(draft.pdf),
      pages: book?.pages ?? {},
    };
    try {
      await saveBook(next);
      onClose();
      onSaved?.(next);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <form
      className="book-form"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {field('title', 'Title')}
      <div className="field-row">
        {field('author', 'Author')}
        {field('edition', 'Edition', '3rd ed.')}
      </div>
      {field('aliases', 'Also called, to recognise it in tasks', 'CLRS, the algorithms book')}
      {field('url', 'Where to get it', 'https://…')}
      {field('pdf', 'Direct link to a free PDF', 'https://….pdf')}
      {error && <pre className="error-box">{error}</pre>}
      <div className="form-actions">
        <button className="primary" disabled={!draft.title.trim()}>
          {book ? 'Save' : 'Add book'}
        </button>
        <button type="button" className="ghost" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function BookPage({ bookId }: { bookId: string }) {
  const store = useStore();
  const courses = useMemo(() => validCourses(store), [store.courses]);
  const book = allBooks(store.books, courses).find((b) => b.id === bookId);
  const tasks = useMemo(() => tasksOfBook(courses, bookId), [courses, bookId]);
  const chapters = useMemo(() => byChapter(tasks), [tasks]);
  const size: number | undefined = store.pdfs[bookId];
  const [contents, setContents] = useState<ContentsEntry[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setContents([]);
    if (size === undefined) return;
    let open = true;
    import('./pdf')
      .then((m) => m.contentsOf(bookId, size))
      .then((c) => open && setContents(c))
      .catch((e) => open && setError(`Couldn't read the PDF: ${(e as Error).message}`));
    return () => void (open = false);
  }, [bookId, size]);

  if (!book)
    return (
      <div className="list-page">
        <a href="#/books" className="back">
          ← Books
        </a>
        <p className="muted">There's no book called “{bookId}”.</p>
      </div>
    );

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await fn();
      await loadPdfs();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const add = (file: File | undefined) => {
    if (!file || busy) return;
    if (size !== undefined && !confirm(`Replace the PDF of "${book.title}" with ${file.name}?`)) return;
    void run('Adding…', () => uploadPdf(bookId, file));
  };

  const isDone = (t: BookTask) => Boolean(store.progress[t.course.id]?.[taskKey(t.node.id, t.task.id)]);
  const minutes = (list: BookTask[]) => list.reduce((s, t) => s + (t.task.minutes ?? 0), 0);
  const sections = flatContents(contents);
  const titleOf = (chapter: string) => {
    const e = sections.find((x) => x.section === chapter);
    return e && titleText(e.title);
  };
  const used = new Set(chapters.map((c) => c.chapter));
  const unused = sections.filter((e) => e.section && !e.section.includes('.') && !used.has(e.section));

  return (
    <div
      className="list-page book-page"
      onDragOver={(e) => canEdit && e.preventDefault()}
      onDrop={(e) => {
        if (!canEdit) return;
        e.preventDefault();
        add(e.dataTransfer.files[0]);
      }}
    >
      <header className="list-header">
        <div>
          <a href="#/books" className="back">
            ← Books
          </a>
          <h1>{book.title}</h1>
          <div className="muted">{[book.author, book.edition].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="list-actions">
          {size !== undefined && (
            <a className="button primary" href={readHref(bookId)}>
              Read
            </a>
          )}
          {canEdit && size !== undefined && (
            <button disabled={busy !== null} onClick={() => fileInput.current?.click()}>
              {busy ?? 'Replace PDF'}
            </button>
          )}
          {canEdit && !editing && <button onClick={() => setEditing(true)}>Edit details</button>}
        </div>
      </header>
      <input
        ref={fileInput}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => {
          add(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {editing && <BookForm book={book} onClose={() => setEditing(false)} />}

      {canEdit && size === undefined && (
        <div className="pdf-drop">
          <p>
            Drop the PDF here{book.edition && ` (${book.edition}, so the section numbers match)`} and tasks open it at the right chapter.
          </p>
          <div className="pdf-drop-actions">
            {book.pdf && (
              <button className="primary" disabled={busy !== null} onClick={() => run('Downloading…', () => downloadPdf(bookId))}>
                Download the free PDF
              </button>
            )}
            <button disabled={busy !== null} onClick={() => fileInput.current?.click()}>
              Choose file…
            </button>
            {(book.url ?? book.pdf) && (
              <a href={book.url ?? book.pdf} target="_blank" rel="noreferrer">
                Where to get it
              </a>
            )}
            {busy && <span className="muted small">{busy}</span>}
          </div>
        </div>
      )}
      {error && <pre className="error-box">{error}</pre>}

      {tasks.length > 0 && (
        <p className="muted">
          {tasks.filter(isDone).length} of {tasks.length} tasks done · {fmtMinutes(minutes(tasks))} in total
        </p>
      )}
      {tasks.length === 0 && <p className="muted">No tasks use this book yet. Link one in a course: Edit, then “+ book” under the task.</p>}

      {chapters.map(({ chapter, tasks: list }) => {
        const place = chapter && size !== undefined ? findSection(chapter, contents, book.pages) : null;
        const title = chapter ? titleOf(chapter) : undefined;
        const name = chapter ? `${sectionLabel(chapter)}${title ? `: ${title}` : ''}` : 'No chapter given';
        const done = list.filter(isDone).length;
        return (
          <section key={chapter ?? '-'} className="book-chapter">
            <div className="book-chapter-head">
              <h2>{place ? <a href={readHref(bookId, chapter!)}>{name}</a> : name}</h2>
              <span className="muted small">
                {done}/{list.length} tasks · {fmtMinutes(minutes(list))}
              </span>
            </div>
            <div className="bar">
              <div style={{ width: `${(done / list.length) * 100}%` }} />
            </div>
            <BookTasks tasks={list} chapter={chapter} />
          </section>
        );
      })}
      {tasks.length > 0 && unused.length > 0 && (
        <section className="book-unused">
          <h2>Chapters no task uses</h2>
          <ul>
            {unused.map((e) => (
              <li key={e.section}>
                <a href={readHref(bookId, e.section!)}>
                  {sectionLabel(e.section!)}: {titleText(e.title)}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
