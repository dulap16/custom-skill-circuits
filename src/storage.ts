// Progress lives in the browser (localStorage), one entry per course.
// Course content lives in courses/*.yaml, so editing a course never wipes progress
// as long as node and task ids stay the same.
import type { Progress } from './model';

const PREFIX = 'skill-circuits:progress:';

export function loadProgress(courseId: string): Progress {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + courseId) ?? '{}');
  } catch {
    return {};
  }
}

export function saveProgress(courseId: string, p: Progress) {
  localStorage.setItem(PREFIX + courseId, JSON.stringify(p));
}

/** Everything as one JSON object, for backup or moving to another browser. */
export function exportAll(): string {
  const out: Record<string, Progress> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith(PREFIX)) out[k.slice(PREFIX.length)] = JSON.parse(localStorage.getItem(k)!);
  }
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), progress: out }, null, 2);
}

export function importAll(json: string) {
  const data = JSON.parse(json);
  for (const [courseId, p] of Object.entries(data.progress ?? {})) saveProgress(courseId, p as Progress);
}
