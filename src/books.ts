// Books shared by every course: books.yaml lists them, tasks point at them with
// `book` and `sections`. The PDFs themselves live in books/<id>.pdf, outside git.
import { Document, YAMLMap, YAMLSeq, parse as parseYaml } from 'yaml';
import { ID_RE, SECTION_RE, isGroup, itemDone, type AnyOfGroup, type Course, type CourseNode, type Issue, type Progress, type Task } from './model.ts';

export interface Book {
  id: string;
  title: string;
  author?: string;
  edition?: string;
  /** Other names it goes by in tasks, to recognise it: "Beej", "the DSP guide". */
  aliases?: string[];
  /** Where to get it (publisher or library page). */
  url?: string;
  /** Direct link to a PDF that is free to download. */
  pdf?: string;
  /** PDF page where a section starts, for what the PDF's own contents don't list. */
  pages: Record<string, number>;
}

/** Parse books.yaml, or the `books` a course brings along. Never throws. */
export function parseBooks(text: string, source = 'books.yaml'): { books: Book[]; issues: Issue[] } {
  const issues: Issue[] = [];
  const err = (where: string, message: string) => issues.push({ level: 'error', where, message });
  let raw: any;
  try {
    raw = parseYaml(text);
  } catch (e) {
    err(source, `YAML does not parse: ${(e as Error).message}`);
    return { books: [], issues };
  }
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const books: Book[] = [];
  const seen = new Set<string>();
  if (raw?.books !== undefined && raw.books !== null && !Array.isArray(raw.books)) err(source, 'books must be a list');
  for (const [i, b] of (Array.isArray(raw?.books) ? raw.books : []).entries()) {
    const id = str(b?.id) ?? '';
    const where = `${source} "${id || i}"`;
    if (!ID_RE.test(id)) err(where, `book id "${id}" must be kebab-case`);
    else if (seen.has(id)) err(where, `duplicate book id "${id}"`);
    seen.add(id);
    const title = str(b?.title) ?? '';
    if (!title) err(where, 'book needs a title');
    for (const key of ['url', 'pdf'] as const)
      if (b?.[key] !== undefined && !/^https?:\/\/\S+$/.test(str(b[key]) ?? '')) err(where, `${key} must be a http(s) link`);
    let aliases: string[] | undefined;
    if (b?.aliases !== undefined) {
      if (Array.isArray(b.aliases) && b.aliases.every((a: unknown) => str(a))) aliases = b.aliases.map((a: string) => a.trim());
      else err(where, 'aliases must be a list of names');
    }
    const pages: Record<string, number> = {};
    for (const [section, page] of Object.entries(b?.pages ?? {})) {
      if (!SECTION_RE.test(section)) err(where, `"${section}" under pages is not a section number`);
      else if (!Number.isInteger(page) || (page as number) < 1) err(where, `page of section ${section} must be a whole number`);
      else pages[section] = page as number;
    }
    books.push({ id, title, author: str(b?.author), edition: str(b?.edition), aliases, url: str(b?.url), pdf: str(b?.pdf), pages });
  }
  return { books, issues };
}

export function booksToYaml(books: Book[]): string {
  const doc = new Document({
    books: books.map((b) =>
      Object.fromEntries(
        Object.entries({
          ...b,
          pages: Object.fromEntries(Object.entries(b.pages).sort(([a], [c]) => compareSections(a, c))),
        }).filter(([, v]) => v !== undefined && v !== '' && (typeof v !== 'object' || Object.keys(v).length)),
      ),
    ),
  });
  const list = doc.get('books', true);
  if (list instanceof YAMLSeq) for (const [i, b] of list.items.entries()) if (b instanceof YAMLMap && i > 0) b.spaceBefore = true;
  return doc.toString({ lineWidth: 0 });
}

// ---------------------------------------------------------------- sections

export const chapterOf = (section: string) => section.split('.')[0];

/** 2 < 2.1 < 2.10 < 3 < A */
export function compareSections(a: string, b: string): number {
  const [x, y] = [a.split('.'), b.split('.')];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] === undefined) return -1;
    if (y[i] === undefined) return 1;
    const d = x[i].localeCompare(y[i], 'en', { numeric: true });
    if (d) return d;
  }
  return 0;
}

export const sectionLabel = (s: string) =>
  s.includes('.') ? `§${s}` : /^\d/.test(s) ? `Chapter ${s}` : `Appendix ${s}`;

/** Opens the book there, or the book's page while it has no PDF. */
export const readHref = (book: string, section?: string) => `#/books/${book}/read${section ? `/${section}` : ''}`;

// ---------------------------------------------------------------- tasks per book

export interface BookTask {
  course: Course;
  node: CourseNode;
  task: Task;
  /** The "do one of these" it belongs to, if any. */
  group?: AnyOfGroup;
}

