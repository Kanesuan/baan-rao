import { useEffect, useState } from 'react';
import { supabase, errMsg, SUPABASE_URL, SUPABASE_KEY, urlAuthError } from '../lib/supabase';
import { Icon, TextSizeControl } from '../components/ui';
import { Mascot, Say } from '../components/Mascot';
import { InstallButton } from '../components/Install';

const redirectTo = () => window.location.origin + window.location.pathname;

function Step({ n, on, done, children }: { n: number; on: boolean; done?: boolean; children: React.ReactNode }) {
  return (
    <div className="row" style={{ gap: 10, opacity: on || done ? 1 : 0.45 }}>
      <span style={{ width: 34, height: 34, borderRadius: '50%', flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, background: done ? 'var(--ok)' : on ? 'var(--primary)' : '#E4DDD0', color: done || on ? '#fff' : 'var(--muted)' }}>{done ? <Icon name="check" size={18} sw={3} /> : n}</span>
      <span style={{ fontWeight: on ? 700 : 500, fontSize: 16 }}>{children}</span>
    </div>
  );
}

export function AuthPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState(urlAuthError ?? '');
  const [busy, setBusy] = useState(false);
  const [providers, setProviders] = useState<Record<string, boolean>>({});
  useEffect(() => { fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } }).then((r) => r.json()).then((j) => setProviders(j.external ?? {})).catch(() => {}); }, []);

  async function oauth(provider: 'google' | 'facebook') {
    setErr('');
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: redirectTo() } });
    if (error) setErr(errMsg(error));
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
    if (error) setErr(/expired|invalid/i.test(error.message) ? 'รหัสไม่ถูกต้องหรือหมดอายุแล้ว กด "ส่งอีเมลใหม่" แล้วลองอีกครั้ง' : errMsg(error));
  }
  const social = providers.google || providers.facebook;

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexWrap: 'wrap', background: 'var(--bg)' }}>
      <section style={{ flex: '1 1 400px', background: 'linear-gradient(160deg, #1E5B4F 0%, #15443A 100%)', color: '#fff', padding: '40px 36px', display: 'flex', flexDirection: 'column', gap: 28, justifyContent: 'center', position: 'relative', overflow: 'hidden' }}>
        <div aria-hidden style={{ position: 'absolute', right: -60, bottom: -60, width: 260, height: 260, borderRadius: '50%', background: 'rgba(242,180,65,.14)' }} />
        <div className="row" style={{ gap: 14 }}>
          <span style={{ background: '#FBF7EF', borderRadius: 26, padding: 6, display: 'inline-flex' }}><Mascot mood="wave" size={78} /></span>
          <div><b style={{ fontSize: 30, fontFamily: 'var(--font-display)' }}>บ้านเรา</b><div style={{ color: '#CFE3DD', fontSize: 16 }}>สมุดบ้านของทุกคนในครอบครัว</div></div>
        </div>
        <h1 style={{ fontSize: 'clamp(30px,4.6vw,42px)', lineHeight: 1.3, maxWidth: 520 }}>เรื่องบ้าน เรื่องเงิน<br />จดไว้ที่เดียว ทุกคนเห็นตรงกัน</h1>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 14, fontSize: 17 }}>
          <li className="row"><Icon name="wallet" color="#F2B441" size={26} />จดค่าใช้จ่าย หารเงิน รู้ว่าใครจ่ายแล้ว</li>
          <li className="row"><Icon name="bell" color="#F2B441" size={26} />เตือนนัดล้างแอร์ ฉีดวัคซีนน้องหมา</li>
          <li className="row"><Icon name="trend" color="#F2B441" size={26} />ดูว่าเงินเก็บจะเหลือเท่าไรในปีหน้า</li>
        </ul>
      </section>
      <section style={{ flex: '1 1 420px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 16px' }}>
        <div className="card stack" style={{ width: '100%', maxWidth: 460, padding: 28, borderRadius: 24, gap: 18 }}>
          <div className="row wrap" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 26 }}>เข้าสู่ระบบ</h2><TextSizeControl compact /></div>
          <div className="stack" style={{ gap: 8 }}>
            <Step n={1} on={!sent} done={sent}>ใส่อีเมลของคุณ</Step>
            <Step n={2} on={sent}>เปิดอีเมล แล้วกดปุ่มในอีเมล หรือพิมพ์รหัส 6 ตัว</Step>
          </div>
          {sent ? (
            <div className="stack" style={{ gap: 14 }}>
              <Say mood="cheer" size={64}><span style={{ fontSize: 16 }}>ส่งอีเมลไปที่ <b>{email}</b> แล้ว! เปิดแอปอีเมลดูได้เลย (ถ้าไม่เจอ ลองดูในกล่อง "จดหมายขยะ")</span></Say>
              <form onSubmit={verify} className="stack" style={{ gap: 10 }}>
                <label className="field">รหัสจากอีเมล (ตัวเลข 6 ตัว)
                  <input inputMode="numeric" autoComplete="one-time-code" placeholder="• • • • • •" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 10))} style={{ letterSpacing: 10, fontSize: 26, fontWeight: 700, textAlign: 'center', minHeight: 64 }} />
                </label>
                <button className="btn pr lg" disabled={busy || code.length < 6}>{busy ? 'กำลังตรวจ…' : 'เข้าสู่ระบบ'}</button>
              </form>
              <button type="button" className="btn" onClick={() => { setSent(false); setCode(''); }}><Icon name="left" size={18} />ส่งอีเมลใหม่ / เปลี่ยนอีเมล</button>
            </div>
          ) : (
            <form onSubmit={magic} className="stack" style={{ gap: 12 }}>
              <label className="field">อีเมล<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="เช่น somchai@gmail.com" /></label>
              <button className="btn pr lg" disabled={busy}><Icon name="send" size={20} />{busy ? 'กำลังส่ง…' : 'ส่งอีเมลเข้าสู่ระบบ'}</button>
              <p className="sub" style={{ textAlign: 'center', fontSize: 14 }}>ไม่ต้องจำรหัสผ่าน เราจะส่งปุ่มเข้าสู่ระบบไปที่อีเมลให้ทุกครั้ง</p>
            </form>
          )}
          {social && !sent && (<>
            <div className="row sub"><span style={{ flex: 1, height: 1, background: 'var(--border)' }} />หรือ<span style={{ flex: 1, height: 1, background: 'var(--border)' }} /></div>
            {providers.google && <button className="btn lg" onClick={() => oauth('google')}><span style={{ width: 24, height: 24, borderRadius: '50%', background: '#EA4335', color: '#fff', fontWeight: 700, fontSize: 14, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>G</span>เข้าด้วยบัญชี Google</button>}
            {providers.facebook && <button className="btn lg" style={{ background: '#1877F2', borderColor: '#1877F2', color: '#fff' }} onClick={() => oauth('facebook')}><span style={{ width: 24, height: 24, borderRadius: '50%', background: '#fff', color: '#1877F2', fontWeight: 700, fontSize: 14, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>f</span>เข้าด้วย Facebook</button>}
          </>)}
          {err && <p className="err" role="alert">{err}</p>}
          <div className="row wrap" style={{ justifyContent: 'center', borderTop: '1px solid var(--border)', paddingTop: 14 }}><InstallButton className="btn ghost" label="ติดตั้งบ้านเราบนหน้าจอโทรศัพท์" /></div>
        </div>
      </section>
    </div>
  );
}
