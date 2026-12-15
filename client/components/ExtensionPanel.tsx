import {useEffect, useRef, useState} from 'react';
import {getCourseBooks, getCourses} from '../api';
import type {Course, CourseBook} from '../types';

type Props = {
  onSelect: (id: number) => void;
};

export function ExtensionPanel({onSelect}: Props) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesState, setCoursesState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [coursesError, setCoursesError] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [books, setBooks] = useState<CourseBook[]>([]);
  const [booksState, setBooksState] = useState<'idle' | 'loading' | 'ready' | 'empty' | 'error'>('idle');
  const [booksError, setBooksError] = useState('');
  const requestRef = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    setCoursesState('loading');
    setCoursesError('');
    getCourses(controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        const items = Array.isArray(data.courses) ? data.courses : [];
        setCourses(items);
        setSelectedId(current => current ?? items[0]?.id ?? null);
        setCoursesState('ready');
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setCourses([]);
        setCoursesError(reason instanceof Error ? reason.message : 'Course list failed.');
        setCoursesState('error');
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (selectedId === null) {
      setBooks([]);
      setBooksState('idle');
      return;
    }
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    const controller = new AbortController();
    setBooksState('loading');
    setBooksError('');
    getCourseBooks(selectedId, showAll, controller.signal)
      .then(data => {
        // `showAll` and the selected course are both part of the request
        // identity; an older response must not overwrite the newer scope.
        if (controller.signal.aborted || requestRef.current !== requestId) return;
        const items = Array.isArray(data.books) ? data.books : [];
        setBooks(items);
        setBooksState(items.length > 0 ? 'ready' : 'empty');
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted || requestRef.current !== requestId) return;
        setBooks([]);
        setBooksError(reason instanceof Error ? reason.message : 'Course books failed.');
        setBooksState('error');
      });
    return () => controller.abort();
  }, [selectedId, showAll]);

  return (
    <div className="extension-panel">
      {coursesState === 'loading' && <p role="status">Loading courses…</p>}
      {coursesState === 'error' && <p role="alert" className="status error">{coursesError}</p>}
      {coursesState === 'ready' && courses.length === 0 && <p role="status">No courses are available.</p>}
      {coursesState === 'ready' && courses.length > 0 && (
        <>
          <div className="course-controls">
            <label htmlFor="course-select">Course</label>
            <select
              id="course-select"
              value={selectedId ?? ''}
              onChange={event => setSelectedId(Number(event.target.value))}
            >
              {courses.map(course => (
                <option key={course.id} value={course.id}>
                  {course.code} — {course.title}
                </option>
              ))}
            </select>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={showAll}
                onChange={event => setShowAll(event.target.checked)}
              />
              Show all textbooks
            </label>
          </div>

          {booksState === 'loading' && <p role="status">Loading course textbooks…</p>}
          {booksState === 'error' && <p role="alert" className="status error">{booksError}</p>}
          {booksState === 'empty' && (
            <p role="status">No {showAll ? '' : 'required '}textbooks are linked to this course.</p>
          )}
          {booksState === 'ready' && (
            <div className="book-grid" aria-label="Course textbooks">
              {books.map(book => (
                <article className="book-card" key={book.id}>
                  <p className={book.required ? 'required-badge' : 'optional-badge'}>
                    {book.required ? 'Required' : 'Optional'}
                  </p>
                  <h3>{book.title}</h3>
                  <p className="book-author">Author: {book.author}</p>
                  <p className="price">${(book.priceCents / 100).toFixed(2)}</p>
                  {book.stock > 0 ? <p>In stock: {book.stock}</p> : <p className="sold-out">Sold out</p>}
                  <button type="button" onClick={() => onSelect(book.id)}>View details</button>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
