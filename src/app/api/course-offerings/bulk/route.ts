// ==========================================
// API: /api/course-offerings/bulk
// Bulk import course-teacher allocations
// Batch lookups + batch insert (N+1 eliminated)
// Auth: requireServerSession({ adminLike: true })
// ==========================================

import { NextRequest } from 'next/server';
import { badRequest, guardSupabase, internalError } from '@/lib/apiResponse';
import { requireServerSession } from '@/lib/serverAuth';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';

interface BulkAllocationItem {
  course_code: string;
  teacher_code: string;
  teacher_type?: string;
  term: string;
  session: string;
  section: string;
}

export async function POST(request: NextRequest) {
  // ── Auth guard ──
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;

  const guard = guardSupabase(isSupabaseAdminConfigured());
  if (guard) return guard;

  try {
    const body = await request.json();
    const items: BulkAllocationItem[] = body.items;

    if (!Array.isArray(items) || items.length === 0) {
      return badRequest('No items provided');
    }

    const db = getSupabaseAdmin();
    const errors: string[] = [];
    let skipped = 0;

    // Pre-validate
    const validItems: (BulkAllocationItem & { _code: string; _teacherCodes: string[]; _teacherType: string })[] = [];
    for (const item of items) {
      const code = String(item.course_code || '').trim().toUpperCase();
      const teacherCodes = [...new Set(String(item.teacher_code || '').split('/').map(value => value.trim().toUpperCase()).filter(Boolean))];
      const teacherType = String(item.teacher_type || 'DEPARTMENT').trim().toUpperCase();
      if (!code || teacherCodes.length === 0 || teacherCodes.length > 2 ||
          !['DEPARTMENT', 'VISITING'].includes(teacherType) ||
          (teacherType === 'VISITING' && teacherCodes.length !== 1) ||
          teacherCodes.some(value => !/^[A-Z0-9]{1,12}$/.test(value)) ||
          !/^[1-4]-[12]$/.test(String(item.term || '').trim()) ||
          !/^\d{4}-\d{4}$/.test(String(item.session || '').trim()) ||
          !/^[A-Z]$/.test(String(item.section || '').trim().toUpperCase())) {
        errors.push(`Skipping ${code || 'row'}: course, one or two teacher codes, term, session and section are required`);
        skipped++;
        continue;
      }
      validItems.push({
        ...item,
        _code: code,
        _teacherCodes: teacherCodes,
        _teacherType: teacherType,
        term: item.term.trim(),
        session: item.session.trim(),
        section: item.section.trim().toUpperCase(),
      });
    }

    if (validItems.length === 0) {
      return Response.json({ inserted: 0, skipped, errors });
    }

    // Batch lookup: courses by code
    const uniqueCodes = [...new Set(validItems.map(v => v._code))];
    const { data: courseRows, error: courseError } = await db
      .from('courses')
      .select('id, code')
      .in('code', uniqueCodes);
    if (courseError) throw courseError;

    const courseMap = new Map((courseRows || []).map(c => [c.code, c.id]));

    // Batch lookup: active teachers. `is_active` lives on profiles, not teachers.
    const { data: teacherRows, error: teacherError } = await db
      .from('teachers')
      .select('user_id, teacher_uid, department, profiles!inner(is_active)')
      .eq('profiles.is_active', true)
      .neq('department', 'External');
    if (teacherError) throw teacherError;

    const teacherByCode = new Map((teacherRows || []).map(t => [String(t.teacher_uid).toUpperCase(), String(t.user_id)]));

    // Batch lookup: existing offerings
    const { data: existingOfferings, error: offeringError } = await db
      .from('course_offerings')
      .select('id, course_id, teacher_user_id, external_teacher_name, term, session');
    if (offeringError) throw offeringError;

    const offeringSet = new Set(
      (existingOfferings || []).map(o => `${o.course_id}:${o.teacher_user_id || String(o.external_teacher_name || '').toUpperCase()}:${o.term}:${o.session}`),
    );

    // Resolve & filter
    const newOfferings: Record<string, unknown>[] = [];
    for (const item of validItems) {
      const courseId = courseMap.get(item._code);
      if (!courseId) {
        errors.push(`Course "${item._code}" not found in database`);
        skipped++;
        continue;
      }

      const resolved = item._teacherCodes.map(code => ({ code, teacherUserId: item._teacherType === 'DEPARTMENT' ? (teacherByCode.get(code) || null) : null }));
      if (item._teacherType === 'DEPARTMENT' && resolved.some(teacher => !teacher.teacherUserId)) {
        errors.push(`${item._code}: department teacher code not found. Import Teacher Info CSV first.`);
        skipped += resolved.length;
        continue;
      }
      if (item._teacherType === 'VISITING' && teacherByCode.has(resolved[0].code)) {
        errors.push(`${item._code}: ${resolved[0].code} is a department teacher code, not a visiting code.`);
        skipped++;
        continue;
      }
      for (const teacher of resolved) {
        const key = `${courseId}:${teacher.teacherUserId || teacher.code}:${item.term}:${item.session}`;
        if (offeringSet.has(key)) {
          skipped++;
          continue;
        }
        offeringSet.add(key);
        newOfferings.push({
          course_id: courseId,
          teacher_user_id: teacher.teacherUserId,
          external_teacher_name: teacher.teacherUserId ? null : teacher.code,
          term: item.term,
          session: item.session,
          section: item.section,
          is_active: true,
        });
      }
    }

    let inserted = 0;
    if (newOfferings.length > 0) {
      const { error, count } = await db
        .from('course_offerings')
        .insert(newOfferings, { count: 'exact' });

      if (error) {
        errors.push(`Batch insert failed: ${error.message}`);
      } else {
        inserted = count ?? newOfferings.length;
      }
    }

    return Response.json({ inserted, skipped, errors });
  } catch (error: unknown) {
    return internalError(error instanceof Error ? error.message : 'Bulk import failed');
  }
}
