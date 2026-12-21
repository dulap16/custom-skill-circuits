import { useEffect, useState } from 'react';
import { loadedCourses } from './courses';
import { CourseList } from './CourseList';
import { CourseView } from './CourseView';

// Routes: #/            course list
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
  const parts = useHash().replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'c' && parts[1]) {
    const entry = loadedCourses.find((c) => c.course?.id === parts[1]);
    if (entry?.course) return <CourseView course={entry.course} selectedId={parts[2] ?? null} />;
  }
  return <CourseList />;
}
