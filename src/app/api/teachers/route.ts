// ==========================================
// API: /api/teachers
// Single Responsibility: HTTP layer — delegates to Supabase
// Uses shared response helpers, validators & query constants
// ==========================================

import { NextRequest, NextResponse } from 'next/server';
import { hashPassword, generateTeacherPassword } from '@/lib/passwordUtils';
import { randomBytes } from 'crypto';
import { badRequest, internalError, conflict, noContent, ok } from '@/lib/apiResponse';
import { PHOTO_URL_REGEX, requireField, requireFields, runValidations } from '@/lib/validators';
import { WITH_PROFILE } from '@/lib/queryConstants';
import { isDeletedTeacher, restoreDeletedTeacher } from '@/lib/teacherRestore';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { requireServerSession } from '@/lib/serverAuth';
import { withAdminRateLimit } from '@/lib/withRateLimit';

// ── Helpers ────────────────────────────────────────────

function extractErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function isDuplicateError(error: { message: string }): boolean {
  return error.message.includes('unique') || error.message.includes('duplicate');
}

function serviceGuard() {
  if (!isSupabaseAdminConfigured()) {
    return internalError('Secure Supabase service role is not configured.');
  }
  return null;
}

// ── POST /api/teachers ─────────────────────────────────

export const POST = withAdminRateLimit(async function POST(request: NextRequest) {
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;
  const guard = serviceGuard();
  if (guard) return guard;

  try {
    const db = getSupabaseAdmin();
    const body = await request.json();
    const { designation } = body;
    const short_code = String(body.short_code ?? '').trim().toUpperCase();
    const full_name = String(body.full_name ?? '').trim();
    const phone = String(body.phone ?? '').trim();
    const photo_url = String(body.photo_url ?? '').trim();
    if (photo_url && !PHOTO_URL_REGEX.test(photo_url)) return badRequest('Photo must be an uploaded image or an http(s) link');

    const validationError = runValidations(
      requireFields({ full_name, short_code, designation, phone }),
    );
    if (validationError) return badRequest(validationError);
    if (!/^[A-Z0-9]{1,12}$/.test(short_code)) return badRequest('Short code must be 1-12 letters or digits');

    const { data: existing } = await db.from('teachers').select('user_id, profile:profiles(is_active)').eq('teacher_uid', short_code).limit(1);
    const found = existing?.[0];
    if (found && !isDeletedTeacher(found)) return conflict('A teacher with this short code already exists');
    if (found) {
      await restoreDeletedTeacher(db, found.user_id, { full_name, phone, designation, photo_url });
      const { data: restored, error: restoredError } = await db.from('teachers').select(WITH_PROFILE).eq('user_id', found.user_id).single();
      if (restoredError) throw restoredError;
      return ok(restored);
    }

    // A profile row is required by the schema; teachers do not receive a sign-in password.
    const tempUserId = crypto.randomUUID();
    const passwordHash = await hashPassword(randomBytes(32).toString('hex'));

    // 1. Create profile (auth only)
    const { error: profileError } = await db
      .from('profiles')
      .insert({
        user_id: tempUserId,
        role: 'TEACHER',
        email: `manual-${short_code.toLowerCase()}@teacher.local`,
        password_hash: passwordHash,
        is_active: true,
      });

    if (profileError) {
      if (isDuplicateError(profileError)) return conflict('A teacher with this short code already exists');
      throw profileError;
    }

    // 2. Create teacher record
    const { error: teacherError } = await db
      .from('teachers')
      .insert({ user_id: tempUserId, teacher_uid: short_code, full_name, phone, designation, department: 'CSE', photo_url: photo_url || null });

    if (teacherError) {
      // Remove the orphan login so the email can be used again.
      await db.from('profiles').delete().eq('user_id', tempUserId);
      throw teacherError;
    }

    // 3. Fetch complete teacher data
    const { data: teacherData, error: fetchError } = await db
      .from('teachers')
      .select(WITH_PROFILE)
      .eq('user_id', tempUserId)
      .single();

    if (fetchError) throw fetchError;

    return ok(teacherData);
  } catch (error: unknown) {
    return internalError(extractErrorMessage(error, 'Failed to add teacher'));
  }
});

// ── GET /api/teachers ──────────────────────────────────

export const GET = withAdminRateLimit(async function GET(request: NextRequest) {
  const auth = await requireServerSession(request);
  if (auth.response) return auth.response;
  const guard = serviceGuard();
  if (guard) return guard;

  try {
    const { data, error } = await getSupabaseAdmin()
      .from('teachers')
      .select(WITH_PROFILE)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return NextResponse.json(data || []);
  } catch (error: unknown) {
    return internalError(extractErrorMessage(error, 'Failed to fetch teachers'));
  }
});

