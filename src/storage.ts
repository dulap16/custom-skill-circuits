// Progress (which tasks are checked, and when) is keyed "nodeId/taskId" per course,
// so editing a course never wipes it as long as node and task ids stay the same.
//
// With `npm run dev` it is saved in progress.json at the repo root: the same in
// every browser and backed up with git. The browser's localStorage keeps a copy,
// which keeps tabs in sync and is all a static build (`npm run build`) has.
import { ID_RE, type Progress } from './model.ts';

export type AllProgress = Record<string, Progress>;

export const PROGRESS_FILE = 'progress.json';
export const LOCAL_PREFIX = 'skill-circuits:progress:';
/** Set once this browser's older progress has been merged into progress.json. */
const MERGED_KEY = 'skill-circuits:merged-into-file';

export function loadLocal(): AllProgress {
  const out: AllProgress = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (!k.startsWith(LOCAL_PREFIX)) continue;
    try {
      out[k.slice(LOCAL_PREFIX.length)] = JSON.parse(localStorage.getItem(k)!);
    } catch {
      /* ignore a damaged entry */
    }
  }
  return out;
}

export function saveLocal(courseId: string, p: Progress) {
  if (Object.keys(p).length) localStorage.setItem(LOCAL_PREFIX + courseId, JSON.stringify(p));
  else localStorage.removeItem(LOCAL_PREFIX + courseId);
}

export const localMerged = () => localStorage.getItem(MERGED_KEY) !== null;
export const markLocalMerged = () => localStorage.setItem(MERGED_KEY, new Date().toISOString());

/** Checks the shape of a progress map; returns the problems found. */
export function progressProblems(all: unknown): string[] {
  if (!all || typeof all !== 'object' || Array.isArray(all)) return ['progress must be an object'];
  const out: string[] = [];
  for (const [course, p] of Object.entries(all)) {
    if (!ID_RE.test(course)) out.push(`"${course}" is not a course id`);
    else if (!p || typeof p !== 'object' || Array.isArray(p)) out.push(`${course}: must be an object`);
    else
      for (const [key, at] of Object.entries(p))
        if (!/^[^/]+\/[^/]+$/.test(key) || typeof at !== 'string') out.push(`${course}: bad entry "${key}"`);
  }
  return out;
}

/** The file's text: sorted, one task per line, so git diffs stay readable. */
export function progressToJson(all: AllProgress): string {
  const sorted = (o: Record<string, unknown>) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  const progress = Object.fromEntries(
    Object.keys(all)
      .sort()
      .filter((c) => Object.keys(all[c]).length)
      .map((c) => [c, sorted(all[c])]),
  );
  return JSON.stringify({ version: 1, progress }, null, 2) + '\n';
}

/** Reads progress.json or an exported backup (both use { progress: {...} }). */
export function parseProgressJson(text: string): AllProgress {
  const data = JSON.parse(text);
  const problems = progressProblems(data?.progress);
  if (problems.length) throw new Error(problems.slice(0, 5).join('\n'));
  return data.progress;
}

/** Everything as one JSON object, for backup or moving to another browser. */
export function exportAll(all: AllProgress): string {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), progress: all }, null, 2);
}
