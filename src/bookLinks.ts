// Recognises a book in a task's text ("Read Buttazzo §4.5"), so tasks link themselves:
// while typing in edit mode, when importing a course, and as a check in the validator.
// Plain text matching; it would rather miss a book than link the wrong one.
import { allBooks, type Book } from './books.ts';
import { allTasks, type Course, type Issue, type Task } from './model.ts';

export interface BookLink {
  book: string;
  sections?: string[];
}

// ---------------------------------------------------------------- sections in a text

const NUM = String.raw`\d+(?:\.\d+)*`;
const LETTER = String.raw`[A-Z](?:\.\d+)*`;
const SEP = String.raw`\s*(?:,\s*and\b|,|&|\band\b|[-–—])\s*§?\s*`;
const word = (w: string) => String.raw`(?<![\p{L}\p{N}])(?:${w})`;
const PATTERNS: [RegExp, (n: string) => boolean][] = [
  // "chapters 2, 5 and 6", "§§4.3-4.5": any numbers may follow
  [new RegExp(String.raw`(?:${word('chapters|chs?\\.?(?=\\s*\\d+\\s*(?:,|&|and|[-–—]))|sections|secs\\.')}|§§)\s*(${NUM}(?:${SEP}${NUM})*)`, 'giu'), () => true],
  // "§4.3 and 4.5", "chapter 7": after one number, only dotted ones are surely sections
  [new RegExp(String.raw`(?:${word('chapter|chap\\.|ch\\.?|section|sect?\\.')}|§)\s*(${NUM}(?:${SEP}${NUM})*)`, 'giu'), (n) => n.includes('.')],
];
const APPENDIX = new RegExp(String.raw`${word('[Aa]ppendix|[Aa]pp\\.')}\s*(${LETTER})(?![\p{L}\p{N}])`, 'gu');

/** "2-4" -> 2, 3, 4 and "4.3-4.5" -> 4.3, 4.4, 4.5 */
function range(from: string, to: string): string[] {
  const [a, b] = [from.split('.'), to.split('.')];
  const [first, last] = [Number(a.pop()), Number(b.pop())];
  if (a.join('.') !== b.join('.') || last <= first || last - first > 30) return [from, to];
  return Array.from({ length: last - first + 1 }, (_, i) => [...a, first + i].join('.'));
}

/** Chapter and section numbers named in a text, in order. */
export function sectionsIn(text: string): string[] {
  const hits: { at: number; sections: string[] }[] = [];
  for (const [re, follows] of PATTERNS)
    for (const m of text.matchAll(re)) {
      if (hits.some((h) => h.at === m.index)) continue;
      const parts = m[1].split(/(\s*[-–—]\s*§?\s*|\s*(?:,\s*and\b|,|&|\band\b)\s*§?\s*)/i);
      const sections = [parts[0]];
      for (let i = 1; i + 1 < parts.length; i += 2) {
        const isRange = /[-–—]/.test(parts[i]);
        if (!isRange && !follows(parts[i + 1])) break;
        if (isRange) sections.splice(-1, 1, ...range(parts[i - 1], parts[i + 1]));
        else sections.push(parts[i + 1]);
      }
      hits.push({ at: m.index, sections });
    }
  for (const m of text.matchAll(APPENDIX)) hits.push({ at: m.index, sections: [m[1]] });
  const all = [...new Set(hits.sort((a, b) => a.at - b.at).flatMap((h) => h.sections))];
  // "Ch. 4: §4.3 and §4.5" is about those two sections, not the whole chapter.
  return all.filter((s) => !all.some((o) => o.startsWith(`${s}.`)));
}

// ---------------------------------------------------------------- books in a text

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+').replace(/['’]/g, "['’]");
const mentions = (text: string, name: string, anyCase: boolean) =>
  new RegExp(String.raw`(?<![\p{L}\p{N}])${escape(name)}(?![\p{L}\p{N}])`, anyCase ? 'iu' : 'u').test(text);

const plainTitle = (s: string) => s.replace(/\([^)]*\)/g, ' ').replace(/^\s*(?:the|an?)\s+/i, '').replace(/\s+/g, ' ').trim();

