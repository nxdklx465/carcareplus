import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export function isSupabaseConfigured(): boolean {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();

  if (!url || !key) return false;
  if (!url.startsWith('https://')) return false;
  if (url.includes('your-project-id') || url.includes('your-project')) return false;
  if (key.includes('your-supabase-anon-key')) return false;

  return true;
}

export function getSupabaseProjectRef(): string | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const match = url.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co/i);
  return match ? match[1] : null;
}

export function getSupabaseSqlEditorUrl(): string | null {
  const ref = getSupabaseProjectRef();
  return ref ? `https://supabase.com/dashboard/project/${ref}/sql/new` : null;
}

export function getSupabaseAuthUrlConfigUrl(): string | null {
  const ref = getSupabaseProjectRef();
  return ref ? `https://supabase.com/dashboard/project/${ref}/auth/url-configuration` : null;
}

let cachedClient: SupabaseClient | null = null;
let cachedKeySignature = '';
let cachedOtpClient: SupabaseClient | null = null;
let cachedOtpKeySignature = '';

export function getSupabaseClient(): SupabaseClient {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  const signature = `${url}|${key}`;

  if (!cachedClient || cachedKeySignature !== signature) {
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    cachedKeySignature = signature;
  }

  return cachedClient;
}

/**
 * Isolated non-persisted Supabase Auth client used solely for verifying
 * customer registration Email OTPs so it never overwrites the shop owner's
 * persisted /admin session on the same browser.
 */
export function getEphemeralAuthClient(): SupabaseClient {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  const signature = `${url}|${key}`;

  if (!cachedOtpClient || cachedOtpKeySignature !== signature) {
    cachedOtpClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    cachedOtpKeySignature = signature;
  }

  return cachedOtpClient;
}
