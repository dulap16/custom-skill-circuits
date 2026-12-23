import { useState } from 'react';
import { canEdit } from './api';
import { allBooks, tasksOfBook, type Book } from './books';
import { BookForm } from './BookPage';
import { MissingBooks } from './MissingBooks';
import { taskKey } from './model';
import { useStore, validCourses } from './store';

function BookCard({ book, i }: { book: Book; i: number }) {
  const store = useStore();
  const tasks = tasksOfBook(validCourses(store), book.id);
  const done = tasks.filter((t) => store.progress[t.course.id]?.[taskKey(t.node.id, t.task.id)]).length;
  const courses = [...new Set(tasks.map((t) => t.course.title))];
  return (
    <a className="course-card stagger" style={{ '--i': i } as React.CSSProperties} href={`#/books/${book.id}`}>
      <h2>{book.title}</h2>
      <p>{[book.author, book.edition].filter(Boolean).join(' · ')}</p>
      <div className="bar">
        <div style={{ width: `${tasks.length ? (done / tasks.length) * 100 : 0}%` }} />
      </div>
      <div className="muted small">
        {tasks.length ? `${done}/${tasks.length} tasks done · ${courses.join(', ')}` : 'No tasks use it yet'}
      </div>
      {canEdit && <div className={`small pdf-state ${book.id in store.pdfs ? 'has' : ''}`}>{book.id in store.pdfs ? 'PDF added' : book.pdf ? 'Free PDF, not downloaded yet' : 'No PDF yet'}</div>}
    </a>
  );
}

export function BooksPage() {
  const store = useStore();
  const [adding, setAdding] = useState(false);
  const books = allBooks(store.books, validCourses(store));
  return (
    <div className="list-page">
      <header className="list-header">
        <div>
          <a href="#/" className="back">
            ← Courses
          </a>
          <h1>Books</h1>
        </div>
        {canEdit && !adding && <button onClick={() => setAdding(true)}>+ Add book</button>}
      </header>
      {adding && (
        <BookForm
          onClose={() => setAdding(false)}
          onSaved={(b) => (location.hash = `#/books/${b.id}`)}
        />
      )}
      <MissingBooks />
      {books.length === 0 && <p className="muted">No books yet.</p>}
      <div className="course-grid">
        {books.map((b, i) => (
          <BookCard key={b.id} book={b} i={i} />
        ))}
      </div>
    </div>
  );
}
