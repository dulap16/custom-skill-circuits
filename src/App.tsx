import { Suspense, lazy, useEffect, useState } from 'react';
import { BookPage } from './BookPage';
import { BooksPage } from './BooksPage';
import { CourseList } from './CourseList';
import { CourseView } from './CourseView';
import { ExplainPage } from './ExplainPage';
import { canEdit } from './api';
import { allTasks } from './model';
import { PlanPage } from './PlanPage';
import { useStore } from './store';

// The PDF viewer is large, so it's only loaded when a book is opened.
const ReaderPage = lazy(() => import('./ReaderPage'));

// Routes: #/            course list + today
//         #/plan        deadlines, day-by-day plan, calendar, study time
//         #/books       every book
//         #/books/<book>  the tasks that use a book, by chapter
//         #/books/<book>/read[/<section>]  the book itself (its page above while it has no PDF)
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
  const { courses, pdfs, progressError } = useStore();
  const parts = useHash().replace(/^#\/?/, '').split('/').filter(Boolean);
  let page = <CourseList />;
  let key = 'home';
  if (parts[0] === 'plan') {
    page = <PlanPage />;
    key = 'plan';
  } else if (parts[0] === 'books') {
    key = parts.slice(0, 3).join('/');
    if (!parts[1]) page = <BooksPage />;
    else if (parts[2] === 'read' && canEdit && parts[1] in pdfs)
      page = (
        <Suspense fallback={null}>
          <ReaderPage key={parts[1]} bookId={parts[1]} section={parts[3]} />
        </Suspense>
      );
    else page = <BookPage key={parts[1]} bookId={parts[1]} />;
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
