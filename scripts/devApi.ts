// Dev-server endpoints that let the app save courses/*.yaml, schedule.yaml and
// books.yaml (/api/save: only those paths, and only content that validates) and read
// and write progress.json (/api/progress). Explain tasks have their own in
// explainApi.ts, and the books' PDFs in booksApi.ts.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { booksApi } from './booksApi.ts';
import { explainApi } from './explainApi.ts';
import { parseBooks } from '../src/books.ts';
import { parseCourse, type Issue } from '../src/model.ts';
import { parseSchedule } from '../src/schedule.ts';
import { PROGRESS_FILE, parseProgressJson, progressProblems, progressToJson, type AllProgress } from '../src/storage.ts';

export function devApi(): Plugin {
  return {
    name: 'skill-circuits-dev-api',
    configureServer(server) {
      explainApi(server);
      booksApi(server);
      const progressPath = join(server.config.root, PROGRESS_FILE);

      server.middlewares.use('/api/progress', (req, res) => {
        const reply = (status: number, body: object) => {
          res.statusCode = status;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method === 'GET') {
          if (!existsSync(progressPath)) return reply(200, { exists: false });
          return reply(200, { exists: true, text: readFileSync(progressPath, 'utf8') });
        }
        if (req.method !== 'POST') return reply(405, { error: 'GET or POST only' });
        let data = '';
        req.on('data', (c) => (data += c));
        req.on('end', () => {
          try {
            const { courses } = JSON.parse(data) as { courses: AllProgress };
            const problems = progressProblems(courses);
            if (problems.length) return reply(400, { error: problems.join('; ') });
            // Merge per course into what's on disk, then write atomically.
            let all: AllProgress = {};
            if (existsSync(progressPath)) {
              try {
                all = parseProgressJson(readFileSync(progressPath, 'utf8'));
              } catch (e) {
                return reply(500, { error: `${PROGRESS_FILE} is damaged, not overwriting it: ${(e as Error).message}` });
              }
            }
            for (const [id, p] of Object.entries(courses)) {
              if (Object.keys(p).length) all[id] = p;
              else delete all[id];
            }
            writeFileSync(progressPath + '.tmp', progressToJson(all));
            renameSync(progressPath + '.tmp', progressPath);
            reply(200, { ok: true });
          } catch (e) {
            reply(500, { error: (e as Error).message });
          }
        });
      });

      // Deleting a course moves its file to deleted-courses/ (not loaded by the app),
      // so a mistake can be undone by moving it back.
      server.middlewares.use('/api/delete', (req, res) => {
        const reply = (status: number, body: object) => {
          res.statusCode = status;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });
        let data = '';
        req.on('data', (c) => (data += c));
        req.on('end', () => {
          try {
            const { path } = JSON.parse(data) as { path: string };
            const m = /^courses\/([^/\\.][^/\\]*\.ya?ml)$/.exec(path ?? '');
            if (!m) return reply(400, { error: `refusing to delete ${path}` });
            const full = join(server.config.root, path);
            if (!existsSync(full)) return reply(404, { error: `${path} doesn't exist` });
            const trash = join(server.config.root, 'deleted-courses');
            mkdirSync(trash, { recursive: true });
            const stamp = new Date().toISOString().replace(/[:.]/g, '-');
            const moved = `deleted-courses/${m[1].replace(/\.ya?ml$/, '')}-${stamp}.yaml`;
            renameSync(full, join(server.config.root, moved));
            reply(200, { ok: true, movedTo: moved });
          } catch (e) {
            reply(500, { error: (e as Error).message });
          }
        });
      });

      server.middlewares.use('/api/save', (req, res) => {
        const reply = (status: number, body: object) => {
          res.statusCode = status;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });
        let data = '';
        req.on('data', (c) => (data += c));
        req.on('end', () => {
          try {
            const { files } = JSON.parse(data) as { files: { path: string; content: string; create?: boolean }[] };
            // Check every file before writing any.
            const issues: Issue[] = [];
            for (const { path, content, create } of files) {
              if (typeof content !== 'string') return reply(400, { error: 'content must be a string' });
              const course = /^courses\/([a-z0-9]+(?:-[a-z0-9]+)*)\.yaml$/.exec(path);
              if (path === 'schedule.yaml') {
                issues.push(...parseSchedule(content).issues);
              } else if (path === 'books.yaml') {
                issues.push(...parseBooks(content).issues);
              } else if (course) {
                const parsed = parseCourse(content, `${course[1]}.yaml`);
                issues.push(...parsed.issues);
                if (parsed.course && parsed.course.id !== course[1])
                  issues.push({ level: 'error', where: path, message: `course id must be "${course[1]}"` });
              } else return reply(400, { error: `refusing to write ${path}` });
              if (create && existsSync(join(server.config.root, path))) return reply(409, { error: `${path} already exists` });
            }
            if (issues.some((i) => i.level === 'error')) return reply(422, { error: 'not saved: the file has errors', issues });
            for (const { path, content } of files) writeFileSync(join(server.config.root, path), content);
            reply(200, { ok: true, issues });
          } catch (e) {
            reply(500, { error: (e as Error).message });
          }
        });
      });
    },
  };
}
