// Dev-server endpoint that lets the app save courses/*.yaml and schedule.yaml.
// Only paths in that whitelist can be written, and only content that validates.
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { parseCourse } from '../src/model';
import { parseSchedule } from '../src/schedule';

export function devApi(): Plugin {
  return {
    name: 'skill-circuits-dev-api',
    configureServer(server) {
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
            const { path, content, create } = JSON.parse(data) as { path: string; content: string; create?: boolean };
            if (typeof content !== 'string') return reply(400, { error: 'content must be a string' });
            const course = /^courses\/([a-z0-9]+(?:-[a-z0-9]+)*)\.yaml$/.exec(path);
            let issues;
            if (path === 'schedule.yaml') {
              issues = parseSchedule(content).issues;
            } else if (course) {
              const parsed = parseCourse(content, `${course[1]}.yaml`);
              issues = parsed.issues;
              if (parsed.course && parsed.course.id !== course[1])
                issues.push({ level: 'error', where: path, message: `course id must be "${course[1]}"` });
            } else return reply(400, { error: `refusing to write ${path}` });
            if (issues.some((i) => i.level === 'error')) return reply(422, { error: 'not saved: the file has errors', issues });
            const full = join(server.config.root, path);
            if (create && existsSync(full)) return reply(409, { error: `${path} already exists` });
            writeFileSync(full, content);
            reply(200, { ok: true, issues });
          } catch (e) {
            reply(500, { error: (e as Error).message });
          }
        });
      });
    },
  };
}
