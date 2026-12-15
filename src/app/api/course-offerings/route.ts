// ==========================================
// API: /api/course-offerings
// Single Responsibility: HTTP layer — delegates to Supabase
// DRY: Uses shared query constants & response helpers
// ==========================================

import { NextRequest, NextResponse } from 'next/server';
import { deriveTermFromCode } from '@/lib/academicTerm';
import { badRequest, conflict, internalError, ok } from '@/lib/apiResponse';
import { requireField, requireFields } from '@/lib/validators';
import { COURSE_OFFERING_WITH_DETAILS } from '@/lib/queryConstants';
import { notifyTeacherCourseAssigned, notifyStudentCourseAssigned } from '@/lib/notifications';
import { dispatchPendingPushNotifications } from '@/lib/pushDispatch';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { requireServerSession } from '@/lib/serverAuth';
import { withAdminRateLimit } from '@/lib/withRateLimit';

// ── Helpers ────────────────────────────────────────────

function extractErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function serviceGuard() {
  if (!isSupabaseAdminConfigured()) {
    return internalError('Secure Supabase service role is not configured.');
  }
  return null;
}


/** Resolve a term from the curriculum table or course code pattern. */
async function resolveTerm(db: ReturnType<typeof getSupabaseAdmin>, courseId: string, providedTerm?: string): Promise<string> {
  if (providedTerm) return providedTerm;

  // Try curriculum table
  const { data: curriculumEntry } = await db
    .from('curriculum')
    .select('term')
    .eq('course_id', courseId)
    .limit(1)
    .maybeSingle();

  if (curriculumEntry?.term) return curriculumEntry.term;

  // Try course code pattern (e.g., CSE 3211 → "3-2")
  const { data: courseData } = await db
    .from('courses')
    .select('code')
    .eq('id', courseId)
    .single();

  if (courseData?.code) {
    const derivedTerm = deriveTermFromCode(courseData.code);
    if (derivedTerm) {
      return derivedTerm;
    }
  }

  return '1-1'; // Ultimate fallback
}

/** Resolve a session string from provided value or current academic year. */
function resolveSession(provided?: string): string {
  if (provided) return provided;
  const currentYear = new Date().getFullYear();
  return `${currentYear - 1}-${currentYear}`;
}

function normalizeExternalTeacherName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().replace(/\s+/g, ' ');
  return cleaned.length > 0 ? cleaned : null;
}

// ── GET /api/course-offerings ──────────────────────────

export const GET = withAdminRateLimit(async function GET(request: NextRequest) {
  const auth = await requireServerSession(request);
  if (auth.response) return auth.response;
  const guard = serviceGuard();
  if (guard) return guard;

  try {
    const db = getSupabaseAdmin();
    const { searchParams } = new URL(request.url);
    const courseId = searchParams.get('course_id');

    let query = db
      .from('course_offerings')
      .select(COURSE_OFFERING_WITH_DETAILS)
      .order('created_at', { ascending: false });

    if (courseId) query = query.eq('course_id', courseId);

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json(data || []);
  } catch (error: unknown) {
    return internalError(extractErrorMessage(error, 'Failed to fetch course offerings'));
  }
});

// ── POST /api/course-offerings ─────────────────────────

