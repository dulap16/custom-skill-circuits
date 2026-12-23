// Opening the books' PDFs with pdf.js. Only imported on demand: it's large.
// The legacy build also runs in browsers that are a few versions behind (Safari).
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.mjs?url';
import { sectionInTitle, type ContentsEntry } from './books';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

// Fonts and image decoders some PDFs need (scans, above all), from the dev server.
const ASSETS = '/node_modules/pdfjs-dist';

/** Loads the parts it needs as it goes, so a large book opens quickly. */
export const openPdf = (bookId: string) =>
  pdfjs.getDocument({
    url: `/books/${bookId}.pdf`,
    disableAutoFetch: true,
    disableStream: true,
    cMapUrl: `${ASSETS}/cmaps/`,
    standardFontDataUrl: `${ASSETS}/standard_fonts/`,
    wasmUrl: `${ASSETS}/wasm/`,
    iccUrl: `${ASSETS}/iccs/`,
  });

type Outline = Awaited<ReturnType<pdfjs.PDFDocumentProxy['getOutline']>>;

/** The PDF's table of contents (its bookmarks), with page numbers. */
export async function readContents(doc: pdfjs.PDFDocumentProxy): Promise<ContentsEntry[]> {
  const pageOf = async (dest: string | unknown[] | null) => {
    try {
      const target = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
      const ref = target?.[0];
      if (typeof ref === 'number') return ref + 1;
      return ref ? (await doc.getPageIndex(ref as Parameters<typeof doc.getPageIndex>[0])) + 1 : null;
    } catch {
      return null; // a broken bookmark
    }
  };
  const read = (items: Outline, parent: string | null): Promise<ContentsEntry[]> =>
    Promise.all(
      (items ?? []).map(async (item) => {
        const title = item.title.replace(/\s+/g, ' ').trim();
        let section = sectionInTitle(title);
        // Inside chapter 4, a bare "1" is not chapter 1.
        if (section && parent && !section.startsWith(`${parent}.`)) section = null;
        const [page, children] = await Promise.all([pageOf(item.dest), read(item.items, section ?? parent)]);
        return { title, section, page, dest: item.dest, children };
      }),
    );
  return read(await doc.getOutline(), null);
}

const cache = new Map<string, Promise<ContentsEntry[]>>();

/** Contents without showing the book. `size` tells a replaced PDF apart. */
export function contentsOf(bookId: string, size: number): Promise<ContentsEntry[]> {
  const key = `${bookId}:${size}`;
  let found = cache.get(key);
  if (!found) {
    const task = openPdf(bookId);
    found = task.promise.then(readContents).finally(() => void task.destroy());
    found.catch(() => cache.delete(key));
    cache.set(key, found);
  }
  return found;
}
