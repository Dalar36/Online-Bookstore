import {apiError, writesAllowed} from '../http';
import {
  createCourseLink,
  getCourseBooks,
  listCourses
} from '../services/courses';

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export async function handleCourses(db: D1Database): Promise<Response> {
  const courses = await listCourses(db);
  return Response.json({courses});
}

export async function handleCourseBooks(
  db: D1Database,
  rawId: string,
  allParam: string | null
): Promise<Response> {
  if (!/^[1-9]\d*$/.test(rawId)) {
    return apiError(400, 'INVALID_INPUT', 'Invalid course ID.');
  }
  if (allParam !== null && allParam !== 'true' && allParam !== 'false') {
    return apiError(400, 'INVALID_INPUT', 'The all parameter must be true or false.');
  }
  const books = await getCourseBooks(db, Number(rawId), allParam === 'true');
  if (books === null) return apiError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  return Response.json({books});
}

export async function handleCourseLink(
  request: Request,
  env: Env,
  rawId: string
): Promise<Response> {
  if (!writesAllowed(env.WRITES_ENABLED)) {
    return apiError(403, 'WRITES_DISABLED', 'Course links are disabled.');
  }
  if (!/^[1-9]\d*$/.test(rawId)) {
    return apiError(400, 'INVALID_INPUT', 'Invalid course ID.');
  }

  let body: {bookId?: unknown; required?: unknown};
  try {
    const value = await request.json();
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid body');
    body = value as {bookId?: unknown; required?: unknown};
  } catch {
    return apiError(400, 'INVALID_INPUT', 'Invalid JSON body.');
  }

  if (!positiveInteger(body.bookId)) {
    return apiError(400, 'INVALID_INPUT', 'Invalid book ID.');
  }
  if (body.required !== undefined && typeof body.required !== 'boolean') {
    return apiError(400, 'INVALID_INPUT', 'required must be a boolean.');
  }

  const courseId = Number(rawId);
  if (!Number.isSafeInteger(courseId)) {
    return apiError(400, 'INVALID_INPUT', 'Invalid course ID.');
  }

  try {
    const outcome = await createCourseLink(env.DB, courseId, body.bookId, body.required ?? true);
    if (outcome === 'duplicate') {
      return apiError(409, 'DUPLICATE_LINK', 'This book is already linked to the course.');
    }
    if (outcome === 'course_missing') {
      return apiError(404, 'COURSE_NOT_FOUND', 'Course not found.');
    }
    if (outcome === 'book_missing') {
      return apiError(404, 'BOOK_NOT_FOUND', 'Book not found.');
    }
    return Response.json({
      courseId,
      bookId: body.bookId,
      required: body.required ?? true
    }, {status: 201, headers: {'Cache-Control': 'no-store'}});
  } catch (error) {
    console.error('Course link failed', courseId, error instanceof Error ? error.message : 'unknown');
    return apiError(500, 'INTERNAL_ERROR', 'Course link could not be created.');
  }
}
