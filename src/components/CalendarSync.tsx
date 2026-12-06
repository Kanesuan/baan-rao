import { useState } from 'react';
import { useHouse } from '../lib/house';
import { supabase, errMsg, SUPABASE_URL } from '../lib/supabase';
import { isAndroid, isIOS } from '../lib/pwa';
import { Icon, Modal } from './ui';
import { Mascot } from './Mascot';
import { useDialog } from './dialog';

/** Subscribe the house calendar in the phone's own calendar app (iPhone Calendar / Google Calendar) via a private .ics link. */
export function CalendarSyncButton() {
  const [open, setOpen] = useState(false);
  return (<>
    <button className="btn" onClick={() => setOpen(true)}><Icon name="phone" size={20} />เชื่อมกับปฏิทินในโทรศัพท์</button>
    {open && <CalendarSyncModal onClose={() => setOpen(false)} />}
  </>);
}

function CalendarSyncModal({ onClose }: { onClose: () => void }) {
  const { house, toast } = useHouse();
  const dialog = useDialog();
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function get(reset = false) {
    setBusy(true); setErr('');
    const { data, error } = await supabase.rpc('hm_cal_token', { p_house: house.id, p_reset: reset });
    setBusy(false);
    if (error) { setErr(errMsg(error)); return null; }
    setToken(data as string); return data as string;
  }
  const https = (t: string) => `${SUPABASE_URL}/functions/v1/hm-calendar/${t}.ics`;
  const webcal = (t: string) => https(t).replace(/^https:/, 'webcal:');
  async function go(kind: 'apple' | 'google' | 'copy') {
    const t = token ?? (await get()); if (!t) return;
    if (kind === 'apple') window.location.href = webcal(t);
    else if (kind === 'google') window.open(`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal(t))}`, '_blank');
    else { try { await navigator.clipboard.writeText(https(t)); toast('คัดลอกลิงก์แล้ว'); } catch { setErr('คัดลอกไม่ได้ ลองกดค้างที่ลิงก์ด้านล่างแล้วเลือก "คัดลอก"'); } }
  }
  async function reset() {
    if (!(await dialog.confirm({ title: 'สร้างลิงก์ใหม่?', message: 'ลิงก์เก่าจะใช้ไม่ได้ทันที ปฏิทินที่เคยเชื่อมไว้จะหยุดอัปเดต ต้องเชื่อมใหม่ด้วยลิงก์ใหม่', ok: 'สร้างลิงก์ใหม่', danger: true }))) return;
    if (await get(true)) toast('สร้างลิงก์ใหม่แล้ว เชื่อมปฏิทินใหม่อีกครั้งนะ');
  }
  const appleFirst = isIOS || !isAndroid;
  const appleBtn = <button key="a" className={`btn lg ${appleFirst ? 'pr' : ''}`} disabled={busy} onClick={() => go('apple')}><Icon name="calendar" size={22} />เพิ่มลงปฏิทิน iPhone / iPad / Mac</button>;
  const googleBtn = <button key="g" className={`btn lg ${!appleFirst ? 'pr' : ''}`} disabled={busy} onClick={() => go('google')}><Icon name="calendar" size={22} />เพิ่มลง Google Calendar (Android)</button>;
  return (
    <Modal title="เชื่อมกับปฏิทินในโทรศัพท์" onClose={onClose}>
      <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
        <Mascot mood="happy" size={64} />
        <p style={{ fontSize: 16 }}>นัดล้างแอร์ วันจ่ายค่าผ่อน วัคซีนน้องหมา จะไปขึ้นในแอปปฏิทินของโทรศัพท์เอง พร้อม<b>แจ้งเตือน 9 โมงเช้า</b>ของวันนั้น เพิ่มหรือแก้ในบ้านเรา ปฏิทินในโทรศัพท์ก็เปลี่ยนตาม</p>
      </div>
      <div className="stack" style={{ gap: 10 }}>{appleFirst ? [appleBtn, googleBtn] : [googleBtn, appleBtn]}</div>
      <details className="more">
        <summary><Icon name="help" size={18} />กดแล้วต้องทำอะไรต่อ?</summary>
        <div className="stack" style={{ gap: 10, fontSize: 16, lineHeight: 1.7, marginTop: 6 }}>
          <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg)' }}><b>iPhone:</b> จะมีหน้าต่างถามว่า "สมัครรับปฏิทิน" ให้กด <b>สมัครรับ</b> แล้วกด <b>เพิ่ม</b> (หรือ "เสร็จสิ้น") มุมขวาบน</div>
          <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg)' }}><b>Android:</b> จะเปิด Google Calendar ให้กด <b>เพิ่ม</b> ถ้าไม่ขึ้นในโทรศัพท์ เปิดแอป Google Calendar → เมนู ☰ → การตั้งค่า → แตะชื่อปฏิทิน "บ้านเรา" → เปิด <b>ซิงค์</b></div>
          <p className="sub" style={{ fontSize: 14 }}>iPhone อัปเดตประมาณทุก 1 ชั่วโมง ส่วน Google Calendar อาจช้ากว่านั้นได้ถึงครึ่งวัน (เป็นข้อจำกัดของ Google) แก้ไขรายการให้แก้ที่บ้านเรา ไม่ใช่ในปฏิทินโทรศัพท์</p>
        </div>
      </details>
      <div className="stack" style={{ gap: 8, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
        <p className="sub" style={{ fontSize: 14 }}>ลิงก์นี้เป็นของคุณคนเดียว (รวมรายจ่ายส่วนตัวของคุณด้วย) อย่าส่งต่อให้คนอื่น ถ้าเผลอส่งไป กด "สร้างลิงก์ใหม่"</p>
        {token && <code style={{ fontSize: 12, wordBreak: 'break-all', background: 'var(--bg)', padding: 8, borderRadius: 8 }}>{https(token)}</code>}
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn sm" disabled={busy} onClick={() => go('copy')}><Icon name="send" size={18} />คัดลอกลิงก์</button>
          {token && <button className="btn sm danger" disabled={busy} onClick={reset}>สร้างลิงก์ใหม่</button>}
        </div>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn lg" onClick={onClose}>ปิด</button>
    </Modal>
  );
}
