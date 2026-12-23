// Dev-server endpoints for explain tasks:
//   /api/explanation  reads and writes explanations/<course>/<node>--<task>.yaml
//   /api/challenge    asks the sceptic for its next question, by running the owner's
//                     own Claude Code CLI (`claude -p`) with no tools and no settings.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import type { ViteDevServer } from 'vite';
import {
  SCEPTIC,
  explanationFromYaml,
  explanationPath,
  explanationToYaml,
  parseSceptic,
  scepticInput,
  toExplanation,
} from '../src/explain.ts';
import { allTasks, parseCourse } from '../src/model.ts';

const MAX_BODY = 1_000_000;
const TIMEOUT = 180_000;

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function readJson(req: IncomingMessage): Promise<any> {
  // Requiring JSON makes browsers ask first (CORS), so other sites can't post here.
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'send JSON');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, 'too long');
    chunks.push(c as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

/** Answers with whatever the handler returns, or its error. */
export const handle =
  (fn: (req: IncomingMessage) => Promise<object>) => async (req: IncomingMessage, res: ServerResponse) => {
    let status = 200;
    let body: object;
    try {
      body = await fn(req);
    } catch (e) {
      status = e instanceof HttpError ? e.status : 500;
      body = { error: (e as Error).message };
    }
    res.statusCode = status;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(body));
  };

/** An app started from Finder may not have the shell's PATH; add the usual install places. */
const PATH = [
  process.env.PATH,
  join(homedir(), '.local/bin'),
  join(homedir(), '.claude/local'),
  '/opt/homebrew/bin',
  '/usr/local/bin',
].join(delimiter);

function askClaude(system: string, input: string): Promise<string> {
  const args = ['-p', '--output-format', 'json', '--tools', '', '--safe-mode', '--strict-mcp-config'];
  args.push('--no-session-persistence', '--system-prompt', system);
  return new Promise((resolve, reject) => {
    const child = spawn('claude', args, { cwd: tmpdir(), env: { ...process.env, PATH }, timeout: TIMEOUT });
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8').on('data', (d) => (out += d));
    child.stderr.setEncoding('utf8').on('data', (d) => (err += d));
    child.on('error', (e: NodeJS.ErrnoException) =>
      reject(e.code === 'ENOENT' ? new HttpError(501, "Claude Code isn't installed on this computer (no `claude` command).") : e),
    );
    child.on('close', (code, signal) => {
      if (signal) return reject(new HttpError(504, 'Claude took too long to answer. Try again.'));
      let result: { result?: string; is_error?: boolean } = {};
      try {
        result = JSON.parse(out);
      } catch {
        /* not JSON: reported below */
      }
      if (code === 0 && !result.is_error && typeof result.result === 'string') return resolve(result.result);
      const why = result.result || err.trim() || out.trim() || `exit code ${code}`;
      reject(new HttpError(502, `Claude Code couldn't answer: ${why.slice(0, 400)}`));
    });
    child.stdin.on('error', () => {}); // it exited early; "close" reports why
    child.stdin.end(input);
  });
}

export function explainApi(server: ViteDevServer) {
  const root = server.config.root;

  /** The course, node and explain task a request is about. */
  const find = (courseId: string, nodeId: string, taskId: string) => {
    let path: string;
    try {
      path = join(root, explanationPath(courseId, nodeId, taskId));
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    const file = join(root, 'courses', `${courseId}.yaml`);
    const course = existsSync(file) ? parseCourse(readFileSync(file, 'utf8')).course : null;
    const node = course?.nodes.find((n) => n.id === nodeId);
    const task = node && allTasks(node).find((t) => t.id === taskId && t.kind === 'explain');
    if (!course || !node || !task) throw new HttpError(404, `no explain task ${courseId}/${nodeId}/${taskId}`);
    return { path, course, node, task };
  };

  server.middlewares.use(
    '/api/explanation',
    handle(async (req) => {
      if (req.method === 'GET') {
        const q = new URL(req.url ?? '', 'http://localhost').searchParams;
        const { path } = find(q.get('course') ?? '', q.get('node') ?? '', q.get('task') ?? '');
        return { explanation: existsSync(path) ? explanationFromYaml(readFileSync(path, 'utf8')) : null };
      }
      if (req.method !== 'POST') throw new HttpError(405, 'GET or POST only');
      const body = await readJson(req);
      const { path, task } = find(body.course, body.node, body.task);
      const text = explanationToYaml(task.text, toExplanation(body.explanation));
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path + '.tmp', text);
      renameSync(path + '.tmp', path);
      return { ok: true };
    }),
  );

  server.middlewares.use(
    '/api/challenge',
    handle(async (req) => {
      if (req.method !== 'POST') throw new HttpError(405, 'POST only');
      const body = await readJson(req);
      const { course, node, task } = find(body.course, body.node, body.task);
      const explanation = toExplanation(body.explanation);
      if (!explanation.text.trim()) throw new HttpError(400, 'write an explanation first');
      return parseSceptic(await askClaude(SCEPTIC, scepticInput(course, node, task, explanation)));
    }),
  );
}
