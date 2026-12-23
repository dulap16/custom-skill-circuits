// The book itself: the PDF, its contents, and the tasks for the chapter you're in.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { openPdf, readContents } from './pdf'; // before the viewer, which needs pdf.js loaded
import { EventBus, LinkTarget, PDFFindController, PDFLinkService, PDFViewer } from 'pdfjs-dist/legacy/web/pdf_viewer.mjs';
import 'pdfjs-dist/legacy/web/pdf_viewer.css';
import { BookTasks } from './BookPage';
import { allBooks, byChapter, chapterOf, findSection, flatContents, sectionLabel, tasksOfBook, type ContentsEntry, type Place } from './books';
import { saveBook, useStore, validCourses } from './store';

const lastPageKey = (bookId: string) => `skill-circuits:book-page:${bookId}`;

interface Viewer {
  bus: EventBus;
  links: PDFLinkService;
  viewer: PDFViewer;
  doc: PDFDocumentProxy;
  contents: ContentsEntry[];
}

function ContentsList({ entries, used, current, onOpen }: { entries: ContentsEntry[]; used: Set<string>; current: ContentsEntry | null; onOpen: (e: ContentsEntry) => void }) {
  return (
    <ul>
      {entries.map((e, i) => {
        const inside = flatContents(e.children);
        const line = (
          <button
            className={`contents-line ${e === current ? 'current' : ''} ${e.section && used.has(e.section) ? 'used' : ''}`}
            title={e.section && used.has(e.section) ? 'A task uses this' : undefined}
            disabled={e.page === null}
            onClick={(ev) => {
              ev.preventDefault(); // don't fold the chapter
              onOpen(e);
            }}
          >
            <span>{e.title}</span>
            <span className="muted">{e.page}</span>
          </button>
        );
        return (
          <li key={i}>
            {inside.length === 0 ? (
              line
            ) : (
              <details open={inside.some((x) => x === current || (x.section && used.has(x.section)))}>
                <summary>{line}</summary>
                <ContentsList entries={e.children} used={used} current={current} onOpen={onOpen} />
              </details>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function ReaderPage({ bookId, section }: { bookId: string; section?: string }) {
  const store = useStore();
  const courses = useMemo(() => validCourses(store), [store.courses]);
  const book = allBooks(store.books, courses).find((b) => b.id === bookId) ?? { id: bookId, title: bookId, pages: {} };
  const tasks = useMemo(() => tasksOfBook(courses, bookId), [courses, bookId]);
  const container = useRef<HTMLDivElement>(null);
  const contentsNav = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<Viewer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageText, setPageText] = useState('1');
  const [place, setPlace] = useState<Place | null>(null);
  const [found, setFound] = useState<string | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    const bus = new EventBus();
    const links = new PDFLinkService({ eventBus: bus, externalLinkTarget: LinkTarget.BLANK, externalLinkRel: 'noreferrer', ignoreDestinationZoom: true });
    const find = new PDFFindController({ eventBus: bus, linkService: links });
    const options = { container: container.current!, eventBus: bus, linkService: links, findController: find, abortSignal: abort.signal };
    const viewer = new PDFViewer(options);
    links.setViewer(viewer);
    const loading = openPdf(bookId);
    (async () => {
      const doc = await loading.promise;
      if (abort.signal.aborted) return;
      const ready = new Promise((done) => bus.on('pagesinit', done, { once: true }));
      viewer.setDocument(doc);
      links.setDocument(doc);
      const [contents] = await Promise.all([readContents(doc), ready]);
      if (abort.signal.aborted) return;
      viewer.currentScaleValue = 'auto';
      setView({ bus, links, viewer, doc, contents });
    })().catch((e) => !abort.signal.aborted && setError(`Couldn't open the PDF: ${(e as Error).message}`));
    return () => {
      abort.abort();
      setView(null);
      viewer.setDocument(null as unknown as PDFDocumentProxy);
      links.setDocument(null);
      void loading.destroy();
    };
  }, [bookId]);

  // Go where the link pointed, or back to where reading stopped.
  useEffect(() => {
    if (!view) return;
    const target = section ? findSection(section, view.contents, book.pages) : null;
    setPlace(target);
    if (target?.dest) void view.links.goToDestination(target.dest as string | unknown[] as never);
    else {
      const page = target?.page ?? (section ? 1 : Number(localStorage.getItem(lastPageKey(bookId))) || 1);
      view.viewer.scrollPageIntoView({ pageNumber: Math.min(page, view.doc.numPages) });
    }
    container.current?.focus({ preventScroll: true });
  }, [view, section]);

  useEffect(() => {
    if (!view) return;
    const abort = new AbortController();
    const { signal } = abort;
    const onPage = () => {
      const n = view.viewer.currentPageNumber;
      setPage(n);
      setPageText(String(n));
      localStorage.setItem(lastPageKey(bookId), String(n));
    };
    onPage();
    view.bus.on('pagechanging', onPage, { signal });
    view.bus.on('updatefindcontrolstate', ({ state, matchesCount }: { state: number; matchesCount: { current: number; total: number } }) =>
      setFound(state === 1 ? 'not found' : matchesCount.total ? `${matchesCount.current} of ${matchesCount.total}` : null), { signal });
    view.bus.on('updatefindmatchescount', ({ matchesCount }: { matchesCount: { current: number; total: number } }) =>
      setFound(matchesCount.total ? `${matchesCount.current} of ${matchesCount.total}` : null), { signal });
    // Fit again after a resize, unless a zoom was picked.
    const resize = new ResizeObserver(() => {
      if (Number.isNaN(Number(view.viewer.currentScaleValue))) view.viewer.currentScaleValue = 'auto';
    });
    resize.observe(container.current!);
    // The browser's own search can't see pages that aren't drawn yet.
    addEventListener(
      'keydown',
      (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
          e.preventDefault();
          search.current?.select();
        }
      },
      { signal },
    );
    return () => {
      abort.abort();
      resize.disconnect();
    };
  }, [view, bookId]);

  const searchFor = (query: string, again: boolean, back = false) => {
    if (!query) setFound(null);
    view?.bus.dispatch('find', { source: null, type: again ? 'again' : '', query, caseSensitive: false, entireWord: false, highlightAll: true, findPrevious: back, matchDiacritics: false });
  };

  const contents = view?.contents ?? [];
  const flat = useMemo(() => flatContents(contents).filter((e) => e.page !== null), [contents]);
  /** The last contents line at or before this page. */
  const current = flat.reduce<ContentsEntry | null>((best, e) => (e.page! <= page && (!best || e.page! >= best.page!) ? e : best), null);
  useEffect(() => {
    contentsNav.current?.querySelector('.contents-line.current')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [current]);
  const chapterHere = [...flat].filter((e) => e.section && e.page! <= page).sort((a, b) => a.page! - b.page!).pop()?.section ?? section;
  const chapter = chapterHere ? chapterOf(chapterHere) : null;
  const here = byChapter(tasks).find((c) => c.chapter === chapter)?.tasks ?? [];
  const used = new Set(tasks.flatMap((t) => t.task.sections ?? []));

  const missing = view && section && place?.section !== section;
  const canPin = view && section && (missing || (place?.pinned && place.page !== page));
  const pin = async () => {
    try {
      await saveBook({ ...book, pages: { ...book.pages, [section!]: page } });
      setPlace({ page, section: section!, pinned: true });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="reader">
      <header className="reader-bar">
        <a href={`#/books/${bookId}`} className="back">
          ← {book.title}
        </a>
        <div className="reader-tools">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const n = Number(pageText);
              if (view && Number.isInteger(n) && n >= 1 && n <= view.doc.numPages) view.viewer.scrollPageIntoView({ pageNumber: n });
              else setPageText(String(page));
            }}
          >
            <input aria-label="Page" className="page-input" value={pageText} onChange={(e) => setPageText(e.target.value)} onFocus={(e) => e.target.select()} />
            <span className="muted small"> of {view?.doc.numPages ?? '…'}</span>
          </form>
          <button className="icon" title="Zoom out" onClick={() => view?.viewer.decreaseScale()}>
            −
          </button>
          <button className="icon" title="Zoom in" onClick={() => view?.viewer.increaseScale()}>
            +
          </button>
          <button className="icon" title="Fit to the window" onClick={() => view && (view.viewer.currentScaleValue = 'page-width')}>
            Fit
          </button>
        </div>
        <div className="reader-search">
          {found && <span className="muted small">{found}</span>}
          <input
            ref={search}
            type="search"
            placeholder="Search the book"
            onChange={(e) => searchFor(e.target.value, false)}
            onKeyDown={(e) => e.key === 'Enter' && searchFor(e.currentTarget.value, true, e.shiftKey)}
          />
        </div>
      </header>
      {canPin && (
        <div className="reader-note">
          <span>
            {missing
              ? `This PDF's contents don't list ${sectionLabel(section)}${place ? `, so this is the start of ${sectionLabel(place.section)}` : ''}. Scroll to where it starts and save the page once.`
              : `${sectionLabel(section)} is set to start on page ${place!.page}.`}
          </span>
          <button onClick={pin}>
            {sectionLabel(section)} starts on page {page}
          </button>
        </div>
      )}
      {error && <pre className="error-box">{error}</pre>}
      <div className="reader-body">
        <aside className="reader-side">
          {here.length > 0 && (
            <div className="reader-tasks">
              <h3>Tasks for {sectionLabel(chapter!)}</h3>
              <BookTasks tasks={here} chapter={chapter} />
            </div>
          )}
          <nav className="contents" ref={contentsNav}>
            <h3>Contents</h3>
            {view && contents.length === 0 && <p className="muted small">This PDF has no table of contents built in.</p>}
            <ContentsList
              entries={contents}
              used={used}
              current={current}
              onOpen={(e) => {
                void view?.links.goToDestination(e.dest as string | unknown[] as never);
                container.current?.focus({ preventScroll: true });
              }}
            />
          </nav>
        </aside>
        <div className="reader-doc">
          <div ref={container} className="reader-scroll" tabIndex={0}>
            <div className="pdfViewer" />
          </div>
        </div>
      </div>
    </div>
  );
}
