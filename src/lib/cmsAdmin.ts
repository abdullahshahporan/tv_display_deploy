import 'server-only';
import { createClient } from '@supabase/supabase-js';

/** Server-only CMS client for private TV device reads and image uploads. */
export function getCmsAdminClient() {
  const publicUrl = process.env.NEXT_PUBLIC_CMS_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apiUrl = process.env.CMS_SUPABASE_INTERNAL_URL ||
    (publicUrl === process.env.NEXT_PUBLIC_SUPABASE_URL ? process.env.SUPABASE_INTERNAL_URL : undefined) || publicUrl;
  const key = process.env.CMS_SUPABASE_SECRET_KEY || process.env.CMS_SUPABASE_SERVICE_ROLE_KEY ||
    (publicUrl === process.env.NEXT_PUBLIC_SUPABASE_URL ? process.env.SUPABASE_SERVICE_ROLE_KEY : undefined);
  if (!publicUrl || !apiUrl || !key) return null;
  return {
    client: createClient(apiUrl, key, { auth: { persistSession: false, autoRefreshToken: false } }),
    publicUrl,
  };
}
