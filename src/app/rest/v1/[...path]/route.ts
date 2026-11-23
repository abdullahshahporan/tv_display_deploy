import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, PATCH, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, prefer, accept, range, accept-profile, content-profile, x-client-info',
  'Access-Control-Expose-Headers': 'content-range, location, preference-applied',
  'Cache-Control': 'no-store',
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: cors });
}

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const segments = (await context.params).path;
  if (!segments?.length || segments.length > 2 ||
      segments.some((segment) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(segment)) ||
      (segments.length === 2 && segments[0] !== 'rpc')) {
    return NextResponse.json({ message: 'Invalid database resource.' }, { status: 404, headers: cors });
  }
  const api = process.env.POSTGREST_INTERNAL_URL;
  if (!api) return NextResponse.json({ message: 'Local database API is not configured.' }, { status: 503, headers: cors });

  const headers = new Headers();
  for (const name of ['authorization', 'content-type', 'prefer', 'accept', 'range', 'accept-profile', 'content-profile']) {
    const value = request.headers.get(name);
    if (value && !(name === 'authorization' && value === 'Bearer desktop-public-anon')) headers.set(name, value);
  }
  const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
  if (body && body.byteLength > 5 * 1024 * 1024) {
    return NextResponse.json({ message: 'Request too large.' }, { status: 413, headers: cors });
  }
  try {
    const upstream = await fetch(`${api}/${segments.join('/')}${request.nextUrl.search}`, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    });
    const responseHeaders = new Headers(cors);
    for (const name of ['content-type', 'content-range', 'location', 'preference-applied']) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    return new NextResponse(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return NextResponse.json({ message: 'Local database API is unavailable.' }, { status: 503, headers: cors });
  }
}

export const GET = proxy;
export const HEAD = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const PUT = proxy;
export const DELETE = proxy;
