// Builds the Claude skill for the Claude app from this repo's current docs.
// Usage: npm run skill  ->  skill-dist/skill-circuits-course.zip
// Upload the zip in the Claude app: Settings -> Capabilities -> Skills.
// Rebuild and re-upload whenever docs/STYLE_GUIDE.md changes.
import { build } from 'esbuild';
import { zipSync } from 'fflate';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseCourse } from '../src/model';

const root = join(import.meta.dirname, '..');
const name = 'skill-circuits-course';
const outRoot = join(root, 'skill-dist');
const out = join(outRoot, name);

rmSync(outRoot, { recursive: true, force: true });
mkdirSync(join(out, 'references'), { recursive: true });
mkdirSync(join(out, 'scripts'), { recursive: true });

copyFileSync(join(root, 'claude-skill', 'SKILL.md'), join(out, 'SKILL.md'));
copyFileSync(join(root, 'docs', 'STYLE_GUIDE.md'), join(out, 'references', 'STYLE_GUIDE.md'));
copyFileSync(join(root, 'docs', 'COURSE_FORMAT.md'), join(out, 'references', 'COURSE_FORMAT.md'));
copyFileSync(join(root, 'books.yaml'), join(out, 'references', 'books.yaml'));

// Example: the example course if it's still there, else the largest valid course.
const courses = readdirSync(join(root, 'courses'))
  .filter((f) => f.endsWith('.yaml'))
  .map((f) => ({ f, text: readFileSync(join(root, 'courses', f), 'utf8') }))
  .filter(({ text }) => parseCourse(text).course);
const example = courses.find((c) => c.f === 'real-time-systems.yaml') ?? courses.sort((a, b) => b.text.length - a.text.length)[0];
if (example) writeFileSync(join(out, 'references', 'example-course.yaml'), example.text);

await build({
  entryPoints: [join(root, 'scripts', 'skill-validate.ts')],
  outfile: join(out, 'scripts', 'validate.cjs'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node18',
  logLevel: 'warning',
});

const files: Record<string, Uint8Array> = {};
const walk = (dir: string) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else files[relative(outRoot, p).split('\\').join('/')] = readFileSync(p);
  }
};
walk(out);
writeFileSync(join(outRoot, `${name}.zip`), zipSync(files));
console.log(`Built skill-dist/${name}.zip (${Object.keys(files).join(', ')})`);
console.log('Upload it in the Claude app: Settings -> Capabilities -> Skills.');
