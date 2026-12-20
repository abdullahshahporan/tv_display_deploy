import type { getSupabaseAdmin } from '@/lib/supabaseAdmin';

type Db = ReturnType<typeof getSupabaseAdmin>;

export interface TeacherFields {
  full_name: string;
  phone: string;
  designation: string;
  photo_url?: string | null;
}

/** A teacher row joined with `profile:profiles(is_active)`. */
export function isDeletedTeacher(row: { profile?: unknown }): boolean {
  const profile = Array.isArray(row.profile) ? row.profile[0] : row.profile;
  return (profile as { is_active?: boolean } | null | undefined)?.is_active === false;
}

/**
 * Deleting a teacher only deactivates the profile so old routines stay linked.
 * Adding the same short code again brings that teacher back with the new details.
 */
export async function restoreDeletedTeacher(db: Db, userId: string, fields: TeacherFields): Promise<void> {
  const { error: teacherError } = await db.from('teachers').update({
    full_name: fields.full_name,
    phone: fields.phone,
    designation: fields.designation,
    ...(fields.photo_url ? { photo_url: fields.photo_url } : {}),
  }).eq('user_id', userId);
  if (teacherError) throw teacherError;
  // Activate last: if the update above fails, the teacher stays hidden instead of half-restored.
  const { error: profileError } = await db.from('profiles').update({ is_active: true }).eq('user_id', userId);
  if (profileError) throw profileError;
}
