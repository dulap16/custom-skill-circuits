// App-wide state: courses (from courses/*.yaml), availability (schedule.yaml), books
// (books.yaml, and which of them have a PDF in books/) and progress for every course (progress.json, see storage.ts). One small external
// store so the course page, the plan page and the home page always agree.
import { useSyncExternalStore } from 'react';
import { booksToYaml, parseBooks, type Book } from './books';
import { loadedCourses, type LoadedCourse } from './courses';
import { taskKey, type Course } from './model';
import { DEFAULT_AVAILABILITY, parseSchedule, type Availability } from './schedule';
import { canEdit, deleteCourseFile, fetchPdfs, fetchProgressFile, saveFile, saveProgressFile } from './api';
import {
  LOCAL_PREFIX,
  PROGRESS_FILE,
  loadLocal,
  localMerged,
  markLocalMerged,
  saveLocal,
  type AllProgress,
} from './storage';

const scheduleFiles = import.meta.glob('../schedule.yaml', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;
const scheduleText = Object.values(scheduleFiles)[0];
const bookFiles = import.meta.glob('../books.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const booksText = Object.values(bookFiles)[0];

const HIDDEN_KEY = 'skill-circuits:hidden-missing-books';
const loadHidden = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

interface State {
  courses: LoadedCourse[];
  availability: Availability;
  books: Book[];
  /** PDFs present in books/: book id -> size in bytes. */
  pdfs: Record<string, number>;
  /** Books the owner doesn't want the home page to ask a PDF for (in this browser). */
  hiddenBooks: string[];
  progress: AllProgress;
  /** Set while progress can't be written to progress.json (kept in the browser meanwhile). */
  progressError: string | null;
}

let state: State = {
  courses: loadedCourses,
  availability: scheduleText ? parseSchedule(scheduleText).availability : DEFAULT_AVAILABILITY,
  books: booksText ? parseBooks(booksText).books : [],
  pdfs: {},
  hiddenBooks: loadHidden(),
  // The browser's copy until loadProgress() has read progress.json.
  progress: loadLocal(),
  progressError: null,
};
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};

export const useStore = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => state,
  );

export const validCourses = (s: State): Course[] => s.courses.flatMap((c) => (c.course ? [c.course] : []));

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Runs before the first render: progress.json is the source of truth from here on. */
export async function loadProgress() {
  if (!canEdit) return;
  try {
    const file = await fetchProgressFile();
    let all = file ?? {};
    // First run with the file, or the file is gone (say, after switching git branches):
    // fold in what this browser has checked rather than clearing it.
    if (!file || !localMerged()) {
      const added: AllProgress = {};
      for (const [id, p] of Object.entries(loadLocal())) {
        const merged = { ...p, ...all[id] };
        if (Object.keys(merged).length > Object.keys(all[id] ?? {}).length) added[id] = merged;
        all = { ...all, [id]: merged };
      }
      if (Object.keys(added).length) await saveProgressFile(added);
      markLocalMerged();
    }
    for (const id of new Set([...Object.keys(loadLocal()), ...Object.keys(all)])) saveLocal(id, all[id] ?? {});
    set({ progress: all });
  } catch (e) {
    set({ progressError: `Couldn't read ${PROGRESS_FILE} (${errorText(e)}). Showing this browser's copy.` });
  }
}

// Saving: every change goes to the browser at once and to progress.json in the
// background, one request at a time, retrying until it works.
const dirty = new Set<string>();
const sending = new Set<string>();
let retryTimer: ReturnType<typeof setTimeout> | undefined;
const pick = (ids: Iterable<string>) => Object.fromEntries([...ids].map((id) => [id, state.progress[id] ?? {}]));

async function flush() {
  if (sending.size || !dirty.size) return;
  for (const id of dirty) sending.add(id);
  dirty.clear();
  try {
    await saveProgressFile(pick(sending));
    sending.clear();
    if (state.progressError) set({ progressError: null });
    flush();
  } catch (e) {
    for (const id of sending) dirty.add(id);
    sending.clear();
    const offline = e instanceof TypeError; // fetch couldn't reach the dev server
    set({
      progressError: offline
        ? "Can't reach the app's server (is it still running?). Your checks are kept in this browser and saved to progress.json once it's back."
        : `Couldn't save progress to ${PROGRESS_FILE}: ${errorText(e)}. Retrying.`,
    });
    clearTimeout(retryTimer);
    retryTimer = setTimeout(flush, 5000);
  }
}

