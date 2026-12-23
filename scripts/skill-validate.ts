// Entry point bundled into the Claude skill as scripts/validate.cjs (see build-skill.ts).
// Same rules as `npm run validate`, so a course that passes here imports cleanly.
// Usage: node validate.cjs <course>.yaml
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { bookIssues } from '../src/bookLinks';
import { parseBooks } from '../src/books';
import { parseCourse } from '../src/model';

const file = process.argv[2];
if (!file) {
  console.error('usage: node validate.cjs <course>.yaml');
  process.exit(2);
}
const name = basename(file);
const text = readFileSync(file, 'utf8');
const { course, issues } = parseCourse(text, name);
if (course && `${course.id}.yaml` !== name) {
  issues.push({ level: 'error', where: name, message: `file name must be "${course.id}.yaml"` });
}
// The books already in the app, plus those this file brings along.
const known = join(__dirname, '..', 'references', 'books.yaml');
const library = existsSync(known) ? parseBooks(readFileSync(known, 'utf8')).books : [];
const brought = parseBooks(text, `${name} books`);
issues.push(...brought.issues);
if (course) {
  const own = brought.books.filter((b) => !library.some((l) => l.id === b.id));
  for (const i of bookIssues(course, [...library, ...own], name))
    issues.push({ ...i, message: i.message.replace("isn't in books.yaml; add it with its title", 'is new; describe it under `books` in this file') });
  for (const b of own) if (!b.url && !b.pdf) issues.push({ level: 'warning', where: `${name} books "${b.id}"`, message: 'has no url or pdf; look it up' });
}
const errors = issues.filter((i) => i.level === 'error');
console.log(errors.length ? `FAIL ${name}` : `ok   ${name}${course ? ` (${course.nodes.length} nodes)` : ''}`);
for (const i of issues) console.log(`  ${i.level === 'error' ? 'error' : 'warn '} ${i.where}: ${i.message}`);
process.exit(errors.length ? 1 : 0);
