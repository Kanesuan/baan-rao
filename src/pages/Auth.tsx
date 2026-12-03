import { useEffect, useState } from 'react';
import { supabase, errMsg, SUPABASE_URL, SUPABASE_KEY, urlAuthError } from '../lib/supabase';
import { Icon, TextSizeControl } from '../components/ui';
import { Mascot, Say } from '../components/Mascot';
import { InstallButton } from '../components/Install';

const redirectTo = () => window.location.origin + window.location.pathname;
type Mode = 'login' | 'new' | 'forgot' | 'linksent' | 'confirm';

export function AuthPage() {
  const saved = (() => { try { return JSON.parse(localStorage.getItem('hm_login') || '{}') as { email?: string; mode?: Mode }; } catch { return {}; } })();
  const [mode, setModeRaw] = useState<Mode>(saved.mode === 'linksent' ? 'linksent' : saved.email ? 'login' : 'login');
  const [email, setEmail] = useState(saved.email ?? '');
  const [pin, setPin] = useState(''); const [pin2, setPin2] = useState(''); const [show, setShow] = useState(false);
  const [err, setErr] = useState(urlAuthError ?? '');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [providers, setProviders] = useState<Record<string, boolean>>({});
  useEffect(() => { fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } }).then((r) => r.json()).then((j) => setProviders(j.external ?? {})).catch(() => {}); }, []);
  const remember = (m: Mode) => { try { localStorage.setItem('hm_login', JSON.stringify({ email: email.trim(), mode: m })); } catch { /* ignore */ } };
  const setMode = (m: Mode) => { setModeRaw(m); setErr(''); setInfo(''); setPin(''); setPin2(''); remember(m); };
  const mail = email.trim().toLowerCase();
  const okMail = /^\S+@\S+\.\S+$/.test(mail);

  async function oauth(provider: 'google' | 'facebook') {
    setErr('');
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: redirectTo() } });
    if (error) setErr(errMsg(error));
  }
  async function login(e: React.FormEvent) {
    e.preventDefault(); if (!okMail) return setErr('ใส่อีเมลให้ถูกต้อง'); if (pin.length !== 6) return setErr('PIN ต้องเป็นตัวเลข 6 ตัว');
    setBusy(true); setErr(''); remember('login');
    const { error } = await supabase.auth.signInWithPassword({ email: mail, password: pin });
    setBusy(false);
    if (!error) return;
    if (/not confirmed/i.test(error.message)) setErr('ยังไม่ได้กดปุ่มยืนยันในอีเมล เปิดอีเมลจาก Supabase แล้วกดลิงก์ 1 ครั้งก่อน');
    else if (/invalid/i.test(error.message)) setErr('อีเมลหรือ PIN ไม่ถูกต้อง ถ้ายังไม่เคยตั้ง PIN หรือลืม PIN กดปุ่ม "ลืม PIN / ยังไม่มี PIN" ด้านล่าง');
    else if (/rate|many/i.test(error.message)) setErr('ลองผิดหลายครั้งเกินไป รอสักครู่แล้วลองใหม่');
    else setErr(errMsg(error));
  }
  async function signup(e: React.FormEvent) {
    e.preventDefault(); if (!okMail) return setErr('ใส่อีเมลให้ถูกต้อง');
    if (pin.length !== 6) return setErr('PIN ต้องเป็นตัวเลข 6 ตัว'); if (pin !== pin2) return setErr('PIN ทั้งสองช่องไม่ตรงกัน ลองพิมพ์ใหม่');
    if (/^(\d)\1{5}$/.test(pin) || pin === '123456' || pin === '654321') return setErr('PIN นี้เดาง่ายเกินไป ลองตัวเลขอื่น');
    setBusy(true); setErr(''); remember('login');
    const { data, error } = await supabase.auth.signUp({ email: mail, password: pin, options: { emailRedirectTo: redirectTo(), data: { has_pin: true } } });
    setBusy(false);
    if (error) return setErr(/registered|exists/i.test(error.message) ? 'อีเมลนี้เคยใช้แล้ว กด "เคยใช้แล้ว" แล้วใส่ PIN หรือกด "ลืม PIN / ยังไม่มี PIN"' : /password/i.test(error.message) ? 'PIN นี้ใช้ไม่ได้ ลองตัวเลขอื่น' : errMsg(error));
    if (data.session) return; // signed in straight away
    if (data.user && (data.user.identities?.length ?? 0) === 0) return setErr('อีเมลนี้เคยใช้แล้ว กด "เคยใช้แล้ว" แล้วใส่ PIN หรือกด "ลืม PIN / ยังไม่มี PIN"');
    setModeRaw('confirm'); remember('login');
  }
  async function sendLink(e: React.FormEvent) {
    e.preventDefault(); if (!okMail) return setErr('ใส่อีเมลให้ถูกต้อง');
    setBusy(true); setErr('');
    try { localStorage.setItem('hm_reset_pin', '1'); } catch { /* ignore */ }
    const { error } = await supabase.auth.signInWithOtp({ email: mail, options: { emailRedirectTo: redirectTo(), shouldCreateUser: false } });
    setBusy(false);
    if (error) return setErr(/rate|seconds/i.test(error.message) ? 'เพิ่งส่งอีเมลไปเมื่อสักครู่ รอประมาณ 1 นาทีแล้วลองใหม่' : /not found|signups not allowed/i.test(error.message) ? 'ไม่พบอีเมลนี้ ถ้าเพิ่งเคยใช้ครั้งแรก กด "ใช้ครั้งแรก"' : errMsg(error));
    setModeRaw('linksent'); remember('linksent');
  }
  const social = providers.google || providers.facebook;
  const pinInput = (v: string, set: (x: string) => void, label: string, auto?: string) => (
    <label className="field">{label}
      <div style={{ position: 'relative' }}>
        <input type={show ? 'text' : 'password'} inputMode="numeric" pattern="[0-9]*" autoComplete={auto} maxLength={6} placeholder="• • • • • •" value={v}
          onChange={(e) => set(e.target.value.replace(/\D/g, '').slice(0, 6))} style={{ letterSpacing: 12, fontSize: 26, fontWeight: 700, textAlign: 'center', minHeight: 64, paddingRight: 70 }} />
        <button type="button" className="btn sm ghost" style={{ position: 'absolute', right: 6, top: 12 }} onClick={() => setShow(!show)}>{show ? 'ซ่อน' : 'แสดง'}</button>
      </div>
    </label>
  );
  const emailInput = <label className="field">อีเมล<input type="email" required autoComplete="email" autoCapitalize="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="เช่น somchai@gmail.com" /></label>;

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexWrap: 'wrap', background: 'var(--bg)' }}>
      <section className="auth-hero" style={{ flex: '1 1 400px', background: 'linear-gradient(160deg, #1E5B4F 0%, #15443A 100%)', color: '#fff', padding: '40px 36px', display: 'flex', flexDirection: 'column', gap: 28, justifyContent: 'center', position: 'relative', overflow: 'hidden' }}>
        <div aria-hidden style={{ position: 'absolute', right: -60, bottom: -60, width: 260, height: 260, borderRadius: '50%', background: 'rgba(242,180,65,.14)' }} />
        <div className="row" style={{ gap: 14 }}>
          <span style={{ background: '#FBF7EF', borderRadius: 26, padding: 6, display: 'inline-flex' }}><Mascot mood="wave" size={78} /></span>
          <div><b style={{ fontSize: 30, fontFamily: 'var(--font-display)' }}>บ้านเรา</b><div style={{ color: '#CFE3DD', fontSize: 16 }}>สมุดบ้านของทุกคนในครอบครัว</div></div>
        </div>
        <h1 className="auth-hide" style={{ fontSize: 'clamp(30px,4.6vw,42px)', lineHeight: 1.3, maxWidth: 520 }}>เรื่องบ้าน เรื่องเงิน<br />จดไว้ที่เดียว ทุกคนเห็นตรงกัน</h1>
        <ul className="auth-hide" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 14, fontSize: 17 }}>
          <li className="row"><Icon name="wallet" color="#F2B441" size={26} />จดค่าใช้จ่าย หารเงิน รู้ว่าใครจ่ายแล้ว</li>
          <li className="row"><Icon name="bell" color="#F2B441" size={26} />เตือนนัดล้างแอร์ ฉีดวัคซีนน้องหมา</li>
          <li className="row"><Icon name="trend" color="#F2B441" size={26} />ดูว่าเงินเก็บจะเหลือเท่าไรในปีหน้า</li>
        </ul>
      </section>
      <section className="auth-form" style={{ flex: '1 1 420px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 16px' }}>
        <div className="card stack" style={{ width: '100%', maxWidth: 460, padding: 24, borderRadius: 24, gap: 18 }}>
          <div className="row wrap" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 26 }}>เข้าสู่ระบบ</h2><TextSizeControl compact /></div>
          {(mode === 'login' || mode === 'new') && (
            <div className="choices" style={{ gridTemplateColumns: '1fr 1fr' }} role="radiogroup" aria-label="เคยใช้หรือยัง">
              <button type="button" role="radio" aria-checked={mode === 'login'} className="choice" style={{ alignItems: 'center', textAlign: 'center' }} onClick={() => setMode('login')}>เคยใช้แล้ว<small>ใส่อีเมล + PIN</small></button>
              <button type="button" role="radio" aria-checked={mode === 'new'} className="choice" style={{ alignItems: 'center', textAlign: 'center' }} onClick={() => setMode('new')}>ใช้ครั้งแรก<small>ตั้ง PIN ของตัวเอง</small></button>
            </div>
          )}
          {mode === 'login' && (
            <form onSubmit={login} className="stack" style={{ gap: 14 }}>
              {emailInput}
              {pinInput(pin, setPin, 'PIN 6 ตัว', 'current-password')}
              <button className="btn pr lg" disabled={busy}>{busy ? 'กำลังเข้า…' : 'เข้าสู่ระบบ'}</button>
              <button type="button" className="btn" onClick={() => setMode('forgot')}>ลืม PIN / ยังไม่มี PIN</button>
            </form>
          )}
          {mode === 'new' && (
            <form onSubmit={signup} className="stack" style={{ gap: 14 }}>
              {emailInput}
              {pinInput(pin, setPin, 'ตั้ง PIN ตัวเลข 6 ตัว (ไว้ใช้เข้าทุกครั้ง)', 'new-password')}
              {pinInput(pin2, setPin2, 'พิมพ์ PIN อีกครั้ง', 'new-password')}
              <p className="sub" style={{ fontSize: 14 }}>เลือกตัวเลขที่จำง่ายแต่คนอื่นเดายาก เช่น ไม่ใช่วันเกิด และไม่ใช่ 123456</p>
              <button className="btn pr lg" disabled={busy}>{busy ? 'กำลังสร้าง…' : 'สร้างบัญชี'}</button>
            </form>
          )}
          {mode === 'forgot' && (
            <form onSubmit={sendLink} className="stack" style={{ gap: 14 }}>
              <Say mood="think" size={64}><span style={{ fontSize: 16 }}>ไม่เป็นไรครับ ใส่อีเมล แล้วผมจะส่ง<b>ลิงก์</b>ไปให้ กดลิงก์แล้วตั้ง PIN ใหม่ได้เลย</span></Say>
              {emailInput}
              <button className="btn pr lg" disabled={busy}><Icon name="send" size={20} />{busy ? 'กำลังส่ง…' : 'ส่งลิงก์ไปที่อีเมล'}</button>
              <button type="button" className="btn" onClick={() => setMode('login')}><Icon name="left" size={18} />กลับ</button>
            </form>
          )}
          {mode === 'linksent' && (
            <div className="stack" style={{ gap: 14 }}>
              <Say mood="cheer" size={64}><span style={{ fontSize: 16 }}>ส่งลิงก์ไปที่ <b>{email}</b> แล้ว!</span></Say>
              <ol style={{ margin: 0, paddingLeft: 22, fontSize: 17, lineHeight: 1.8 }}>
                <li>เปิดแอปอีเมล (ไม่เจอ ลองดูใน "จดหมายขยะ")</li>
                <li>กดลิงก์ในอีเมล</li>
                <li>ระบบจะให้ตั้ง PIN ใหม่ 6 ตัว</li>
              </ol>
              <p className="sub" style={{ fontSize: 14 }}>ถ้าลิงก์ไปเปิดใน Safari/Chrome แทนแอป ไม่เป็นไร ตั้ง PIN ที่นั่นได้เลย แล้วกลับมาเข้าในแอปด้วยอีเมล + PIN ใหม่</p>
              <button type="button" className="btn" onClick={() => setMode('login')}>ตั้ง PIN แล้ว กลับไปเข้าสู่ระบบ</button>
            </div>
          )}
          {mode === 'confirm' && (
            <div className="stack" style={{ gap: 14 }}>
              <Say mood="cheer" size={64}><span style={{ fontSize: 16 }}>เกือบเสร็จแล้ว! ส่งอีเมลยืนยันไปที่ <b>{email}</b></span></Say>
              <ol style={{ margin: 0, paddingLeft: 22, fontSize: 17, lineHeight: 1.8 }}>
                <li>เปิดอีเมล แล้วกดลิงก์ยืนยัน <b>ครั้งเดียว</b></li>
                <li>กลับมาที่นี่ กด "เคยใช้แล้ว" แล้วใส่อีเมล + PIN</li>
              </ol>
              <button type="button" className="btn pr lg" onClick={() => setMode('login')}>ยืนยันแล้ว ไปเข้าสู่ระบบ</button>
            </div>
          )}
          {social && (mode === 'login' || mode === 'new') && (<>
            <div className="row sub"><span style={{ flex: 1, height: 1, background: 'var(--border)' }} />หรือ<span style={{ flex: 1, height: 1, background: 'var(--border)' }} /></div>
            {providers.google && <button className="btn lg" onClick={() => oauth('google')}><span style={{ width: 24, height: 24, borderRadius: '50%', background: '#EA4335', color: '#fff', fontWeight: 700, fontSize: 14, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>G</span>เข้าด้วยบัญชี Google</button>}
            {providers.facebook && <button className="btn lg" style={{ background: '#1877F2', borderColor: '#1877F2', color: '#fff' }} onClick={() => oauth('facebook')}><span style={{ width: 24, height: 24, borderRadius: '50%', background: '#fff', color: '#1877F2', fontWeight: 700, fontSize: 14, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>f</span>เข้าด้วย Facebook</button>}
          </>)}
          {info && <p className="help">{info}</p>}
          {err && <p className="err" role="alert">{err}</p>}
          <div className="row wrap" style={{ justifyContent: 'center', borderTop: '1px solid var(--border)', paddingTop: 14 }}><InstallButton className="btn ghost" label="ติดตั้งบ้านเราบนหน้าจอโทรศัพท์" /></div>
        </div>
      </section>
    </div>
  );
}
