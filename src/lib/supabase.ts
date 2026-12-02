import { createClient } from '@supabase/supabase-js';

// The publishable key is meant to ship in browser code; every table is protected by RLS.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://uhexfcszwjsbziuqrlwt.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_UsiP2Ri_tlD_uBsdfDbjbQ_1-noN3vs';

// Implicit flow: the sign-in link carries the session itself, so it works even when the phone opens
// the email link in a different browser (e.g. Gmail's in-app browser) than the one that requested it.
// PKCE needs the same browser, which broke mobile sign-in.
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
});

/** Error Supabase put in the URL after a failed sign-in link (expired, already used, ...), read once at load. */
export const urlAuthError: string | null = (() => {
  const raw = window.location.hash.replace(/^#/, '') + '&' + window.location.search.replace(/^\?/, '');
  const p = new URLSearchParams(raw);
  const code = p.get('error_code') ?? p.get('error');
  if (!code) return null;
  if (code === 'otp_expired') return 'ลิงก์หมดอายุหรือถูกใช้ไปแล้ว ขอลิงก์ใหม่อีกครั้ง (ลิงก์ใช้ได้ครั้งเดียว)';
  return p.get('error_description')?.replace(/\+/g, ' ') ?? 'เข้าสู่ระบบไม่สำเร็จ ลองขอลิงก์ใหม่';
})();

export function errMsg(e: unknown): string {
  if (!e) return '';
  if (typeof e === 'string') return e;
  const m = (e as { message?: string }).message;
  return m ?? 'เกิดข้อผิดพลาด';
}