/** What people call a book. `clear` names are enough by themselves; the rest need a chapter next to them. */
function namesOf(book: Book): { clear: string[]; vague: string[] } {
  const clear = [...(book.aliases ?? []), ...[...book.title.matchAll(/\(([A-Z]+\d+)\)/g)].map((m) => m[1])];
  const vague: string[] = [];
  for (const t of new Set([plainTitle(book.title), plainTitle(book.title.split(':')[0])])) {
    // "Operating Systems" is as likely the subject as the book.
    if (t) (t.split(' ').length >= 3 ? clear : vague).push(t);
  }
  for (const a of (book.author ?? '').replace(/["“”][^"“”]*["“”]/g, ' ').split(/,|&|;|\band\b/)) {
    const last = a.trim().split(/\s+/).pop();
    if (last && last.length > 1 && !/\.$/.test(last)) vague.push(last);
  }
  return { clear, vague };
}

/** The book a task is about, judging by its text. Null when there's none, or more than one. */
export function bookInTask(task: Pick<Task, 'text' | 'url'>, books: Book[]): BookLink | null {
  const { text } = task;
  const sections = sectionsIn(text);
  // A task with a web link may only mention a book; naming a chapter makes it about the book.
  const chapter = sections.length > 0 || /(?<!\p{L})chapters?(?!\p{L})/iu.test(text);
  const clear: Book[] = [];
  const vague: Book[] = [];
  for (const b of books) {
    const names = namesOf(b);
    if (names.clear.some((n) => mentions(text, n, true))) clear.push(b);
    else if (names.vague.some((n) => mentions(text, n, false))) vague.push(b);
  }
  const found = clear.length ? clear : sections.length ? vague : [];
  if (found.length !== 1 || (task.url && !chapter)) return null;
  return { book: found[0].id, ...(sections.length ? { sections } : {}) };
}

export const sameLink = (a: BookLink | null, b: BookLink | null) =>
  a?.book === b?.book && (a?.sections ?? []).join() === (b?.sections ?? []).join();

export const linkOf = (task: Task): BookLink | null => (task.book ? { book: task.book, sections: task.sections } : null);

/** While typing: keeps the link in step with the text, unless it was set or removed by hand. */
export function retype(task: Task, text: string, books: Book[]) {
  const before = bookInTask(task, books);
  const auto = sameLink(linkOf(task), before);
  task.text = text;
  if (!auto) return;
  const now = bookInTask(task, books);
  task.book = now?.book;
  task.sections = now?.sections;
}

// ---------------------------------------------------------------- whole courses

/** Problems with a course's book links, for the validators. */
export function bookIssues(course: Course, books: Book[], where: string): Issue[] {
  const issues: Issue[] = allBooks(books, [course])
    .slice(books.length)
    .map((b) => ({ level: 'warning', where, message: `book "${b.id}" isn't in books.yaml; add it with its title` }));
  for (const node of course.nodes)
    for (const task of allTasks(node)) {
      const link = bookInTask(task, books);
      if (!link || (task.book && (task.book !== link.book || task.sections || !link.sections))) continue;
      const add = `${task.book ? '' : `book: ${link.book}${link.sections ? ' and ' : ''}`}${link.sections ? `sections: [${link.sections.map((s) => `"${s}"`).join(', ')}]` : ''}`;
      issues.push({ level: 'warning', where: `${where} node "${node.id}"`, message: `task "${task.id}" mentions a book; add ${add}` });
    }
  return issues;
}

const titleKey = (b: Book) => plainTitle(b.title.split(':')[0]).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
/** "3rd ed." and "Third edition" are both 3; "ARM edition" stays as it is. */
const editionKey = (b: Book) => {
  const e = (b.edition ?? '').toLowerCase();
  const n = ORDINALS.findIndex((o) => new RegExp(`\\b${o}\\b`).test(e)) + 1;
  return /\d+/.exec(e)?.[0] ?? (n ? String(n) : e.replace(/\b(?:edition|ed)\b\.?/g, '').trim());
};
const sameEdition = (a: Book, b: Book) => !a.edition || !b.edition || editionKey(a) === editionKey(b);

export interface ImportedBooks {
  course: Course;
  /** The library afterwards */
  books: Book[];
  added: Book[];
  /** Tasks that got a link they didn't come with */
  linked: number;
}

/**
 * Fits an imported course and the books it brought into the library: a book that is
 * already there under another id is used instead, and tasks that only mention a book
 * are linked to it.
 */
export function importBooks(course: Course, brought: Book[], library: Book[]): ImportedBooks {
  const books = [...library];
  const added: Book[] = [];
  const rename = new Map<string, string>();
  for (const b of brought) {
    const byTitle = books.find((x) => titleKey(x) === titleKey(b) && sameEdition(x, b));
    const byId = books.find((x) => x.id === b.id);
    const known = byTitle ?? (byId && sameEdition(byId, b) ? byId : undefined);
    if (known) {
      if (known.id !== b.id) rename.set(b.id, known.id);
      // Only fills gaps: what the owner has wins.
      books[books.indexOf(known)] = { ...known, author: known.author ?? b.author, edition: known.edition ?? b.edition, url: known.url ?? b.url, pdf: known.pdf ?? b.pdf, aliases: known.aliases ?? b.aliases, pages: { ...b.pages, ...known.pages } };
      continue;
    }
    // The id belongs to another edition: page numbers differ, so keep the two apart.
    let id = b.id;
    for (let n = 2; books.some((x) => x.id === id); n++) id = `${b.id}-${n}`;
    if (id !== b.id) rename.set(b.id, id);
    const book = { ...b, id };
    books.push(book);
    added.push(book);
  }
  let linked = 0;
  const fix = (t: Task): Task => {
    if (t.book) return { ...t, book: rename.get(t.book) ?? t.book };
    const link = bookInTask(t, books);
    if (!link) return t;
    linked++;
    return { ...t, ...link };
  };
  const nodes = course.nodes.map((n) => ({ ...n, tasks: n.tasks.map((i) => ('anyOf' in i ? { ...i, anyOf: i.anyOf.map(fix) } : fix(i))) }));
  return { course: { ...course, nodes }, books, added, linked };
}
