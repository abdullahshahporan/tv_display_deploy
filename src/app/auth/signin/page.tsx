import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import SignInForm from './SignInForm';

export default async function SignInPage() {
  if (process.env.LOCAL_DASHBOARD_AUTO_LOGIN === 'true' &&
      process.env.LOCAL_DASHBOARD_ADMIN_EMAIL) {
    const host = (await headers()).get('host')?.toLowerCase() || '';
    if (/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)) {
      let adminAvailable = false;
      try {
        const { data } = await getSupabaseAdmin().from('profiles')
          .select('user_id, role, is_active')
          .eq('email', process.env.LOCAL_DASHBOARD_ADMIN_EMAIL.trim().toLowerCase())
          .maybeSingle();
        adminAvailable = data?.role === 'ADMIN' && data.is_active === true;
      } catch { /* Keep the sign-in page available if local auto access is down. */ }
      if (adminAvailable) redirect('/dashboard');
    }
  }
  return <SignInForm />;
}
