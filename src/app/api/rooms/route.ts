// ==========================================
// API: /api/rooms
// Single Responsibility: HTTP layer only — delegates to Supabase
// Uses shared response helpers & validators for consistency
// ==========================================

import { badRequest, conflict, internalError, noContent, ok } from '@/lib/apiResponse';
import { decodePlusCode } from '@/lib/plusCode';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { requireServerSession } from '@/lib/serverAuth';
import { requireField } from '@/lib/validators';
import { NextRequest, NextResponse } from 'next/server';
import { withAdminRateLimit } from '@/lib/withRateLimit';

function serviceGuard() {
  if (!isSupabaseAdminConfigured()) {
    return internalError('Secure Supabase service role is not configured.');
  }
  return null;
}

// ── GET /api/rooms ─────────────────────────────────────

export const GET = withAdminRateLimit(async function GET(request: NextRequest) {
  const auth = await requireServerSession(request);
  if (auth.response) return auth.response;
  const guard = serviceGuard();
  if (guard) return guard;

  try {
    const { data, error } = await getSupabaseAdmin()
      .from('rooms')
      .select('*')
      .order('room_number');

    if (error) throw error;
    return NextResponse.json(data || []);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch rooms';
    return internalError(message);
  }
});

// ── POST /api/rooms ────────────────────────────────────

export const POST = withAdminRateLimit(async function POST(request: NextRequest) {
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;
  const guard = serviceGuard();
  if (guard) return guard;

  try {
    const body = await request.json();
    const { room_number, building_name, capacity, room_type, facilities, plus_code, floor_number } = body;

    const validation = requireField(room_number, 'room_number');
    if (!validation.valid) return badRequest(validation.error!);

    // Auto-decode Plus Code → lat/lng when provided
    let latitude: number | undefined;
    let longitude: number | undefined;
    const rawPlusCode = typeof plus_code === 'string' ? plus_code.trim() : null;
    if (rawPlusCode) {
      const coords = decodePlusCode(rawPlusCode);
      if (!coords) return badRequest(`"${rawPlusCode}" is not a valid plus code`);
      latitude = coords.lat;
      longitude = coords.lng;
    }

    const { data, error } = await getSupabaseAdmin()
      .from('rooms')
      .insert({ room_number, building_name, capacity: capacity ?? 40, room_type: room_type ?? (/lab/i.test(String(room_number)) ? 'lab' : 'classroom'), facilities, is_active: true, plus_code: rawPlusCode || null, floor_number, latitude, longitude })
      .select()
      .single();

    if (error) {
      if (error.message.includes('duplicate') || error.message.includes('unique')) {
        return conflict('Room already exists');
      }
      throw error;
    }

    return ok(data);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to add room';
    return internalError(message);
  }
});

// ── PATCH /api/rooms ───────────────────────────────────

export const PATCH = withAdminRateLimit(async function PATCH(request: NextRequest) {
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;
  const guard = serviceGuard();
  if (guard) return guard;

  try {
    const body = await request.json();
    const { room_number } = body;

    const validation = requireField(room_number, 'room_number');
    if (!validation.valid) return badRequest(validation.error!);

    // Only editable columns; null clears a field.
    const updates: Record<string, unknown> = {};
    if (typeof body.new_room_number === 'string') {
      const nextNumber = body.new_room_number.trim();
      if (!nextNumber) return badRequest('Room number is required');
      if (nextNumber !== room_number) updates.room_number = nextNumber;
    }
    for (const key of ['building_name', 'capacity', 'room_type', 'facilities', 'floor_number', 'is_active'] as const) {
      if (body[key] !== undefined) updates[key] = body[key];
    }

    // Plus code drives lat/lng: keep them in step, including when it is cleared.
    if (body.plus_code !== undefined) {
      const rawPlusCode = typeof body.plus_code === 'string' ? body.plus_code.trim() : '';
      if (rawPlusCode) {
        const coords = decodePlusCode(rawPlusCode);
        if (!coords) return badRequest(`"${rawPlusCode}" is not a valid plus code`);
        Object.assign(updates, { plus_code: rawPlusCode, latitude: coords.lat, longitude: coords.lng });
      } else {
        Object.assign(updates, { plus_code: null, latitude: null, longitude: null });
      }
    }

    if (Object.keys(updates).length === 0) return badRequest('Nothing to update');

    const { data, error } = await getSupabaseAdmin()
      .from('rooms')
      .update(updates)
      .eq('room_number', room_number)
      .select()
      .single();

    if (error) {
      if ((error as { code?: string }).code === '23503') {
        return conflict('This room number is used by routine slots or bookings and cannot be changed.');
      }
      if ((error as { code?: string }).code === '23505') return conflict('Room number already exists');
      throw error;
    }
    return ok(data);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update room';
    return internalError(message);
  }
});

// ── DELETE /api/rooms ──────────────────────────────────

export const DELETE = withAdminRateLimit(async function DELETE(request: NextRequest) {
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;
  const guard = serviceGuard();
  if (guard) return guard;

  try {
    const { searchParams } = new URL(request.url);
    const room_number = searchParams.get('room_number');

    if (!room_number) return badRequest('room_number is required');

    const { error } = await getSupabaseAdmin()
      .from('rooms')
      .delete()
      .eq('room_number', room_number);

    if (error) {
      // 23503 = foreign key: routine slots or bookings still use this room.
      if ((error as { code?: string }).code === '23503') {
        return conflict(`Room ${room_number} is used by routine slots or bookings. Remove those first.`);
      }
      throw error;
    }
    return noContent();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete room';
    return internalError(message);
  }
});
