import { NextRequest } from 'next/server';
import { createSessionToken, requireServerSession, setSessionCookie } from '@/lib/serverAuth';
import { ok, serviceUnavailable } from '@/lib/apiResponse';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

function localAutoLoginEnabled(request: NextRequest): boolean {
  const host = request.headers.get('host')?.toLowerCase() || request.nextUrl.host.toLowerCase();
  return process.env.LOCAL_DASHBOARD_AUTO_LOGIN === 'true' &&
    /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host);
}

export async function POST(request: NextRequest) {
  const auth = await requireServerSession(request);
  const autoLogin = localAutoLoginEnabled(request);
  const configuredEmail = process.env.LOCAL_DASHBOARD_ADMIN_EMAIL?.trim().toLowerCase();
  if (!auth.response) {
    const response = ok({ ...auth.user, autoLogin: autoLogin && auth.user.email.toLowerCase() === configuredEmail });
    // Sliding session: the open dashboard checks in periodically, so an active
    // officer is not cut off 10 hours after signing in.
    setSessionCookie(response, createSessionToken(auth.user), autoLogin ? false : undefined);
    return response;
  }
  if (!autoLogin || auth.response.status !== 401) return auth.response;
  if (!configuredEmail) return serviceUnavailable('LOCAL_DASHBOARD_ADMIN_EMAIL is required for local dashboard access');

  try {
    const db = getSupabaseAdmin();
    const { data: profile, error: profileError } = await db.from('profiles')
      .select('user_id, email, role, is_active, session_version')
      .eq('email', configuredEmail).maybeSingle();
    if (profileError || !profile?.is_active || profile.role !== 'ADMIN') {
      return serviceUnavailable('Local dashboard admin is unavailable');
    }
    const { data: admin, error: adminError } = await db.from('admins')
      .select('full_name, permissions').eq('user_id', profile.user_id).maybeSingle();
    if (adminError || !admin) {
      return serviceUnavailable('Local dashboard admin is unavailable');
    }
    const user = {
      id: profile.user_id,
      email: profile.email,
      name: admin.full_name || 'Administrator',
      role: 'admin' as const,
      sessionVersion: profile.session_version,
      permissions: admin.permissions ?? null,
    };
    const response = ok({ ...user, autoLogin: true });
    setSessionCookie(response, createSessionToken(user), false);
    return response;
  } catch {
    return serviceUnavailable('Local dashboard admin is unavailable');
  }
}
