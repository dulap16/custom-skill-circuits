import { useRef, useState } from 'react';
import { canEdit, saveFile } from './api';
import { missingPdfs } from './books';
import { openInEditMode } from './CourseView';
import { computeStatuses, courseToYaml, makeId, type Course } from './model';
import { ImportDialog } from './ImportCourse';
import { MissingBooks } from './MissingBooks';
import { DayAgenda, usePlan } from './PlanPage';
import { fmtMinutes } from './schedule';
import { deleteCourse, importProgress, putCourse, useStore, validCourses } from './store';
import { exportAll, parseProgressJson } from './storage';

async function createCourse(existing: Set<string>) {
  const title = prompt('Name of the new course')?.trim();
  if (!title) return;
  const id = makeId(title, existing, 'course');
  const course: Course = {
    id,
    title,
    modules: [],
    deadlines: [],
    nodes: [
      {
        id: 'start',
        title: 'Start here',
        type: 'concept',
        requires: [],
        why: 'Replace this with why the first step matters.',
        tasks: [{ id: 'first-task', text: 'Describe the first thing to do', kind: 'read', minutes: 30 }],
      },
    ],
  };
  try {
    await saveFile(`courses/${id}.yaml`, courseToYaml(course), { create: true });
    putCourse(course);
    openInEditMode(id);
    location.hash = `#/c/${id}`;
  } catch (e) {
    alert((e as Error).message);
  }
}

function TodayCard() {
  const { plan } = usePlan();
  const day = plan.days[0];
  const doneMin = day.doneMinutes;
  const total = doneMin + day.planned;
  if (plan.deadlines.length === 0) return null;
  return (
    <section className="today-card stagger">
      <div className="today-head">
        <h2>Today</h2>
        <span className="muted small">
          {day.budget === 0 && day.items.length === 0 ? 'day off' : `${fmtMinutes(doneMin)} of ${fmtMinutes(Math.max(total, day.budget))} done`}
        </span>
        <a href="#/plan">Full plan →</a>
      </div>
      <div className="bar">
        <div style={{ width: `${total ? (doneMin / total) * 100 : 0}%` }} />
      </div>
      <DayAgenda day={day} />
    </section>
  );
}

export function CourseList() {
  const store = useStore();
  const fileInput = useRef<HTMLInputElement>(null);
  const [importText, setImportText] = useState<string | null>(null);

  const download = () => {
    const blob = new Blob([exportAll(store.progress)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `skill-circuits-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  const upload = async (file: File) => {
    try {
      importProgress(parseProgressJson(await file.text()));
    } catch (e) {
      alert(`Could not import: ${(e as Error).message}`);
    }
  };

  const missing = canEdit
    ? missingPdfs(store.books, validCourses(store), store.pdfs, store.progress).filter((m) => !store.hiddenBooks.includes(m.book.id)).length
    : 0;
  const ids = new Set(store.courses.flatMap((c) => (c.course ? [c.course.id] : [])));

  return (
    <div
      className="list-page"
      onDragOver={(e) => canEdit && e.preventDefault()}
      onDrop={async (e) => {
        const f = e.dataTransfer.files[0];
        if (!canEdit || !f) return;
        e.preventDefault(); // or the browser leaves the app to open the file
        if (!/\.ya?ml$/i.test(f.name)) return;
        setImportText(await f.text());
      }}
    >
      {importText !== null && <ImportDialog initialText={importText} onClose={() => setImportText(null)} />}
      <header className="list-header">
        <h1>Skill Circuits</h1>
        <div className="list-actions">
          <a className="button" href="#/plan">
            Plan
          </a>
          <a className="button" href="#/books">
            Books
            {missing > 0 && (
              <span className="count-badge" title={`${missing} ${missing === 1 ? 'book needs' : 'books need'} a PDF`}>
                {missing}
              </span>
            )}
          </a>
          {canEdit && <button onClick={() => createCourse(ids)}>+ New course</button>}
          {canEdit && <button onClick={() => setImportText('')}>Import course</button>}
          <button onClick={download}>Export progress</button>
          <button onClick={() => fileInput.current?.click()}>Import progress</button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json"
            hidden
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </div>
      </header>

      <TodayCard />
      <MissingBooks home />

      {store.courses.length === 0 && (
        <p className="muted">
          No courses yet. Ask the AI for one (see <code>CLAUDE.md</code>), or add a file to <code>courses/</code>.
        </p>
      )}

      <div className="course-grid">
        {store.courses.map(({ file, course, issues }, i) => {
          const stagger = { '--i': i + 1 } as React.CSSProperties;
          if (!course) {
            return (
              <div key={file} className="course-card broken stagger" style={stagger}>
                <h2>{file}</h2>
                <p>This course has errors and can't be shown. Run <code>npm run validate</code>.</p>
                {canEdit && (
                  <button className="link" onClick={() => void deleteCourse(file, file)}>
                    Delete this file
                  </button>
                )}
                <ul>
                  {issues
                    .filter((i) => i.level === 'error')
                    .slice(0, 5)
                    .map((i, k) => (
                      <li key={k}>
                        {i.where}: {i.message}
                      </li>
                    ))}
                </ul>
              </div>
            );
          }
          const byNode = computeStatuses(course, store.progress[course.id] ?? {});
          const statuses = course.nodes.filter((n) => !n.optional).map((n) => byNode.get(n.id)!);
          const done = statuses.filter((s) => s === 'completed').length;
          const ready = statuses.filter((s) => s === 'available' || s === 'in-progress').length;
          const pct = Math.round((done / statuses.length) * 100);
          return (
            <a key={file} className="course-card stagger" style={stagger} href={`#/c/${course.id}`}>
              <h2>{course.title}</h2>
              {course.description && <p>{course.description}</p>}
              <div className="bar">
                <div style={{ width: `${pct}%` }} />
              </div>
              <div className="muted small">
                {done}/{statuses.length} nodes done · {ready} ready to start
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
}
