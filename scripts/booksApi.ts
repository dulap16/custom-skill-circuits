// Dev-server endpoints for the books' PDFs, kept in books/<id>.pdf (not in git):
//   GET  /api/books                which books have a PDF
//   PUT  /api/books/<id>           stores the uploaded PDF
//   POST /api/books/<id>/download  fetches it from the book's `pdf` link in books.yaml
// The app reads the files themselves at /books/<id>.pdf, which Vite serves.
import { createWriteStream, existsSync, mkdirSync, openSync, readFileSync, readSync, closeSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ViteDevServer } from 'vite';
import { HttpError, handle } from './explainApi.ts';
import { parseBooks } from '../src/books.ts';

const DOWNLOAD_TIMEOUT = 180_000;

/** A PDF starts with %PDF-, possibly after a few stray bytes. */
function isPdf(path: string) {
  const fd = openSync(path, 'r');
  try {
    const head = Buffer.alloc(1024);
    return head.subarray(0, readSync(fd, head, 0, 1024, 0)).includes('%PDF-');
  } finally {
    closeSync(fd);
  }
}

export function booksApi(server: ViteDevServer) {
  const dir = join(server.config.root, 'books');

  /** Writes to a temporary file first, so a failed upload never replaces a good PDF. */
  const store = async (id: string, body: Readable, notPdf: string) => {
    mkdirSync(dir, { recursive: true });
    const tmp = join(dir, `${id}.${Date.now()}.tmp`);
    try {
      await pipeline(body, createWriteStream(tmp));
      if (!isPdf(tmp)) throw new HttpError(422, notPdf);
      renameSync(tmp, join(dir, `${id}.pdf`));
    } finally {
      rmSync(tmp, { force: true });
    }
    return { ok: true };
  };

  server.middlewares.use(
    '/api/books',
    handle(async (req) => {
      const path = (req.url ?? '/').split('?')[0].replace(/\/$/, '');
      if (path === '') {
        if (req.method !== 'GET') throw new HttpError(405, 'GET only');
        const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^[a-z0-9-]+\.pdf$/.test(f)) : [];
        return { pdfs: Object.fromEntries(files.map((f) => [f.slice(0, -4), statSync(join(dir, f)).size])) };
      }
      const m = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)(\/download)?$/.exec(path);
      if (!m) throw new HttpError(404, 'no such book');
      const [, id, download] = m;

      if (!download) {
        // PUT makes browsers ask first (CORS), so other sites can't send files here.
        if (req.method !== 'PUT') throw new HttpError(405, 'PUT only');
        return store(id, req, "That file isn't a PDF.");
      }

      if (req.method !== 'POST') throw new HttpError(405, 'POST only');
      if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'send JSON');
      const list = join(server.config.root, 'books.yaml');
      const book = existsSync(list) ? parseBooks(readFileSync(list, 'utf8')).books.find((b) => b.id === id) : undefined;
      if (!book?.pdf) throw new HttpError(404, 'This book has no download link in books.yaml.');
      const host = new URL(book.pdf).hostname;
      const byHand = 'Open the link in your browser, save the PDF, then add it here.';
      let res: Response;
      try {
        res = await fetch(book.pdf, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT), headers: { accept: 'application/pdf' } });
      } catch {
        throw new HttpError(502, `Couldn't download it from ${host}. ${byHand}`);
      }
      if (!res.ok || !res.body) throw new HttpError(502, `${host} answered ${res.status}. ${byHand}`);
      try {
        return await store(id, Readable.fromWeb(res.body as import('node:stream/web').ReadableStream), `${host} sent something that isn't a PDF. ${byHand}`);
      } catch (e) {
        if (e instanceof HttpError) throw e;
        throw new HttpError(502, `The download from ${host} stopped halfway. ${byHand}`);
      }
    }),
  );
}
