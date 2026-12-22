// App-wide state: courses (from courses/*.yaml), availability (schedule.yaml) and
// progress for every course (progress.json, see storage.ts). One small external
// store so the course page, the plan page and the home page always agree.
import { useSyncExternalStore } from 'react';
import { loadedCourses, type LoadedCourse } from './courses';
import { taskKey, type Course } from './model';
import { DEFAULT_AVAILABILITY, parseSchedule, type Availability } from './schedule';
import { canEdit, deleteCourseFile, fetchProgressFile, saveProgressFile } from './api';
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

interface State {
  courses: LoadedCourse[];
  availability: Availability;
  progress: AllProgress;
  /** Set while progress can't be written to progress.json (kept in the browser meanwhile). */
  progressError: string | null;
}

let state: State = {
  courses: loadedCourses,
  availability: scheduleText ? parseSchedule(scheduleText).availability : DEFAULT_AVAILABILITY,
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
