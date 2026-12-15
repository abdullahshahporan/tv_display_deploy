import { open, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const types: Record<string, string> = {
  jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', webm: 'video/webm',
};

export async function GET(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const segments = (await context.params).path;
  if (segments?.length !== 2 || segments[0] !== 'tv-events' ||
      !/^[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4|webm)$/.test(segments[1])) {
    return new NextResponse(null, { status: 404 });
  }
  const extension = segments[1].split('.').pop()!;
  try {
    const filePath = join(/*turbopackIgnore: true*/ process.env.TV_MEDIA_ROOT || join(process.cwd(), 'data', 'tv-media'), segments[0], segments[1]);
    if (extension === 'mp4' || extension === 'webm') {
      const size = (await stat(filePath)).size;
      const range = request.headers.get('range');
      if (range) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(range);
        if (!match) return new NextResponse(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
        const start = Number(match[1]);
        if (start >= size) return new NextResponse(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
        const end = Math.min(match[2] ? Number(match[2]) : size - 1, start + 4 * 1024 * 1024 - 1, size - 1);
        if (end < start) return new NextResponse(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
        const bytes = Buffer.alloc(end - start + 1);
        const handle = await open(filePath, 'r');
        try {
          let offset = 0;
          while (offset < bytes.length) {
            const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, start + offset);
            if (bytesRead === 0) throw new Error('Video file ended during range read.');
            offset += bytesRead;
          }
        } finally { await handle.close(); }
        return new NextResponse(new Uint8Array(bytes), { status: 206, headers: {
          'Content-Type': types[extension], 'Content-Range': `bytes ${start}-${end}/${size}`,
          'Content-Length': String(bytes.length), 'Accept-Ranges': 'bytes',
          'Cache-Control': 'public, max-age=86400, immutable', 'Access-Control-Allow-Origin': '*',
        } });
      }
    }
    const bytes = await readFile(filePath);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        'Content-Type': types[extension],
        'Content-Length': String(bytes.length),
        'Accept-Ranges': extension === 'mp4' || extension === 'webm' ? 'bytes' : 'none',
        'Cache-Control': 'public, max-age=86400, immutable',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
