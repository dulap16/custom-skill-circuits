import { useEffect, useState } from 'react';
import { canEdit, saveFile } from './api';
import { courseToYaml, makeId, nodeComplete, type Course, type Deadline, type Progress } from './model';
import { deadlineScope, type DeadlineStatus } from './planner';
import { addDays, fmtDay, fmtMinutes, fromDate, today } from './schedule';
import { putCourse } from './store';

/** One line on how a deadline is going. `late` is a forecast, so it must not read as overdue. */
export function statusText(s: DeadlineStatus): string {
  switch (s.state) {
    case 'done':
      return 'done';
    case 'on-track':
      return s.finish ? `on track to finish ${fmtDay(s.finish)}` : 'on track';
    case 'late': {
      const days = Math.round((fromDate(s.finish!).getTime() - fromDate(s.deadline.date).getTime()) / 86400000);
      const overdue = s.deadline.date < today() ? 'overdue · ' : '';
      return `${overdue}at your current hours you'd finish ${fmtDay(s.finish!)}, ${days} day${days === 1 ? '' : 's'} too late`;
    }
    case 'unplanned':
      return 'no study time planned (check the Plan page)';
  }
}

/** What it would take to make a deadline that the plan misses. */
function catchUpText(s: DeadlineStatus): string | null {
  if (s.state !== 'late' || s.deadline.date < today()) return null;
  if (!s.availablePerDay) return 'There are no study days left before it.';
  return `To make it: ~${fmtMinutes(s.neededPerDay)} per study day. You've set ~${fmtMinutes(s.availablePerDay)}.`;
}

async function saveDeadlines(course: Course, deadlines: Deadline[]) {
  const next = { ...course, deadlines };
  await saveFile(`courses/${course.id}.yaml`, courseToYaml(next));
  putCourse(next);
}