export const tasksOfBook = (courses: Course[], bookId: string): BookTask[] =>
  courses.flatMap((course) =>
    course.nodes.flatMap((node) =>
      node.tasks.flatMap((item) =>
        (isGroup(item) ? item.anyOf : [item])
          .filter((task) => task.book === bookId)
          .map((task) => ({ course, node, task, group: isGroup(item) ? item : undefined })),
      ),
    ),
  );

export interface ChapterTasks {
  /** null: tasks that name no section */
  chapter: string | null;
  tasks: BookTask[];
}

/** Tasks per chapter, in the book's order. A task about two chapters is in both. */
export function byChapter(tasks: BookTask[]): ChapterTasks[] {
  const out = new Map<string | null, BookTask[]>();
  for (const t of tasks)
    for (const ch of t.task.sections ? new Set(t.task.sections.map(chapterOf)) : [null]) out.set(ch, [...(out.get(ch) ?? []), t]);
  const first = (t: BookTask, ch: string | null) => (t.task.sections ?? []).filter((s) => chapterOf(s) === ch).sort(compareSections)[0] ?? '';
  return [...out]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : compareSections(a, b)))
    .map(([chapter, list]) => ({ chapter, tasks: [...list].sort((a, b) => compareSections(first(a, chapter), first(b, chapter))) }));
}

export interface MissingPdf {
  book: Book;
  /** Unfinished tasks that open nothing until the PDF is there */
  tasks: BookTask[];
}

/** Books without a PDF that unfinished tasks need: tasks with a web link can do without. */
export const missingPdfs = (books: Book[], courses: Course[], pdfs: Record<string, number>, progress: Record<string, Progress>): MissingPdf[] =>
  allBooks(books, courses)
    .filter((b) => !(b.id in pdfs))
    .map((book) => ({
      book,
      tasks: tasksOfBook(courses, book.id).filter(
        ({ course, node, task, group }) => !task.url && !itemDone(node, group ?? task, progress[course.id] ?? {}),
      ),
    }))
    .filter((m) => m.tasks.length > 0);

/** Every book: those in books.yaml, then ids that tasks use but nobody described yet. */
export function allBooks(books: Book[], courses: Course[]): Book[] {
  const known = new Set(books.map((b) => b.id));
  const used = new Set(courses.flatMap((c) => c.nodes.flatMap((n) => n.tasks.flatMap((i) => (isGroup(i) ? i.anyOf : [i]).flatMap((t) => t.book ?? [])))));
  return [...books, ...[...used].filter((id) => !known.has(id)).map((id) => ({ id, title: id, pages: {} }))];
}

// ---------------------------------------------------------------- the PDF's own contents

/** One line of a PDF's table of contents. */
export interface ContentsEntry {
  title: string;
  /** Its number, if the title starts with one: "4.3" */
  section: string | null;
  page: number | null;
  /** pdf.js destination: the exact spot on the page. */
  dest: string | unknown[] | null;
  children: ContentsEntry[];
}

/** "4.3 Rate monotonic" -> 4.3, "Chapter 4: Periodic tasks" -> 4, "Preface" -> null */
export function sectionInTitle(title: string): string | null {
  const m = /^\s*(chapter|section|appendix|§)?\s*(\d+(?:\.\d+)*|[A-Z](?:\.\d+)*)(?=[\s.:)–—-]|$)/i.exec(title);
  if (!m) return null;
  const section = m[2].toUpperCase();
  // "A guide to ..." is not appendix A.
  return /^[A-Z]$/.test(section) && !m[1] ? null : section;
}

/** The number without "Chapter 4:" in front, for showing next to our own label. */
export const titleText = (title: string) =>
  (sectionInTitle(title) && title.replace(/^\s*(?:chapter|section|appendix|§)?\s*[\dA-Z]+(?:\.\d+)*[\s.:)–—-]*/i, '')) || title;

export const flatContents = (entries: ContentsEntry[]): ContentsEntry[] => entries.flatMap((e) => [e, ...flatContents(e.children)]);

export interface Place {
  page: number;
  dest?: ContentsEntry['dest'];
  /** The section that was found: the one asked for, or the closest one around it. */
  section: string;
  /** Set by hand in books.yaml, so it can be corrected. */
  pinned: boolean;
}

/** Where a section starts, or else the chapter around it. */
export function findSection(section: string, contents: ContentsEntry[], pages: Record<string, number>): Place | null {
  const flat = flatContents(contents);
  for (let s = section; s; s = s.split('.').slice(0, -1).join('.')) {
    if (pages[s]) return { page: pages[s], section: s, pinned: true };
    const e = flat.find((x) => x.section === s && x.page !== null);
    if (e) return { page: e.page!, dest: e.dest, section: s, pinned: false };
  }
  return null;
}
