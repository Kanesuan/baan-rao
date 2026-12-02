import { useEffect, useState } from 'react';
import { supabase, errMsg, SUPABASE_URL, SUPABASE_KEY, urlAuthError } from '../lib/supabase';
import { Icon } from '../components/ui';

const redirectTo = () => window.location.origin + window.location.pathname;

export function AuthPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState(urlAuthError ?? '');
  const [busy, setBusy] = useState(false);
  const [providers, setProviders] = useState<Record<string, boolean>>({});
  useEffect(() => { fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } }).then((r) => r.json()).then((j) => setProviders(j.external ?? {})).catch(() => {}); }, []);

  async function oauth(provider: 'google' | 'facebook') {
    setErr('');
    if (!providers[provider]) { setErr(`ยังไม่ได้เปิดการเข้าสู่ระบบด้วย ${provider === 'google' ? 'Google' : 'Facebook'} · ใช้อีเมลไปก่อนได้`); return; }
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: redirectTo() } });
    if (error) setErr(error.message.includes('not enabled') ? `ยังไม่ได้เปิดการเข้าสู่ระบบด้วย ${provider === 'google' ? 'Google' : 'Facebook'} ในระบบ ใช้อีเมลไปก่อนได้` : errMsg(error));
  }
  async function magic(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirectTo() } });
    setBusy(false);
    if (error) setErr(errMsg(error)); else setSent(true);
  }
  const [code, setCode] = useState('');
  async function verify(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setErr(error.message.toLowerCase().includes('expired') || error.message.toLowerCase().includes('invalid') ? 'รหัสไม่ถูกต้องหรือหมดอายุ ลองขอใหม่' : errMsg(error));
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexWrap: 'wrap', background: 'var(--bg)' }}>
      <section style={{ flex: '1 1 420px', background: 'var(--primary)', color: '#fff', padding: '48px 40px', display: 'flex', flexDirection: 'column', gap: 32, justifyContent: 'space-between' }}>
        <div className="row"><span style={{ width: 44, height: 44, borderRadius: 12, background: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="home" color="#1E5B4F" size={24} sw={2} /></span><b style={{ fontSize: 24 }}>บ้านเรา</b></div>
        <div style={{ maxWidth: 520 }}>
          <h1 style={{ fontSize: 'clamp(32px,5vw,46px)', lineHeight: 1.25, marginBottom: 16 }}>จัดการบ้านทั้งหลัง<br />ในที่เดียว</h1>
          <p style={{ fontSize: 17, lineHeight: 1.6, color: '#CFE3DD' }}>ค่าใช้จ่าย หารเงิน งานบ้าน บำรุงรักษา สัตว์เลี้ยง และแผนในอนาคต ทุกคนในบ้านเห็นข้อมูลชุดเดียวกัน</p>
        </div>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 15 }}>
          <li className="row"><Icon name="wallet" color="#fff" />หารค่าใช้จ่าย พร้อมระบบยืนยันรับเงิน</li>
          <li className="row"><Icon name="calendar" color="#fff" />ปฏิทินแยกสีตามหมวด เข้ม–อ่อนตามความสำคัญ</li>
          <li className="row"><Icon name="trend" color="#fff" />คาดการณ์เงินเก็บของตัวเอง 12 เดือน</li>
        </ul>
      </section>
      <section style={{ flex: '1 1 420px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 20px' }}>
        <div className="card stack" style={{ width: '100%', maxWidth: 440, padding: 32, borderRadius: 20, gap: 14 }}>
          <h2 style={{ fontSize: 26 }}>เข้าสู่ระบบ</h2>
          <button className="btn" style={{ minHeight: 50 }} onClick={() => oauth('google')}><span style={{ width: 22, height: 22, borderRadius: '50%', background: '#EA4335', color: '#fff', fontWeight: 700, fontSize: 13, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>G</span>ดำเนินการต่อด้วย Google</button>
          <button className="btn" style={{ minHeight: 50, background: '#1877F2', borderColor: '#1877F2', color: '#fff' }} onClick={() => oauth('facebook')}><span style={{ width: 22, height: 22, borderRadius: '50%', background: '#fff', color: '#1877F2', fontWeight: 700, fontSize: 13, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>f</span>ดำเนินการต่อด้วย Facebook</button>
          <div className="row sub"><span style={{ flex: 1, height: 1, background: 'var(--border)' }} />หรือใช้อีเมล<span style={{ flex: 1, height: 1, background: 'var(--border)' }} /></div>
          {sent ? (
            <div className="stack" style={{ gap: 10 }}>
              <div style={{ background: 'var(--primary-soft)', color: 'var(--primary)', borderRadius: 12, padding: 14, fontSize: 14 }}>ส่งอีเมลไปที่ <b>{email}</b> แล้ว กดปุ่ม/ลิงก์ "Sign in" ในอีเมล หรือกรอกรหัสจากอีเมลด้านล่าง (ใช้ได้ครั้งเดียว ภายใน 1 ชั่วโมง)</div>
              <form onSubmit={verify} className="row">
                <input aria-label="รหัสจากอีเมล" inputMode="numeric" autoComplete="one-time-code" placeholder="รหัสจากอีเมล" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 10))} style={{ letterSpacing: 4, fontSize: 18, fontWeight: 700 }} />
                <button className="btn pr" style={{ minHeight: 44 }} disabled={busy || code.length < 6}>เข้าสู่ระบบ</button>
              </form>
              <button type="button" className="btn ghost sm" onClick={() => { setSent(false); setCode(''); }}>ส่งใหม่ / เปลี่ยนอีเมล</button>
            </div>
          ) : (
            <form onSubmit={magic} className="stack" style={{ gap: 10 }}>
              <label className="field">อีเมล<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>
              <button className="btn pr" style={{ minHeight: 46 }} disabled={busy}>{busy ? 'กำลังส่ง…' : 'ส่งลิงก์/รหัสเข้าสู่ระบบทางอีเมล'}</button>
            </form>
          )}
          {err && <p className="err">{err}</p>}
          <p className="sub" style={{ textAlign: 'center' }}>ไม่ต้องตั้งรหัสผ่าน · การเข้าสู่ระบบถือว่ายอมรับเงื่อนไขการใช้งาน</p>
        </div>
      </section>
    </div>
  );
}
