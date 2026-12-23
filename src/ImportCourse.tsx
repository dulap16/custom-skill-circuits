// "Import course": take a course written elsewhere (e.g. by Claude in the Claude
// app using the skill-circuits-course skill), check it, and save it to courses/.
import { useEffect, useMemo, useRef, useState } from 'react';
import { saveFiles, uploadPdf } from './api';
import { importBooks } from './bookLinks';
import { booksToYaml, missingPdfs, parseBooks, type Book } from './books';
import { usePdfPicker } from './MissingBooks';
import { courseToYaml, parseCourse } from './model';
import { loadPdfs, putBooks, putCourse, useStore } from './store';

/** Accept a bare YAML file or a chat reply with the YAML inside a ``` fence. */
export function extractYaml(text: string): string {
  const fence = /```(?:ya?ml)?[^\n]*\n([\s\S]*?)```/i.exec(text);
  return (fence ? fence[1] : text).trim() + '\n';
}

function PdfRow({ book, file, onFile }: { book: Book; file?: File; onFile: (f: File) => void }) {
  const { over, pick, dropProps, input } = usePdfPicker(onFile);
  return (
    <li className={over ? 'over' : ''} {...dropProps}>
      <div className="missing-text">
        <span>{book.title}</span>
        <span className={`small ${file ? 'picked' : 'muted'}`}>{file ? `✓ ${file.name}` : [book.author, book.edition].filter(Boolean).join(' · ')}</span>
      </div>
      <div className="missing-actions">
        {book.url && (
          <a href={book.url} target="_blank" rel="noreferrer">
            Where to get it
          </a>
        )}
        <button onClick={pick}>{file ? 'Change…' : 'Add PDF…'}</button>
      </div>
      {input}
    </li>
  );
}

export function ImportDialog({ initialText, onClose }: { initialText: string; onClose: () => void }) {
  const store = useStore();
  const [text, setText] = useState(initialText);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pdfs, setPdfs] = useState<Record<string, File>>({});
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);

  const parsed = useMemo(() => {
    if (!text.trim()) return null;
    const yaml = extractYaml(text);
    const { course, issues } = parseCourse(yaml, 'pasted course');
    if (!course) return { fitted: null, issues };
    // New books come along in the same file.
    const brought = parseBooks(yaml, 'books');
    const bad = brought.issues.length > 0;
    return { fitted: bad ? null : importBooks(course, brought.books, store.books), issues: [...issues, ...brought.issues] };
  }, [text, store.books]);
  const fitted = parsed?.fitted ?? null;
  const course = fitted?.course ?? null;
  const errors = parsed?.issues.filter((i) => i.level === 'error') ?? [];
  const warnings = parsed?.issues.filter((i) => i.level === 'warning') ?? [];
  const existing = course ? store.courses.find((c) => c.course?.id === course.id)?.course : undefined;

  // Books this course needs that can't be downloaded: ask for them while the owner is here.
  const missing = fitted && course ? missingPdfs(fitted.books, [course], store.pdfs, store.progress).filter((m) => !m.book.pdf) : [];

  const readFile = async (f: File) => setText(await f.text());

  const doImport = async () => {
    if (!fitted || !course) return;
    setSaving(true);
    setError(null);
    try {
      // PDFs first: if one is refused, nothing has been imported yet.
      for (const { book } of missing) if (pdfs[book.id]) await uploadPdf(book.id, pdfs[book.id]);
      await loadPdfs();
      const booksText = booksToYaml(fitted.books);
      const files = [{ path: `courses/${course.id}.yaml`, content: courseToYaml(course) }];
      // In one go: saving a file can reload the page, which would cut off a second save.
      if (booksText !== booksToYaml(store.books)) files.push({ path: 'books.yaml', content: booksText });
      await saveFiles(files);
      putBooks(fitted.books);
      putCourse(course);
      onClose();
      location.hash = `#/c/${course.id}`;
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="modal"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) void readFile(f);
        }}
      >
        <div className="modal-head">
          <h2>Import course</h2>
          <button className="icon" onClick={onClose} title="Close">
            ✕
          </button>
        </div>
        <p className="muted small">
          Drop the <code>.yaml</code> file Claude gave you, choose it, or paste the text (a whole chat reply is fine; the
          YAML block is picked out).
        </p>
        <textarea
          className="import-text"
          autoFocus
          spellCheck={false}
          placeholder={'id: my-course\ntitle: My course\nnodes:\n  - id: start\n    ...'}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="import-row">
          <button onClick={() => fileInput.current?.click()}>Choose file…</button>
          <input
            ref={fileInput}
            type="file"
            accept=".yaml,.yml,text/yaml,text/plain"
            hidden
            onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])}
          />
          {parsed && (
            <div className={`import-status ${course ? 'ok' : 'bad'}`}>
              {course ? (
                <>
                  ✓ <strong>{course.title}</strong> · {course.nodes.length} nodes
                  {course.deadlines.length > 0 && ` · ${course.deadlines.length} deadline${course.deadlines.length > 1 ? 's' : ''}`}
                  {warnings.length > 0 && <span className="muted"> · {warnings.length} warning{warnings.length > 1 ? 's' : ''}</span>}
                </>
              ) : (
                `${errors.length} problem${errors.length === 1 ? '' : 's'} to fix first`
              )}
            </div>
          )}
        </div>
        {errors.length > 0 && (
          <ul className="import-issues">
            {errors.slice(0, 8).map((i, k) => (
              <li key={k}>
                {i.where.replace(/^pasted course ?/, '')} {i.message}
              </li>
            ))}
            {errors.length > 8 && <li>…and {errors.length - 8} more</li>}
          </ul>
        )}
        {fitted && (fitted.added.length > 0 || fitted.linked > 0) && (
          <p className="import-books">
            {fitted.added.length > 0 && (
              <>
                New on your Books page: {fitted.added.map((b) => `${b.title}${b.pdf ? ' (free PDF)' : ''}`).join(', ')}.{' '}
              </>
            )}
            {fitted.linked > 0 && `${fitted.linked} task${fitted.linked > 1 ? 's' : ''} linked to a book you have.`}
          </p>
        )}
        {missing.length > 0 && (
          <div className="missing-books in-import">
            <p>{missing.length === 1
                ? 'No free PDF for this book. If you have it, add it now, or later from the home page.'
                : 'No free PDFs for these books. Add the ones you have now, or later from the home page.'}</p>
            <ul>
              {missing.map(({ book }) => (
                <PdfRow key={book.id} book={book} file={pdfs[book.id]} onFile={(f) => setPdfs((p) => ({ ...p, [book.id]: f }))} />
              ))}
            </ul>
          </div>
        )}
        {existing && (
          <p className="import-replace">
            This replaces your existing course “{existing.title}”. Checked tasks whose ids didn't change stay checked.
          </p>
        )}
        {error && <pre className="error-box">{error}</pre>}
        <div className="form-actions">
          <button className="primary" disabled={!course || saving} onClick={doImport}>
            {saving ? 'Importing…' : existing ? 'Replace course' : 'Import'}
          </button>
          <button className="ghost" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
