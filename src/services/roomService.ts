// ==========================================
// Room Service
// Dependency Inversion: Uses httpClient abstraction, not raw fetch
// Single Responsibility: Only handles room-related API calls
// ==========================================

import { apiClient, ServiceResult } from '@/lib/httpClient';
import type { DBRoom, DBRoomType } from '@/types/database';

// ── Input / Response Types ─────────────────────────────

/** `null` clears a field on update; `undefined` leaves it unchanged. */
export interface AddRoomInput {
  room_number: string;
  building_name?: string | null;
  capacity?: number | null;
  room_type?: DBRoomType;
  facilities?: string[] | null;
  plus_code?: string | null;
  floor_number?: string | null;
}

export type RoomResponse = ServiceResult<DBRoom>;

// ── API Methods ────────────────────────────────────────

const ENDPOINT = '/rooms';

/** Pass `{ strict: true }` to get an error instead of an empty list when loading fails. */
export async function getAllRooms(options?: { strict?: boolean }): Promise<DBRoom[]> {
  return apiClient.getList<DBRoom>(ENDPOINT, undefined, options);
}

export async function addRoom(input: AddRoomInput): Promise<RoomResponse> {
  return apiClient.post<DBRoom>(ENDPOINT, input);
}

export async function updateRoom(room_number: string, updates: Partial<AddRoomInput>): Promise<RoomResponse> {
  const { room_number: new_room_number, ...fields } = updates;
  return apiClient.patch<DBRoom>(ENDPOINT, { room_number, new_room_number, ...fields });
}

export async function deleteRoom(room_number: string): Promise<ServiceResult<void>> {
  return apiClient.delete(ENDPOINT, { room_number });
}
