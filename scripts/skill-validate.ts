// Entry point bundled into the Claude skill as scripts/validate.cjs (see build-skill.ts).
// Same rules as `npm run validate`, so a course that passes here imports cleanly.
// Usage: node validate.cjs <course>.yaml
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { parseCourse } from '../src/model';

const file = process.argv[2];
if (!file) {
  console.error('usage: node validate.cjs <course>.yaml');
  process.exit(2);
}
const name = basename(file);
const { course, issues } = parseCourse(readFileSync(file, 'utf8'), name);
if (course && `${course.id}.yaml` !== name) {
  issues.push({ level: 'error', where: name, message: `file name must be "${course.id}.yaml"` });
}
const errors = issues.filter((i) => i.level === 'error');
console.log(errors.length ? `FAIL ${name}` : `ok   ${name}${course ? ` (${course.nodes.length} nodes)` : ''}`);
for (const i of issues) console.log(`  ${i.level === 'error' ? 'error' : 'warn '} ${i.where}: ${i.message}`);
process.exit(errors.length ? 1 : 0);
