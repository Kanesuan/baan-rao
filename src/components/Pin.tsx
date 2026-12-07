import { useState } from 'react';
import { celebrate } from '../lib/celebrate';
import type { Session } from '@supabase/supabase-js';
import { supabase, errMsg } from '../lib/supabase';
import { Icon, Modal } from './ui';
import { Mascot } from './Mascot';

function PinField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field">{label}
      <input type="password" inputMode="numeric" pattern="[0-9]*" autoComplete="new-password" maxLength={6} placeholder="• • • • • •" value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))} style={{ letterSpacing: 12, fontSize: 26, fontWeight: 700, textAlign: 'center', minHeight: 64 }} />
    </label>
  );
}

export function SetPinModal({ title = 'ตั้ง PIN สำหรับเข้าสู่ระบบ', intro, onDone, onSkip }: { title?: string; intro?: string; onDone: () => void; onSkip?: () => void }) {
  const [a, setA] = useState(''); const [b, setB] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function save(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (a.length !== 6) return setErr('PIN ต้องเป็นตัวเลข 6 ตัว');
    if (a !== b) return setErr('PIN ทั้งสองช่องไม่ตรงกัน');
    if (/^(\d)\1{5}$/.test(a) || a === '123456' || a === '654321') return setErr('PIN นี้เดาง่ายเกินไป ลองตัวเลขอื่น');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: a, data: { has_pin: true } });
    setBusy(false);
    if (error && !/same/i.test(error.message)) return setErr(/reauth/i.test(error.message) ? 'ต้องเข้าสู่ระบบใหม่ก่อนเปลี่ยน PIN: ออกจากระบบ แล้วกด "ลืม PIN"' : errMsg(error));
    try { localStorage.removeItem('hm_reset_pin'); } catch { /* ignore */ }
    celebrate();
    onDone();
  }
  return (
    <Modal title={title} onClose={onSkip ?? onDone}>
      <form onSubmit={save} className="stack" style={{ gap: 14 }}>
        <div className="row" style={{ gap: 12 }}><Mascot mood="happy" size={64} /><p style={{ fontSize: 16 }}>{intro ?? 'ครั้งต่อไปเข้าได้ง่ายๆ แค่ใส่อีเมล + PIN 6 ตัวนี้ ไม่ต้องรออีเมลอีก'}</p></div>
        <PinField label="PIN ใหม่ (ตัวเลข 6 ตัว)" value={a} onChange={setA} />
        <PinField label="พิมพ์ PIN อีกครั้ง" value={b} onChange={setB} />
        <p className="sub" style={{ fontSize: 14 }}>เลือกตัวเลขที่จำง่ายแต่คนอื่นเดายาก และอย่าบอกใคร</p>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn pr lg" disabled={busy}><Icon name="check" size={22} sw={2.6} />{busy ? 'กำลังบันทึก…' : 'บันทึก PIN'}</button>
        {onSkip && <button type="button" className="btn ghost" onClick={onSkip}>ไว้ทีหลัง</button>}
      </form>
    </Modal>
  );
}

/** Ask signed-in people without a PIN (old email-link accounts, or after "ลืม PIN") to set one. */
export function PinGate({ session }: { session: Session }) {
  const needs = () => { try { return localStorage.getItem('hm_reset_pin') === '1' || (session.user.user_metadata?.has_pin !== true && sessionStorage.getItem('hm_pin_skip') !== '1'); } catch { return false; } };
  const [open, setOpen] = useState(needs);
  const [done, setDone] = useState(false);
  if (done) return <div className="toast" role="status">ตั้ง PIN เรียบร้อย! ครั้งหน้าใช้อีเมล + PIN เข้าได้เลย</div>;
  if (!open || session.user.app_metadata?.provider !== 'email') return null;
  return <SetPinModal onDone={() => { setOpen(false); setDone(true); window.setTimeout(() => setDone(false), 4000); }}
    onSkip={() => { try { sessionStorage.setItem('hm_pin_skip', '1'); localStorage.removeItem('hm_reset_pin'); } catch { /* ignore */ } setOpen(false); }} />;
}

export function ChangePinButton({ className = 'btn' }: { className?: string }) {
  const [open, setOpen] = useState(false); const [ok, setOk] = useState(false);
  return (<>
    <button className={className} onClick={() => setOpen(true)}><Icon name="lock" size={20} />{ok ? 'เปลี่ยน PIN แล้ว' : 'เปลี่ยน PIN'}</button>
    {open && <SetPinModal title="เปลี่ยน PIN" intro="ตั้ง PIN ใหม่ 6 ตัว ใช้คู่กับอีเมลเวลาเข้าสู่ระบบ" onDone={() => { setOpen(false); setOk(true); }} onSkip={() => setOpen(false)} />}
  </>);
}
