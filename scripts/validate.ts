// Checks every course in courses/ against the format and the style guide's hard rules.
// Usage: npm run validate            (all courses)
//        npm run validate -- <file>  (one course)
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseCourse } from '../src/model';

const dir = join(import.meta.dirname, '..', 'courses');
const args = process.argv.slice(2);
const files = args.length
  ? args
  : readdirSync(dir).filter((f) => f.endsWith('.yaml')).map((f) => join(dir, f));

let errors = 0;
for (const file of files) {
  const name = basename(file);
  const { course, issues } = parseCourse(readFileSync(file, 'utf8'), name);
  if (course && `${course.id}.yaml` !== name) {
    issues.push({ level: 'error', where: name, message: `file name must be "${course.id}.yaml"` });
  }
  const errs = issues.filter((i) => i.level === 'error');
  errors += errs.length;
  const mark = errs.length ? 'FAIL' : 'ok  ';
  const summary = course ? `${course.nodes.length} nodes` : '';
  console.log(`${mark} ${name} ${summary}`);
  for (const i of issues) console.log(`     ${i.level === 'error' ? 'error' : 'warn '} ${i.where}: ${i.message}`);
}
if (files.length === 0) console.log('no courses found in courses/');
process.exit(errors ? 1 : 0);
