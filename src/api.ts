// Saving goes through the dev server (npm run dev), which writes the YAML files in
// this repo. A static build (npm run build) is read-only.
import { toExplanation, type Explanation, type Round } from './explain';
import type { Issue } from './model';
import { parseProgressJson, type AllProgress } from './storage';

export const canEdit = import.meta.env.DEV;

export const saveFile = (path: string, content: string, opts: { create?: boolean } = {}) =>
  saveFiles([{ path, content, create: Boolean(opts.create) }]);

/** Saves all of them, or none if any has errors. */
export async function saveFiles(files: { path: string; content: string; create?: boolean }[]) {
  const res = await fetch('/api/save', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ files }),
  });
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; issues?: Issue[] };
  if (!res.ok || !body.ok) {
    const errs = (body.issues ?? []).filter((i) => i.level === 'error').map((i) => `${i.where}: ${i.message}`);
    throw new Error([body.error ?? `Save failed (${res.status})`, ...errs].join('\n'));
  }
  return body.issues ?? [];
}

// progress.json goes through its own endpoint: the server merges per course, so a
// tab that only knows one course can't overwrite the others.

export async function fetchProgressFile(): Promise<AllProgress | null> {
  const res = await fetch('/api/progress');
  if (!res.ok) throw new Error(`Loading progress failed (${res.status})`);
  const body = (await res.json()) as { exists: boolean; text?: string };
  return body.exists ? parseProgressJson(body.text!) : null;
}

/** Replaces the given courses' progress in progress.json (empty = remove). */
export async function saveProgressFile(courses: AllProgress) {
  const res = await fetch('/api/progress', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ courses }),
  });
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !body.ok) throw new Error(body.error ?? `Saving progress failed (${res.status})`);
}

/** Moves courses/<file> to deleted-courses/ and returns where it went. */
export async function deleteCourseFile(file: string): Promise<string> {
  const res = await fetch('/api/delete', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: `courses/${file}` }),
  });
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; movedTo?: string };
  if (!res.ok || !body.ok) throw new Error(body.error ?? `Delete failed (${res.status})`);
  return body.movedTo!;
}

// Explain tasks: see scripts/explainApi.ts.

export interface ExplainRef {
  course: string;
  node: string;
  task: string;
}

async function json<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body;
}

const post = (url: string, body: object) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export async function fetchExplanation(ref: ExplainRef): Promise<Explanation | null> {
  const { explanation } = await json<{ explanation: unknown }>(await fetch(`/api/explanation?${new URLSearchParams({ ...ref })}`));
  return explanation ? toExplanation(explanation) : null;
}

export async function saveExplanation(ref: ExplainRef, explanation: Explanation) {
  await json(await post('/api/explanation', { ...ref, explanation }));
}

/** The sceptic's next question (takes several seconds). */
export async function askSceptic(ref: ExplainRef, explanation: Explanation): Promise<Pick<Round, 'challenge' | 'holds'>> {
  return json(await post('/api/challenge', { ...ref, explanation }));
}

// Book PDFs: see scripts/booksApi.ts.

/** Sizes in bytes of the PDFs in books/, by book id. */
export async function fetchPdfs(): Promise<Record<string, number>> {
  return (await json<{ pdfs: Record<string, number> }>(await fetch('/api/books'))).pdfs;
}

export async function uploadPdf(bookId: string, file: File) {
  await json(await fetch(`/api/books/${bookId}`, { method: 'PUT', headers: { 'content-type': 'application/pdf' }, body: file }));
}

/** Fetches the book's free PDF (its `pdf` link) into books/. */
export async function downloadPdf(bookId: string) {
  await json(await post(`/api/books/${bookId}/download`, {}));
}
