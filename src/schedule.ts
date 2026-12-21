// Study-time availability: minutes per weekday plus per-date exceptions (schedule.yaml).
import { Document, parse as parseYaml } from 'yaml';
import { DATE_RE, type Issue } from './model.ts';

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export interface Availability {
  weekly: Record<Weekday, number>;
  overrides: Record<string, number>;
}

export const DEFAULT_AVAILABILITY: Availability = {
  weekly: { mon: 60, tue: 60, wed: 60, thu: 60, fri: 60, sat: 120, sun: 0 },
  overrides: {},
};

export function parseSchedule(text: string): { availability: Availability; issues: Issue[] } {
  const issues: Issue[] = [];
  const availability: Availability = { weekly: { ...DEFAULT_AVAILABILITY.weekly }, overrides: {} };
  let raw: any;
  try {
    raw = parseYaml(text) ?? {};
  } catch (e) {
    issues.push({ level: 'error', where: 'schedule.yaml', message: (e as Error).message });
    return { availability, issues };
  }
  const ok = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 24 * 60;
  for (const d of WEEKDAYS) {
    const v = raw?.weekly?.[d];
    if (v === undefined) continue;
    if (ok(v)) availability.weekly[d] = v;
    else issues.push({ level: 'error', where: 'schedule.yaml weekly', message: `${d} must be minutes (0-1440)` });
  }
  for (const [k, v] of Object.entries(raw?.overrides ?? {})) {
    const date = String(k);
    if (!DATE_RE.test(date)) issues.push({ level: 'error', where: 'schedule.yaml overrides', message: `"${date}" is not YYYY-MM-DD` });
    else if (!ok(v)) issues.push({ level: 'error', where: 'schedule.yaml overrides', message: `${date} must be minutes (0-1440)` });
    else availability.overrides[date] = v;
  }
  return { availability, issues };
}

export function scheduleToYaml(a: Availability): string {
  const doc = new Document({
    weekly: a.weekly,
    overrides: Object.fromEntries(Object.entries(a.overrides).sort(([x], [y]) => x.localeCompare(y))),
  });
  doc.commentBefore = ' How many minutes you can study, used to spread deadline work over the days.\n Edit here or on the Plan page in the app.';
  return doc.toString({ lineWidth: 0 });
}

// ---------------------------------------------------------------- dates (local time, YYYY-MM-DD)

export const toDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (s: string, n: number) => {
  const d = fromDate(s);
  d.setDate(d.getDate() + n);
  return toDate(d);
};
export const today = () => toDate(new Date());
export const weekdayOf = (s: string): Weekday => WEEKDAYS[(fromDate(s).getDay() + 6) % 7];
export const budgetOn = (a: Availability, date: string) => a.overrides[date] ?? a.weekly[weekdayOf(date)];

export const fmtDay = (s: string) =>
  fromDate(s).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtMinutes = (m: number) => {
  m = Math.round(m);
  if (m < 60) return `${m}m`;
  return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`;
};
