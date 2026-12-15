import {BOOK_COLUMNS_B, type BookRow} from './books';

export type CourseRow = {id: number; code: string; title: string};
export type CourseBookRow = BookRow & {required: boolean};
export type LinkOutcome = 'created' | 'duplicate' | 'course_missing' | 'book_missing';

export async function listCourses(db: D1Database): Promise<CourseRow[]> {
  const {results} = await db.prepare(`
    SELECT id, code, title
    FROM courses
    ORDER BY id
  `).all<CourseRow>();
  return results;
}

export async function courseExists(db: D1Database, courseId: number): Promise<boolean> {
  const row = await db.prepare('SELECT id FROM courses WHERE id = ?')
    .bind(courseId).first<{id: number}>();
  return Boolean(row);
}

// Default scope is required textbooks only; `all=true` keeps the same join but
// drops the required filter. The flag is bound, not interpolated.
export async function getCourseBooks(
  db: D1Database,
  courseId: number,
  all: boolean
): Promise<CourseBookRow[] | null> {
  if (!(await courseExists(db, courseId))) return null;
  const {results} = await db.prepare(`
    SELECT ${BOOK_COLUMNS_B}, cb.required
    FROM course_books cb
    JOIN books b ON b.id = cb.book_id
    WHERE cb.course_id = ?
      AND (? = 1 OR cb.required = 1)
    ORDER BY b.id
  `).bind(courseId, all ? 1 : 0).all<BookRow & {required: number}>();
  return results.map(row => ({...row, required: row.required === 1}));
}

// Insert a link and diagnose a failed insert with parameterized reads, never
// by parsing D1 error text.
export async function createCourseLink(
  db: D1Database,
  courseId: number,
  bookId: number,
  required: boolean
): Promise<LinkOutcome> {
  try {
    await db.prepare(`
      INSERT INTO course_books (course_id, book_id, required)
      VALUES (?, ?, ?)
    `).bind(courseId, bookId, required ? 1 : 0).run();
    return 'created';
  } catch (error) {
    const existing = await db.prepare(`
      SELECT course_id
      FROM course_books
      WHERE course_id = ?
        AND book_id = ?
    `).bind(courseId, bookId).first<{course_id: number}>();
    if (existing) return 'duplicate';

    if (!(await courseExists(db, courseId))) return 'course_missing';
    const book = await db.prepare('SELECT id FROM books WHERE id = ?')
      .bind(bookId).first<{id: number}>();
    if (!book) return 'book_missing';

    console.error('Course link insert failed', courseId, bookId,
      error instanceof Error ? error.message : 'unknown');
    throw error;
  }
}