// ── DELETE /api/teachers ───────────────────────────────

export const DELETE = withAdminRateLimit(async function DELETE(request: NextRequest) {
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;
  const guard = serviceGuard();
  if (guard) return guard;

  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) return badRequest('User ID required');

    const { error } = await getSupabaseAdmin()
      .from('profiles')
      .update({ is_active: false })
      .eq('user_id', userId);

    if (error) throw error;
    return noContent();
  } catch (error: unknown) {
    return internalError(extractErrorMessage(error, 'Failed to deactivate teacher'));
  }
});

// ── PATCH /api/teachers ────────────────────────────────

export const PATCH = withAdminRateLimit(async function PATCH(request: NextRequest) {
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;
  const guard = serviceGuard();
  if (guard) return guard;

  try {
    const db = getSupabaseAdmin();
    const body = await request.json();
    const { userId, action, full_name, phone, designation, short_code, photo_url } = body;

    const idCheck = requireField(userId, 'User ID');
    if (!idCheck.valid) return badRequest(idCheck.error!);

    // ── Reset password ──
    if (action === 'reset_password') {
      const newPassword = generateTeacherPassword();
      const passwordHash = await hashPassword(newPassword);

      const { error } = await db
        .from('profiles')
        .update({ password_hash: passwordHash })
        .eq('user_id', userId);

      if (error) throw error;
      return ok({ newPassword });
    }

    // ── Toggle leave status ──
    if (action === 'toggle_leave') {
      const { is_on_leave, leave_reason } = body;

      const { error } = await db
        .from('teachers')
        .update({
          is_on_leave: !!is_on_leave,
          leave_reason: is_on_leave ? (leave_reason || null) : null,
        })
        .eq('user_id', userId);

      if (error) throw error;
      return noContent();
    }

    // ── Update profile ──
    if (action === 'update_profile') {
      const teacherUpdates: Record<string, string | null> = {};
      if (typeof full_name === 'string' && full_name.trim()) teacherUpdates.full_name = full_name.trim();
      // An empty string clears the phone (column is NOT NULL, so '' not null).
      if (typeof phone === 'string') teacherUpdates.phone = phone.trim();
      if (designation) teacherUpdates.designation = designation;
      if (typeof short_code === 'string') {
        const code = short_code.trim().toUpperCase();
        if (!/^[A-Z0-9]{1,12}$/.test(code)) return badRequest('Short code must be 1-12 letters or digits');
        teacherUpdates.teacher_uid = code;
      }
      // An empty string removes the photo.
      if (typeof photo_url === 'string') {
        const url = photo_url.trim();
        if (url && !PHOTO_URL_REGEX.test(url)) return badRequest('Photo must be an uploaded image or an http(s) link');
        teacherUpdates.photo_url = url || null;
      }

      if (Object.keys(teacherUpdates).length > 0) {
        const { error } = await db
          .from('teachers')
          .update(teacherUpdates)
          .eq('user_id', userId);

        if (error) throw error;
      }

      return noContent();
    }

    // ── Promote/demote Department Head ──
    if (action === 'set_head') {
      const makeHead = !!body.is_head;

      if (makeHead) {
        const { data: existingHeads, error: existingError } = await db
          .from('teachers')
          .select('user_id')
          .eq('is_head', true)
          .neq('user_id', userId);

        if (existingError) throw existingError;

        const previousHeadIds = (existingHeads || [])
          .map((row: { user_id: string }) => row.user_id)
          .filter(Boolean);

        if (previousHeadIds.length > 0) {
          await db
            .from('teachers')
            .update({ is_head: false })
            .in('user_id', previousHeadIds);
          await db
            .from('profiles')
            .update({ role: 'TEACHER' })
            .in('user_id', previousHeadIds);
        }
      }

      const { error: teacherError } = await db
        .from('teachers')
        .update({ is_head: makeHead })
        .eq('user_id', userId);

      if (teacherError) throw teacherError;

      const { error: profileError } = await db
        .from('profiles')
        .update({ role: makeHead ? 'HEAD' : 'TEACHER' })
        .eq('user_id', userId);

      if (profileError) throw profileError;

      return noContent();
    }

    return badRequest('Invalid action');
  } catch (error: unknown) {
    return internalError(extractErrorMessage(error, 'Failed to update teacher'));
  }
});