export const POST = withAdminRateLimit(async function POST(request: NextRequest) {
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;
  const guard = serviceGuard();
  if (guard) return guard;

  try {
    const db = getSupabaseAdmin();
    const body = await request.json();
    const { course_id, section, term, session } = body;
    const teacher_user_id = body.teacher_user_id || null;
    const externalTeacherName = normalizeExternalTeacherName(body.external_teacher_name)?.toUpperCase() || null;
    if (externalTeacherName && !/^[A-Z0-9]{1,12}$/.test(externalTeacherName)) return badRequest('Visiting teacher needs a short code of 1-12 letters or digits');
    if (teacher_user_id && externalTeacherName) return badRequest('Choose either a department teacher or a visiting teacher');
    const externalFullName = externalTeacherName ? normalizeExternalTeacherName(body.external_teacher_full_name) : null;
    const externalDepartment = externalTeacherName ? normalizeExternalTeacherName(body.external_teacher_department)?.toUpperCase() ?? null : null;
    if ((externalFullName?.length ?? 0) > 120 || (externalDepartment?.length ?? 0) > 20) {
      return badRequest('Visiting teacher name must be at most 120 characters and department at most 20');
    }

    const fieldCheck = requireFields({ course_id });
    if (!fieldCheck.valid) return badRequest(fieldCheck.error!);
    if (!teacher_user_id && !externalTeacherName) {
      return badRequest('Teacher or external teacher name is required');
    }

    const isExternalTeacher = !teacher_user_id && !!externalTeacherName;
    const resolvedTerm = await resolveTerm(db, course_id, term);
    const resolvedSession = resolveSession(session);
    if (!/^[1-4]-[12]$/.test(resolvedTerm) || !/^\d{4}-\d{4}$/.test(resolvedSession)) return badRequest('Invalid term or session');
    let duplicateQuery = db.from('course_offerings').select('id').eq('course_id', course_id)
      .eq('term', resolvedTerm).eq('session', resolvedSession).limit(1);
    duplicateQuery = teacher_user_id ? duplicateQuery.eq('teacher_user_id', teacher_user_id)
      : duplicateQuery.is('teacher_user_id', null).eq('external_teacher_name', externalTeacherName);
    const { data: existing, error: duplicateError } = await duplicateQuery.maybeSingle();
    if (duplicateError) throw duplicateError;
    if (existing) return conflict('This teacher is already assigned to this course for this term and session');

    const insertData: Record<string, unknown> = {
      course_id,
      teacher_user_id,
      external_teacher_name: externalTeacherName,
      external_teacher_full_name: externalFullName,
      external_teacher_department: externalDepartment,
      term: resolvedTerm,
      session: resolvedSession,
    };
    if (section) insertData.section = section;

    const { data, error } = await db
      .from('course_offerings')
      .insert(insertData)
      .select(COURSE_OFFERING_WITH_DETAILS)
      .single();

    if (error) throw error;

    // Send notification to the teacher about the new course assignment
    try {
      const courses = (data as Record<string, unknown>).courses as { code?: string; title?: string } | null;
      const courseCode = courses?.code ?? 'Unknown';
      const courseTitle = courses?.title ?? courseCode;
      const teachers = (data as Record<string, unknown>).teachers as { full_name?: string; department?: string } | null;
      const teacherName = teachers?.full_name ?? externalFullName ?? externalTeacherName;
      await Promise.all([
        isExternalTeacher
          ? Promise.resolve()
          : notifyTeacherCourseAssigned({
              teacherUserId: teacher_user_id,
              courseCode,
              courseTitle,
              term: resolvedTerm,
              section: section ?? null,
            }),
        notifyStudentCourseAssigned({
          courseCode,
          courseTitle,
          teacherName,
          term: resolvedTerm,
          section: section ?? null,
        }),
      ]);
      // Force immediate FCM delivery — don't rely solely on the inline dispatch
      // inside createNotification which can fail silently.
      dispatchPendingPushNotifications(10).catch((err: unknown) => {
        console.error('[course-offerings POST] push dispatch error:', err);
      });
    } catch (notifErr) {
      // Non-critical: log but don't fail the assignment
      console.error('[course-offerings] Failed to send assignment notification:', notifErr);
    }

    return ok(data);
  } catch (error: unknown) {
    return internalError(extractErrorMessage(error, 'Failed to assign teacher'));
  }
});

// ── PATCH /api/course-offerings ────────────────────────

export const PATCH = withAdminRateLimit(async function PATCH(request: NextRequest) {
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;
  const guard = serviceGuard();
  if (guard) return guard;

  try {
    const db = getSupabaseAdmin();
    const body = await request.json();
    const { id, teacher_user_id, section } = body;

    const idCheck = requireField(id, 'Offering ID');
    if (!idCheck.valid) return badRequest(idCheck.error!);

    const updates: Record<string, unknown> = {};
    if (teacher_user_id !== undefined) updates.teacher_user_id = teacher_user_id;
    if (section !== undefined) updates.section = section;

    if (Object.keys(updates).length === 0) return badRequest('No fields to update');

    const { data, error } = await db
      .from('course_offerings')
      .update(updates)
      .eq('id', id)
      .select(COURSE_OFFERING_WITH_DETAILS)
      .single();

    if (error) throw error;

    // Notify new teacher if teacher assignment changed
    if (teacher_user_id) {
      try {
        const courses = (data as Record<string, unknown>).courses as { code?: string; title?: string } | null;
        const courseCode = courses?.code ?? 'Unknown';
        const courseTitle = courses?.title ?? courseCode;
        const term = (data as Record<string, unknown>).term as string ?? '';
        const sec = (data as Record<string, unknown>).section as string | null;
        const teachers = (data as Record<string, unknown>).teachers as { full_name?: string } | null;
        const teacherName = teachers?.full_name ?? null;
        await Promise.all([
          notifyTeacherCourseAssigned({
            teacherUserId: teacher_user_id,
            courseCode,
            courseTitle,
            term,
            section: sec,
          }),
          notifyStudentCourseAssigned({
            courseCode,
            courseTitle,
            teacherName,
            term,
            section: sec,
          }),
        ]);
        // Force immediate FCM delivery.
        dispatchPendingPushNotifications(10).catch((err: unknown) => {
          console.error('[course-offerings PATCH] push dispatch error:', err);
        });
      } catch (notifErr) {
        console.error('[course-offerings] Failed to send reassignment notification:', notifErr);
      }
    }

    return ok(data);
  } catch (error: unknown) {
    return internalError(extractErrorMessage(error, 'Failed to update offering'));
  }
});

// ── DELETE /api/course-offerings ───────────────────────

export const DELETE = withAdminRateLimit(async function DELETE(request: NextRequest) {
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;
  const guard = serviceGuard();
  if (guard) return guard;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) return badRequest('Offering ID is required');

    const { error } = await getSupabaseAdmin()
      .from('course_offerings')
      .delete()
      .eq('id', id);

    if (error) {
      if (error.message.includes('foreign key') || error.message.includes('violates')) {
        return conflict('Cannot remove: this offering has routine slots or other references. Delete those first.');
      }
      throw error;
    }
    return ok({ deleted: true });
  } catch (error: unknown) {
    return internalError(extractErrorMessage(error, 'Failed to remove assignment'));
  }
});
