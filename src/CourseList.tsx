import { useRef } from 'react';
import { loadedCourses } from './courses';
import { computeStatuses } from './model';
import { exportAll, importAll, loadProgress } from './storage';

export function CourseList() {
  const fileInput = useRef<HTMLInputElement>(null);

  const download = () => {
    const blob = new Blob([exportAll()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `skill-circuits-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  const upload = async (file: File) => {
    try {
      importAll(await file.text());
      location.reload();
    } catch (e) {
      alert(`Could not import: ${(e as Error).message}`);
    }
  };

  return (
    <div className="list-page">
      <header className="list-header">
        <h1>Skill Circuits</h1>
        <div className="list-actions">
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

      {loadedCourses.length === 0 && (
        <p className="muted">
          No courses yet. Ask the AI for one (see <code>CLAUDE.md</code>), or add a file to <code>courses/</code>.
        </p>
      )}

      <div className="course-grid">
        {loadedCourses.map(({ file, course, issues }) => {
          if (!course) {
            return (
              <div key={file} className="course-card broken">
                <h2>{file}</h2>
                <p>This course has errors and can't be shown. Run <code>npm run validate</code>.</p>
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
          const statuses = [...computeStatuses(course, loadProgress(course.id)).values()];
          const done = statuses.filter((s) => s === 'completed').length;
          const ready = statuses.filter((s) => s === 'available' || s === 'in-progress').length;
          const pct = Math.round((done / course.nodes.length) * 100);
          return (
            <a key={file} className="course-card" href={`#/c/${course.id}`}>
              <h2>{course.title}</h2>
              {course.description && <p>{course.description}</p>}
              <div className="bar">
                <div style={{ width: `${pct}%` }} />
              </div>
              <div className="muted small">
                {done}/{course.nodes.length} nodes done · {ready} ready to start
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
}
