import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { isBrowserSafeSupabaseKey } from './authUtils';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const keyCheck = isBrowserSafeSupabaseKey(supabaseAnonKey);

export const supabaseConfigError: string | null = !supabaseUrl
  ? 'VITE_SUPABASE_URL sozlanmagan.'
  : !keyCheck.ok
  ? keyCheck.reason || 'VITE_SUPABASE_ANON_KEY yaroqsiz.'
  : null;

export const isSupabaseConfigured = Boolean(supabaseUrl && keyCheck.ok);

/** Singleton Supabase client (publishable / anon public key only — never secret/service_role). */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      supabaseConfigError ||
        'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  }
  return supabase;
}
