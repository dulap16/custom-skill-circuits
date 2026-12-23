// "These books need a PDF": books that tasks use but that can't be opened yet, each
// with a button to add the PDF. A reminder, not a blocker: rows can be hidden.
import { useMemo, useRef, useState } from 'react';
import { canEdit, downloadPdf, uploadPdf } from './api';
import { missingPdfs, type MissingPdf } from './books';
import { isGroup } from './model';
import { usePlan } from './PlanPage';
import { fmtDay, today } from './schedule';
import { hideMissingBook, loadPdfs, useStore } from './store';

/** Opens the file picker, and takes files dropped on the element with `dropProps`. */
export function usePdfPicker(onFile: (f: File) => void) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return {
    over,
    pick: () => input.current?.click(),
    dropProps: {
      onDragOver: (e: React.DragEvent) => {
        e.preventDefault();
        setOver(true);
      },
      onDragLeave: () => setOver(false),
      onDrop: (e: React.DragEvent) => {
        // The page around it takes dropped files too.
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        const f = e.dataTransfer.files[0];
        if (f) onFile(f);
      },
    },
    input: (
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onFile(f);
        }}
      />
    ),
  };
}

function Row({ missing: { book, tasks }, next, onHide }: { missing: MissingPdf; next?: string; onHide?: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (label: string, fn: () => Promise<void>) => {
    if (busy) return;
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
  const { over, pick, dropProps, input } = usePdfPicker((f) => void run('Adding…', () => uploadPdf(book.id, f)));
  const when = next && (next === today() ? 'you need it today' : `first needed ${fmtDay(next)}`);
  return (
    <li className={over ? 'over' : ''} {...dropProps}>
      <div className="missing-text">
        <a href={`#/books/${book.id}`}>{book.title}</a>
        <span className="muted small">
          {[book.author, book.edition, `${tasks.length} task${tasks.length > 1 ? 's' : ''}`, when].filter(Boolean).join(' · ')}
        </span>
      </div>
      <div className="missing-actions">
        {book.url && (
          <a href={book.url} target="_blank" rel="noreferrer">
            Where to get it
          </a>
        )}
        {book.pdf && (
          <button disabled={busy !== null} onClick={() => void run('Downloading…', () => downloadPdf(book.id))}>
            Download
          </button>
        )}
        <button disabled={busy !== null} onClick={pick}>
          {busy ?? 'Add PDF…'}
        </button>
        {onHide && (
          <button className="ghost" title="Don't remind me here. It stays on the Books page" onClick={onHide}>
            Hide
          </button>
        )}
      </div>
      {input}
      {error && <pre className="error-box">{error}</pre>}
    </li>
  );
}

/** On the home page: the ones needed soonest, and each can be hidden. On the Books page: all. */
export function MissingBooks({ home }: { home?: boolean }) {
  const store = useStore();
  const { plan, courses } = usePlan();

  const rows = useMemo(() => {
    const next = new Map<string, string>();
    for (const day of plan.days)
      for (const { item } of day.items)
        for (const t of isGroup(item) ? item.anyOf : [item]) if (t.book && !next.has(t.book)) next.set(t.book, day.date);
    return missingPdfs(store.books, courses, store.pdfs, store.progress)
      .map((missing) => ({ missing, next: next.get(missing.book.id) }))
      .sort((a, b) => (a.next ?? '9').localeCompare(b.next ?? '9'));
  }, [plan, courses, store.books, store.pdfs, store.progress]);

  const wanted = home ? rows.filter((r) => !store.hiddenBooks.includes(r.missing.book.id)) : rows;
  if (!canEdit || wanted.length === 0) return null;
  const shown = home ? wanted.slice(0, 3) : wanted;
  return (
    <section className="missing-books">
      <h2>{wanted.length === 1 ? 'One book needs a PDF' : `${wanted.length} books need a PDF`}</h2>
      <p className="muted small">Add it, or drop it on the book's line, and its tasks open at the right chapter. You can do without, too.</p>
      <ul>
        {shown.map(({ missing, next }) => (
          <Row key={missing.book.id} missing={missing} next={next} onHide={home ? () => hideMissingBook(missing.book.id) : undefined} />
        ))}
      </ul>
      {shown.length < wanted.length && <a href="#/books">{wanted.length - shown.length} more on the Books page →</a>}
    </section>
  );
}
