// Checks every course in courses/ against the format and the style guide's hard rules.
// Usage: npm run validate            (all courses)
//        npm run validate -- <file>  (one course)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { bookIssues } from '../src/bookLinks';
import { parseBooks } from '../src/books';
import { parseCourse } from '../src/model';
import { parseSchedule } from '../src/schedule';

const dir = join(import.meta.dirname, '..', 'courses');
const args = process.argv.slice(2);
const files = args.length
  ? args
  : readdirSync(dir).filter((f) => f.endsWith('.yaml')).map((f) => join(dir, f));

let errors = 0;
const booksFile = join(import.meta.dirname, '..', 'books.yaml');
const library = existsSync(booksFile) ? parseBooks(readFileSync(booksFile, 'utf8')) : { books: [], issues: [] };
for (const file of files) {
  const name = basename(file);
  const text = readFileSync(file, 'utf8');
  const { course, issues } = parseCourse(text, name);
  if (course && `${course.id}.yaml` !== name) {
    issues.push({ level: 'error', where: name, message: `file name must be "${course.id}.yaml"` });
  }
  if (course) {
    issues.push(...bookIssues(course, library.books, name));
    if (parseBooks(text).books.length) issues.push({ level: 'warning', where: name, message: 'move its `books` to books.yaml; only "Import course" does that by itself' });
  }
  const errs = issues.filter((i) => i.level === 'error');
  errors += errs.length;
  const mark = errs.length ? 'FAIL' : 'ok  ';
  const summary = course ? `${course.nodes.length} nodes` : '';
  console.log(`${mark} ${name} ${summary}`);
  for (const i of issues) console.log(`     ${i.level === 'error' ? 'error' : 'warn '} ${i.where}: ${i.message}`);
}
if (files.length === 0) console.log('no courses found in courses/');
const schedule = join(import.meta.dirname, '..', 'schedule.yaml');
if (!args.length && existsSync(schedule)) {
  const { issues } = parseSchedule(readFileSync(schedule, 'utf8'));
  errors += issues.length;
  console.log(`${issues.length ? 'FAIL' : 'ok  '} schedule.yaml`);
  for (const i of issues) console.log(`     error ${i.where}: ${i.message}`);
}
if (!args.length && existsSync(booksFile)) {
  errors += library.issues.length;
  console.log(`${library.issues.length ? 'FAIL' : 'ok  '} books.yaml ${library.books.length} books`);
  for (const i of library.issues) console.log(`     error ${i.where}: ${i.message}`);
}
process.exit(errors ? 1 : 0);
