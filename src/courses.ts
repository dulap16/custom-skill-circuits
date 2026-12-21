// Loads every courses/*.yaml at build time. In `npm run dev` Vite hot-reloads
// when a course file changes, so a course written by the AI shows up instantly.
import { parseCourse, type Course, type Issue } from './model';

const files = import.meta.glob('../courses/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;

export interface LoadedCourse {
  file: string;
  course: Course | null;
  issues: Issue[];
}

export const loadedCourses: LoadedCourse[] = Object.entries(files)
  .map(([path, text]) => {
    const file = path.split('/').pop()!;
    return { file, ...parseCourse(text, file) };
  })
  .sort((a, b) => (a.course?.title ?? a.file).localeCompare(b.course?.title ?? b.file));
