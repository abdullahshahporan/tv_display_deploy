import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const types: Record<string, string> = {
  jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
};

export async function GET(_request: Request, context: { params: Promise<{ path: string[] }> }) {
  const segments = (await context.params).path;
  if (segments?.length !== 2 || segments[0] !== 'tv-events' ||
      !/^[0-9a-f-]{36}\.(jpg|png|webp|gif)$/.test(segments[1])) {
    return new NextResponse(null, { status: 404 });
  }
  const extension = segments[1].split('.').pop()!;
  try {
    const bytes = await readFile(/*turbopackIgnore: true*/ join(process.env.TV_MEDIA_ROOT || join(process.cwd(), 'data', 'tv-media'), segments[0], segments[1]));
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        'Content-Type': types[extension],
        'Cache-Control': 'public, max-age=86400, immutable',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