function setProgress(changes: AllProgress) {
  set({ progress: { ...state.progress, ...changes } });
  for (const [id, p] of Object.entries(changes)) {
    saveLocal(id, p);
    if (canEdit) dirty.add(id);
  }
  flush();
}

if (typeof window !== 'undefined') {
  // Another tab changed something: show it here too.
  addEventListener('storage', (e) => {
    if (!e.key?.startsWith(LOCAL_PREFIX)) return;
    const id = e.key.slice(LOCAL_PREFIX.length);
    try {
      set({ progress: { ...state.progress, [id]: e.newValue ? JSON.parse(e.newValue) : {} } });
    } catch {
      /* ignore */
    }
  });
  // Closing the tab mid-save: hand the rest to the browser to send.
  addEventListener('pagehide', () => {
    const ids = new Set([...dirty, ...sending]);
    if (!ids.size) return;
    const body = new Blob([JSON.stringify({ courses: pick(ids) })], { type: 'application/json' });
    navigator.sendBeacon('/api/progress', body);
  });
}

export function toggleTask(courseId: string, nodeId: string, taskId: string) {
  const key = taskKey(nodeId, taskId);
  const next = { ...(state.progress[courseId] ?? {}) };
  if (next[key]) delete next[key];
  else next[key] = new Date().toISOString();
  setProgress({ [courseId]: next });
}

export function resetCourse(courseId: string) {
  setProgress({ [courseId]: {} });
}

/** From an exported backup: replaces the progress of every course in it. */
export function importProgress(all: AllProgress) {
  setProgress(all);
}

/** After a successful save: show the new version without waiting for a reload. */
export function putCourse(course: Course) {
  const file = `${course.id}.yaml`;
  const entry: LoadedCourse = { file, course, issues: [] };
  const exists = state.courses.some((c) => c.file === file);
  set({
    courses: exists ? state.courses.map((c) => (c.file === file ? entry : c)) : [...state.courses, entry],
    progress: { [course.id]: {}, ...state.progress },
  });
}

/** After a course file was deleted. Its progress stays in progress.json, so
 *  importing the same course again brings the checked tasks back. */
export function removeCourse(file: string) {
  set({ courses: state.courses.filter((c) => c.file !== file) });
}

export async function deleteCourse(file: string, title: string): Promise<boolean> {
  if (!confirm(`Delete the course "${title}"?\n\nIts file moves to the deleted-courses folder, so you can bring it back if you change your mind.`))
    return false;
  try {
    await deleteCourseFile(file);
  } catch (e) {
    alert(`Couldn't delete it: ${(e as Error).message}`);
    return false;
  }
  removeCourse(file);
  return true;
}

export function putAvailability(availability: Availability) {
  set({ availability });
}

/** Also runs before the first render: decides whether book tasks open a PDF. */
export async function loadPdfs() {
  if (!canEdit) return;
  try {
    set({ pdfs: await fetchPdfs() });
  } catch {
    /* no PDFs to open; tasks fall back to their web links */
  }
}

export function hideMissingBook(id: string) {
  const hiddenBooks = [...new Set([...loadHidden(), id])];
  localStorage.setItem(HIDDEN_KEY, JSON.stringify(hiddenBooks));
  set({ hiddenBooks });
}

/** After books.yaml was saved together with something else. */
export function putBooks(books: Book[]) {
  set({ books });
}

/** Saves one book to books.yaml, adding it if it's new. */
export async function saveBook(book: Book) {
  const exists = state.books.some((b) => b.id === book.id);
  const books = exists ? state.books.map((b) => (b.id === book.id ? book : b)) : [...state.books, book];
  await saveFile('books.yaml', booksToYaml(books));
  set({ books });
}