export function DeadlinePanel({
  course,
  progress,
  statuses,
  focus,
  setFocus,
  setPreview,
}: {
  course: Course;
  progress: Progress;
  statuses: DeadlineStatus[];
  focus: string | null;
  setFocus: (id: string | null) => void;
  setPreview: (scope: Set<string> | null) => void;
}) {
  const [editing, setEditing] = useState<Deadline | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (editing) {
    return (
      <DeadlineForm
        course={course}
        progress={progress}
        initial={editing}
        setPreview={setPreview}
        onCancel={() => {
          setEditing(null);
          setPreview(null);
        }}
        onSave={async (d) => {
          const exists = course.deadlines.some((x) => x.id === d.id);
          await saveDeadlines(course, exists ? course.deadlines.map((x) => (x.id === d.id ? d : x)) : [...course.deadlines, d]);
          setEditing(null);
          setPreview(null);
          setFocus(d.id);
        }}
      />
    );
  }

  const sorted = [...course.deadlines].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <aside className="panel">
      <a className="close" href={`#/c/${course.id}`} title="Close">
        ×
      </a>
      <h2>Deadlines</h2>
      <p className="muted small">
        Pick nodes and a date. The plan spreads the work over your study days. Won't fit? Set more hours on
        the <a href="#/plan">Plan</a> page, or move the date.
      </p>
      {sorted.length === 0 && <p className="muted">No deadlines yet.</p>}
      <div className="deadline-list">
        {sorted.map((d, i) => {
          const s = statuses.find((x) => x.deadline.id === d.id);
          return (
            <div key={d.id} className={`deadline-card stagger ${focus === d.id ? 'focused' : ''}`} style={{ '--i': i + 1 } as React.CSSProperties}>
              <div className="deadline-head">
                <strong>{d.title}</strong>
                <span className="muted small">{fmtDay(d.date)}</span>
              </div>
              {s && (
                <div className={`deadline-state ${s.state}`}>
                  <div className="ds-line">{statusText(s)}</div>
                  {catchUpText(s) && <div className="muted">{catchUpText(s)}</div>}
                  {s.state !== 'done' && s.remaining > 0 && (
                    <div className="muted">
                      {fmtMinutes(s.remaining)} of work left{s.afterEarlier && ', on top of the earlier deadlines'}
                    </div>
                  )}
                </div>
              )}
              <div className="deadline-actions">
                <button onClick={() => setFocus(focus === d.id ? null : d.id)}>{focus === d.id ? 'Show all' : 'Focus'}</button>
                {canEdit && <button onClick={() => setEditing(d)}>Edit</button>}
                {canEdit && (
                  <button
                    className="ghost"
                    onClick={async () => {
                      if (!confirm(`Delete deadline "${d.title}"?`)) return;
                      try {
                        await saveDeadlines(
                          course,
                          course.deadlines.filter((x) => x.id !== d.id),
                        );
                        if (focus === d.id) setFocus(null);
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {error && <pre className="error-box">{error}</pre>}
      {canEdit ? (
        <button
          className="primary"
          onClick={() => setEditing({ id: '', title: '', date: addDays(today(), 14), nodes: [] })}
        >
          + Deadline
        </button>
      ) : (
        <p className="muted small">Run the app with npm run dev to add deadlines.</p>
      )}
    </aside>
  );
}

function DeadlineForm({
  course,
  progress,
  initial,
  setPreview,
  onCancel,
  onSave,
}: {
  course: Course;
  progress: Progress;
  initial: Deadline;
  setPreview: (scope: Set<string> | null) => void;
  onCancel: () => void;
  onSave: (d: Deadline) => Promise<void>;
}) {
  const [title, setTitle] = useState(initial.title);
  const [date, setDate] = useState(initial.date);
  const [targets, setTargets] = useState<string[]>(initial.nodes);
  const [error, setError] = useState<string | null>(null);

  const scope = deadlineScope(course, { ...initial, nodes: targets });
  useEffect(() => setPreview(deadlineScope(course, initial)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (id: string) => {
    const next = targets.includes(id) ? targets.filter((t) => t !== id) : [...targets, id];
    setTargets(next);
    setPreview(deadlineScope(course, { ...initial, nodes: next }));
  };
  const modules = [...course.modules.map((m) => ({ id: m.id as string | undefined, title: m.title })), { id: undefined, title: 'Other' }];

  const submit = async () => {
    const id = initial.id || makeId(title, new Set(course.deadlines.map((d) => d.id)), 'deadline');
    // Keep only targets that aren't already implied by another target.
    const minimal = targets.filter(
      (t) => !targets.some((o) => o !== t && deadlineScope(course, { ...initial, nodes: [o] }).has(t)),
    );
    try {
      await onSave({ id, title: title.trim(), date, nodes: minimal });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <aside className="panel edit-panel">
      <h2>{initial.id ? 'Edit deadline' : 'New deadline'}</h2>
      <label className="field">
        <span>Name</span>
        <input autoFocus value={title} placeholder="e.g. Fixed-priority done" onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="field">
        <span>Done by</span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <h3>Nodes to finish</h3>
      <p className="muted small">Tick what you want done. Everything it builds on is included automatically.</p>
      <div className="node-picker">
        {modules.map((m) => {
          const nodes = course.nodes.filter((n) => n.module === m.id);
          if (!nodes.length) return null;
          return (
            <div key={m.id ?? '_'}>
              <div className="picker-module">{m.title}</div>
              {nodes.map((n) => {
                const picked = targets.includes(n.id);
                const implied = !picked && scope.has(n.id);
                const done = nodeComplete(n, progress);
                return (
                  <label key={n.id} className={`picker-node ${implied ? 'implied' : ''}`}>
                    <input type="checkbox" checked={picked || implied} disabled={implied} onChange={() => toggle(n.id)} />
                    <span>{n.title}</span>
                    {done && <span className="done-mark">✓</span>}
                    {implied && <span className="muted small">needed</span>}
                  </label>
                );
              })}
            </div>
          );
        })}
      </div>
      {error && <pre className="error-box">{error}</pre>}
      <div className="form-actions">
        <button className="primary" disabled={!title.trim() || !date || targets.length === 0} onClick={submit}>
          Save
        </button>
        <button className="ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </aside>
  );
}
