// ==========================================
// API: /api/teachers/bulk
// Bulk import teachers with profile creation
// Batch lookup + parallel hashing + batch insert
// Auth: requireServerSession({ adminLike: true })
// ==========================================

import { NextRequest } from 'next/server';
import { badRequest, guardSupabase, internalError } from '@/lib/apiResponse';
import { randomBytes } from 'crypto';
import { hashPassword } from '@/lib/passwordUtils';
import { requireServerSession } from '@/lib/serverAuth';
import { PHOTO_URL_REGEX } from '@/lib/validators';
import { isDeletedTeacher, restoreDeletedTeacher } from '@/lib/teacherRestore';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';

interface BulkTeacherItem {
  full_name: string;
  short_code: string;
  phone: string;
  designation: string;
  photo_url?: string;
}

const VALID_DESIGNATIONS = ['PROFESSOR', 'ASSOCIATE_PROFESSOR', 'ASSISTANT_PROFESSOR', 'LECTURER'];

export async function POST(request: NextRequest) {
  // ── Auth guard ──
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;

  const guard = guardSupabase(isSupabaseAdminConfigured());
  if (guard) return guard;

  try {
    const body = await request.json();
    const items: BulkTeacherItem[] = body.items;

    if (!Array.isArray(items) || items.length === 0) {
      return badRequest('No items provided');
    }

    const db = getSupabaseAdmin();
    const errors: string[] = [];
    let skipped = 0;

    const validItems: BulkTeacherItem[] = [];
    const codesInFile = new Set<string>();
    for (const item of items) {
      const full_name = String(item.full_name ?? '').trim();
      const short_code = String(item.short_code ?? '').trim().toUpperCase();
      const designation = String(item.designation ?? '').trim().toUpperCase();
      const phone = String(item.phone ?? '').trim();
      const photo_url = String(item.photo_url ?? '').trim();
      if (!full_name || !phone || !/^[A-Z0-9]{1,12}$/.test(short_code) || !VALID_DESIGNATIONS.includes(designation)) {
        errors.push(`Skipped ${full_name || short_code || 'row'}: name, short code, designation and contact are required.`);
        skipped++;
        continue;
      }
      if (codesInFile.has(short_code)) {
        errors.push(`Skipped duplicate short code ${short_code} in this CSV.`);
        skipped++;
        continue;
      }
      if (photo_url && !PHOTO_URL_REGEX.test(photo_url)) {
        errors.push(`Skipped ${short_code}: Photo URL must be an http(s) link.`);
        skipped++;
        continue;
      }
      codesInFile.add(short_code);
      validItems.push({ full_name, short_code, designation, phone, photo_url: photo_url || undefined });
    }
    if (validItems.length === 0) return Response.json({ inserted: 0, skipped, errors });

    const { data: existingTeachers, error: lookupError } = await db.from('teachers')
      .select('teacher_uid, user_id, profile:profiles(is_active)').in('teacher_uid', validItems.map(item => item.short_code));
    if (lookupError) throw lookupError;
    const existingCodes = new Set((existingTeachers ?? []).map(row => row.teacher_uid));
    // A deleted teacher's code brings that teacher back with the CSV details.
    let restored = 0;
    const restoredCodes = new Set<string>();
    for (const row of (existingTeachers ?? []).filter(isDeletedTeacher)) {
      const item = validItems.find(candidate => candidate.short_code === row.teacher_uid);
      if (!item) continue;
      restoredCodes.add(item.short_code);
      try {
        await restoreDeletedTeacher(db, row.user_id, item);
        restored++;
      } catch (error: unknown) {
        skipped++;
        errors.push(`Could not restore deleted teacher ${item.short_code}: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    }
    const remainingItems = validItems.filter(item => !restoredCodes.has(item.short_code));
    // An existing teacher is not re-created, but a Photo URL in the CSV still updates their photo.
    let updated = 0;
    for (const item of remainingItems.filter(row => existingCodes.has(row.short_code) && row.photo_url)) {
      const { error } = await db.from('teachers').update({ photo_url: item.photo_url }).eq('teacher_uid', item.short_code);
      if (error) errors.push(`Photo for ${item.short_code} was not saved: ${error.message}`);
      else updated++;
    }
    const newTeachers = remainingItems.filter(item => {
      if (!existingCodes.has(item.short_code)) return true;
      if (item.photo_url) return false;
      skipped++;
      errors.push(`Skipped ${item.short_code}: a teacher with this short code already exists.`);
      return false;
    });
    if (newTeachers.length === 0) return Response.json({ inserted: restored, updated, skipped, errors });

    // The schema needs a profile row, but CSV teachers get no usable password.
    const prepared = await Promise.all(newTeachers.map(async item => ({
      userId: crypto.randomUUID(),
      passwordHash: await hashPassword(randomBytes(32).toString('hex')),
      item,
    })));

    // Batch insert profiles
    const profileRows = prepared.map(p => ({
      user_id: p.userId,
      role: 'TEACHER',
      email: `csv-${p.item.short_code.toLowerCase()}@teacher.local`,
      password_hash: p.passwordHash,
      is_active: true,
    }));

    const { error: profileError } = await db.from('profiles').insert(profileRows);
    if (profileError) {
      errors.push(`Profile batch insert failed: ${profileError.message}`);
      return Response.json({ inserted: restored, updated, skipped, errors });
    }

    // Batch insert teacher records
    const teacherRows = prepared.map(p => ({
      user_id: p.userId,
      teacher_uid: p.item.short_code,
      full_name: p.item.full_name.trim(),
      phone: p.item.phone,
      designation: p.item.designation,
      department: 'CSE',
      photo_url: p.item.photo_url ?? null,
    }));

    const { error: teacherError } = await db.from('teachers').insert(teacherRows);
    if (teacherError) {
      errors.push(`Teacher batch insert failed: ${teacherError.message}`);
      // Rollback profiles
      const userIds = prepared.map(p => p.userId);
      await db.from('profiles').delete().in('user_id', userIds);
      return Response.json({ inserted: restored, updated, skipped, errors });
    }

    return Response.json({
      inserted: prepared.length + restored,
      updated,
      skipped,
      errors,
    });
  } catch (error: unknown) {
    return internalError(error instanceof Error ? error.message : 'Bulk import failed');
  }
}
