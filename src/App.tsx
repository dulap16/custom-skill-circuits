import { useEffect, useState } from 'react';
import { CourseList } from './CourseList';
import { CourseView } from './CourseView';
import { PlanPage } from './PlanPage';
import { useStore } from './store';

// Routes: #/            course list + today
//         #/plan        deadlines, day-by-day plan, calendar, study time
//         #/c/<course>  a course
//         #/c/<course>/<node>  a course with a node open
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
  const { courses } = useStore();
  const parts = useHash().replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'plan') return <PlanPage />;
  if (parts[0] === 'c' && parts[1]) {
    const entry = courses.find((c) => c.course?.id === parts[1]);
    if (entry?.course) return <CourseView key={entry.course.id} course={entry.course} selectedId={parts[2] ?? null} />;
  }
  return <CourseList />;
}
