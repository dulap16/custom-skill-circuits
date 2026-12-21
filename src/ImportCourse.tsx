// "Import course": take a course written elsewhere (e.g. by Claude in the Claude
// app using the skill-circuits-course skill), check it, and save it to courses/.
import { useEffect, useMemo, useRef, useState } from 'react';
import { saveFile } from './api';
import { courseToYaml, parseCourse } from './model';
import { putCourse, useStore } from './store';

/** Accept a bare YAML file or a chat reply with the YAML inside a ``` fence. */
export function extractYaml(text: string): string {
  const fence = /```(?:ya?ml)?[^\n]*\n([\s\S]*?)```/i.exec(text);
  return (fence ? fence[1] : text).trim() + '\n';
}

export function ImportDialog({ initialText, onClose }: { initialText: string; onClose: () => void }) {
  const store = useStore();
  const [text, setText] = useState(initialText);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);

  const parsed = useMemo(() => (text.trim() ? parseCourse(extractYaml(text), 'pasted course') : null), [text]);
  const course = parsed?.course ?? null;
  const errors = parsed?.issues.filter((i) => i.level === 'error') ?? [];
  const warnings = parsed?.issues.filter((i) => i.level === 'warning') ?? [];
  const existing = course ? store.courses.find((c) => c.course?.id === course.id)?.course : undefined;

  const readFile = async (f: File) => setText(await f.text());

  const doImport = async () => {
    if (!course) return;
    setSaving(true);
    setError(null);
    try {
      await saveFile(`courses/${course.id}.yaml`, courseToYaml(course));
      putCourse(course);
      onClose();
      location.hash = `#/c/${course.id}`;
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="modal"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) void readFile(f);
        }}
      >
        <div className="modal-head">
          <h2>Import course</h2>
          <button className="icon" onClick={onClose} title="Close">
            ✕
          </button>
        </div>
        <p className="muted small">
          Drop the <code>.yaml</code> file Claude gave you, choose it, or paste the text (a whole chat reply is fine; the
          YAML block is picked out).
        </p>
        <textarea
          className="import-text"
          autoFocus
          spellCheck={false}
          placeholder={'id: my-course\ntitle: My course\nnodes:\n  - id: start\n    ...'}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="import-row">
          <button onClick={() => fileInput.current?.click()}>Choose file…</button>
          <input
            ref={fileInput}
            type="file"
            accept=".yaml,.yml,text/yaml,text/plain"
            hidden
            onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])}
          />
          {parsed && (
            <div className={`import-status ${course ? 'ok' : 'bad'}`}>
              {course ? (
                <>
                  ✓ <strong>{course.title}</strong> · {course.nodes.length} nodes
                  {course.deadlines.length > 0 && ` · ${course.deadlines.length} deadline${course.deadlines.length > 1 ? 's' : ''}`}
                  {warnings.length > 0 && <span className="muted"> · {warnings.length} warning{warnings.length > 1 ? 's' : ''}</span>}
                </>
              ) : (
                `${errors.length} problem${errors.length === 1 ? '' : 's'} to fix first`
              )}
            </div>
          )}
        </div>
        {errors.length > 0 && (
          <ul className="import-issues">
            {errors.slice(0, 8).map((i, k) => (
              <li key={k}>
                {i.where.replace(/^pasted course ?/, '')} {i.message}
              </li>
            ))}
            {errors.length > 8 && <li>…and {errors.length - 8} more</li>}
          </ul>
        )}
        {existing && (
          <p className="import-replace">
            This replaces your existing course “{existing.title}”. Checked tasks whose ids didn't change stay checked.
          </p>
        )}
        {error && <pre className="error-box">{error}</pre>}
        <div className="form-actions">
          <button className="primary" disabled={!course || saving} onClick={doImport}>
            {saving ? 'Importing…' : existing ? 'Replace course' : 'Import'}
          </button>
          <button className="ghost" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
