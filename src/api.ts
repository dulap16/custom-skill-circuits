// Saving goes through the dev server (npm run dev), which writes the YAML files in
// this repo. A static build (npm run build) is read-only.
import type { Issue } from './model';

export const canEdit = import.meta.env.DEV;

export async function saveFile(path: string, content: string, opts: { create?: boolean } = {}) {
  const res = await fetch('/api/save', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path, content, create: Boolean(opts.create) }),
  });
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; issues?: Issue[] };
  if (!res.ok || !body.ok) {
    const errs = (body.issues ?? []).filter((i) => i.level === 'error').map((i) => `${i.where}: ${i.message}`);
    throw new Error([body.error ?? `Save failed (${res.status})`, ...errs].join('\n'));
  }
  return body.issues ?? [];
}
