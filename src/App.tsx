import { useEffect, useState } from 'react';
import { CourseList } from './CourseList';
import { CourseView } from './CourseView';
import { ExplainPage } from './ExplainPage';
import { canEdit } from './api';
import { allTasks } from './model';
import { PlanPage } from './PlanPage';
import { useStore } from './store';

// Routes: #/            course list + today
//         #/plan        deadlines, day-by-day plan, calendar, study time
//         #/c/<course>  a course
//         #/c/<course>/<node>  a course with a node open
//         #/c/<course>/<node>/explain/<task>  writing an explanation
function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export function App() {
  const { courses, progressError } = useStore();
  const parts = useHash().replace(/^#\/?/, '').split('/').filter(Boolean);
  let page = <CourseList />;
  let key = 'home';
  if (parts[0] === 'plan') {
    page = <PlanPage />;
    key = 'plan';
  } else if (parts[0] === 'c' && parts[1]) {
    const entry = courses.find((c) => c.course?.id === parts[1]);
    const node = parts[3] === 'explain' && canEdit ? entry?.course?.nodes.find((n) => n.id === parts[2]) : undefined;
    const task = node && allTasks(node).find((t) => t.id === parts[4] && t.kind === 'explain');
    if (entry?.course && node && task) {
      key = parts.join('/');
      page = <ExplainPage key={key} course={entry.course} node={node} task={task} />;
    } else if (entry?.course) {
      page = <CourseView key={entry.course.id} course={entry.course} selectedId={parts[2] ?? null} />;
      key = `c/${entry.course.id}`;
    }
  }
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [key]);
  // Pages fade in on navigation; opening a node keeps the same page (no fade).
  return (
    <>
      {progressError && (
        <div className="save-warning" role="alert">
          {progressError}
        </div>
      )}
      <div className="route" key={key}>
        {page}
      </div>
    </>
  );
}
