// App-wide state: courses (from courses/*.yaml), availability (schedule.yaml) and
// progress for every course (localStorage). One small external store so the course
// page, the plan page and the home page always agree.
import { useSyncExternalStore } from 'react';
import { loadedCourses, type LoadedCourse } from './courses';
import { taskKey, type Course, type Progress } from './model';
import { DEFAULT_AVAILABILITY, parseSchedule, type Availability } from './schedule';
import { loadProgress, saveProgress } from './storage';

const scheduleFiles = import.meta.glob('../schedule.yaml', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;
const scheduleText = Object.values(scheduleFiles)[0];

interface State {
  courses: LoadedCourse[];
  availability: Availability;
  progress: Record<string, Progress>;
}

let state: State = {
  courses: loadedCourses,
  availability: scheduleText ? parseSchedule(scheduleText).availability : DEFAULT_AVAILABILITY,
  progress: Object.fromEntries(loadedCourses.filter((c) => c.course).map((c) => [c.course!.id, loadProgress(c.course!.id)])),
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

export function toggleTask(courseId: string, nodeId: string, taskId: string) {
  const key = taskKey(nodeId, taskId);
  const next = { ...(state.progress[courseId] ?? {}) };
  if (next[key]) delete next[key];
  else next[key] = new Date().toISOString();
  saveProgress(courseId, next);
  set({ progress: { ...state.progress, [courseId]: next } });
}

export function resetCourse(courseId: string) {
  saveProgress(courseId, {});
  set({ progress: { ...state.progress, [courseId]: {} } });
}

/** After a successful save: show the new version without waiting for a reload. */
export function putCourse(course: Course) {
  const file = `${course.id}.yaml`;
  const entry: LoadedCourse = { file, course, issues: [] };
  const exists = state.courses.some((c) => c.file === file);
  set({
    courses: exists ? state.courses.map((c) => (c.file === file ? entry : c)) : [...state.courses, entry],
    progress: { [course.id]: loadProgress(course.id), ...state.progress },
  });
}

export function putAvailability(availability: Availability) {
  set({ availability });
}
