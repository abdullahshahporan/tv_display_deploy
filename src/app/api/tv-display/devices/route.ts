import { NextRequest, NextResponse } from 'next/server';
import { getCmsAdminClient } from '@/lib/cmsAdmin';
import { isSafeTvTarget } from '../../../../../shared/tv-display/domain';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const cms = getCmsAdminClient();
  if (!cms) return NextResponse.json({ error: 'TV devices are not configured.' }, { status: 503 });

  const name = request.nextUrl.searchParams.get('name');
  if (name && !isSafeTvTarget(name)) {
    return NextResponse.json({ error: 'Invalid TV target.' }, { status: 400 });
  }
  let query = cms.client.from('cms_tv_devices')
    .select('id,name,label,location,is_active,show_room_schedule,show_faculty_info,created_at,updated_at')
    .eq('is_active', true)
    .order('name', { ascending: true });
  if (name) query = query.eq('name', name);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: 'TV devices are unavailable.' }, { status: 503 });
  return NextResponse.json(name ? data?.[0] ?? null : data ?? [], {
    headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' },
  });
}
