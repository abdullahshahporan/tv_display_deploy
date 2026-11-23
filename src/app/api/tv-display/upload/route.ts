import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { requireServerSession } from '@/lib/serverAuth';

const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const maxBytes = 5 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;

  try {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || !allowedTypes.has(file.type) || file.size < 1 || file.size > maxBytes) {
      return NextResponse.json({ error: 'Choose a JPG, PNG, WebP, or GIF image up to 5 MB.' }, { status: 400 });
    }
    const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
    const relativePath = `tv-events/${randomUUID()}.${extension}`;
    const destination = join(process.env.TV_MEDIA_ROOT || join(process.cwd(), 'data', 'tv-media'), relativePath);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, Buffer.from(await file.arrayBuffer()), { flag: 'wx' });
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
    return NextResponse.json({ publicUrl: `${baseUrl}/storage/v1/object/public/cms-images/${relativePath}` });
  } catch {
    return NextResponse.json({ error: 'Image upload failed.' }, { status: 500 });
  }
}
