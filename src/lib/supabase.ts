import { createClient } from '@supabase/supabase-js';

// The publishable key is meant to ship in browser code; every table is protected by RLS.
const url = import.meta.env.VITE_SUPABASE_URL ?? 'https://uhexfcszwjsbziuqrlwt.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_UsiP2Ri_tlD_uBsdfDbjbQ_1-noN3vs';

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
});

export function errMsg(e: unknown): string {
  if (!e) return '';
  if (typeof e === 'string') return e;
  const m = (e as { message?: string }).message;
  return m ?? 'เกิดข้อผิดพลาด';
}
