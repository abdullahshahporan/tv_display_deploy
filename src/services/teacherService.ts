// ==========================================
// Teacher Service
// Dependency Inversion: Uses httpClient abstraction, not raw fetch
// Single Responsibility: Only handles teacher-related API calls
// Open/Closed: PATCH actions extend via discriminated `action` field
// ==========================================

import { apiClient, ServiceResult } from '@/lib/httpClient';
import { resizeImage } from '@/lib/resizeImage';
import type { TeacherDesignation, TeacherWithAuth } from '@/types/database';

// ── Input / Response Types ─────────────────────────────

export interface AddTeacherInput {
  full_name: string;
  short_code: string;
  phone: string;
  designation: TeacherDesignation;
  photo_url?: string;
}

export interface AddTeacherResponse extends ServiceResult<TeacherWithAuth> {
  generatedPassword?: string;
}

interface ResetPasswordResponse extends ServiceResult<void> {
  newPassword?: string;
}

// ── API Methods ────────────────────────────────────────

const ENDPOINT = '/teachers';

/** Create a new teacher (profile + teacher record). */
export async function addTeacher(input: AddTeacherInput): Promise<AddTeacherResponse> {
  const result = await apiClient.post<TeacherWithAuth & { generatedPassword?: string }>(ENDPOINT, input);
  return {
    ...result,
    generatedPassword: result.data?.generatedPassword,
  };
}

/** Resize a teacher photo to the TV frame (4:5) and upload it; returns the photo URL to save. */
export async function uploadTeacherPhoto(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Choose a JPG, PNG or WebP photo.');
  const form = new FormData();
  form.set('file', await resizeImage(file, 480, 600, true));
  const response = await fetch('/api/tv-display/upload', { method: 'POST', body: form });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.publicUrl) throw new Error(result.error || 'Photo upload failed');
  return result.publicUrl;
}

/** Fetch all teachers with their auth info. */
export async function getAllTeachers(): Promise<TeacherWithAuth[]> {
  return apiClient.getList<TeacherWithAuth>(ENDPOINT);
}

/** Fetch teachers while preserving an API error for management screens. */
export async function getAllTeachersResult(): Promise<ServiceResult<TeacherWithAuth[]>> {
  return apiClient.get<TeacherWithAuth[]>(ENDPOINT);
}

/** Soft-delete (deactivate) a teacher. */
export async function deleteTeacher(userId: string): Promise<ServiceResult<void>> {
  return apiClient.delete(ENDPOINT, { userId });
}

/** Reset a teacher's password — returns new plain-text password. */
export async function resetTeacherPassword(userId: string): Promise<ResetPasswordResponse> {
  const result = await apiClient.patch<{ newPassword: string }>(ENDPOINT, { userId, action: 'reset_password' });
  if (result.success && result.data?.newPassword) {
    return { success: true, newPassword: result.data.newPassword };
  }
  return { success: false, error: result.error || 'Failed to reset password' };
}

/** Toggle teacher on-leave status. */
export async function toggleTeacherLeave(
  userId: string,
  isOnLeave: boolean,
  leaveReason?: string
): Promise<ServiceResult<void>> {
  return apiClient.patch(ENDPOINT, {
    userId,
    action: 'toggle_leave',
    is_on_leave: isOnLeave,
    leave_reason: leaveReason || null,
  });
}

/** Promote or remove a teacher as department head. */
export async function setTeacherHead(
  userId: string,
  isHead: boolean
): Promise<ServiceResult<void>> {
  return apiClient.patch(ENDPOINT, {
    userId,
    action: 'set_head',
    is_head: isHead,
  });
}

/** Update teacher profile fields. */
export async function updateTeacherProfile(
  userId: string,
  updates: { full_name?: string; short_code?: string; phone?: string; designation?: TeacherDesignation; photo_url?: string }
): Promise<ServiceResult<void>> {
  return apiClient.patch(ENDPOINT, { userId, action: 'update_profile', ...updates });
}

/** Search teachers by name or email. */
export async function searchTeachers(query: string): Promise<TeacherWithAuth[]> {
  return apiClient.getList<TeacherWithAuth>(ENDPOINT, { q: query });
}
