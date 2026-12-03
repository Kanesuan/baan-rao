import { useEffect, useState } from 'react';
import { Icon, Modal } from './ui';
import { Mascot } from './Mascot';
import { canPrompt, inAppBrowser, iosNotSafari, isAndroid, isIOS, isMobile, isStandalone, onInstallChange, promptInstall } from '../lib/pwa';
import { markSeen, seen } from '../lib/prefs';

function useInstall() {
  const [, tick] = useState(0);
  useEffect(() => onInstallChange(() => tick((n) => n + 1)), []);
  return { installed: isStandalone(), prompt: canPrompt() };
}

/** Pictures of the buttons people need to look for. */
const ShareIcon = () => <span style={{ display: 'inline-flex', verticalAlign: 'middle', padding: '2px 6px', borderRadius: 8, background: '#E6EEFC', color: '#1F6FEB' }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12M7 8l5-5 5 5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg></span>;
const DotsIcon = () => <span style={{ display: 'inline-flex', verticalAlign: 'middle', padding: '2px 8px', borderRadius: 8, background: '#EEEDE8', fontWeight: 800, letterSpacing: 1 }}>⋮</span>;
const PlusBox = () => <span style={{ display: 'inline-flex', verticalAlign: 'middle', padding: '2px 6px', borderRadius: 8, background: '#EEEDE8' }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M12 8v8M8 12h8" /></svg></span>;

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {items.map((t, i) => (
        <li key={i} className="row" style={{ alignItems: 'flex-start', gap: 12, padding: 14, borderRadius: 14, background: 'var(--bg)' }}>
          <span style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--primary)', color: '#fff', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{i + 1}</span>
          <span style={{ fontSize: 17, lineHeight: 1.7 }}>{t}</span>
        </li>))}
    </ol>
  );
}

export function InstallGuide({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const url = window.location.origin + window.location.pathname;
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { /* ignore */ } };
  let body: React.ReactNode;
  if (inAppBrowser) {
    body = (<>
      <p style={{ fontSize: 17 }}>ตอนนี้เปิดอยู่ในแอป <b>{inAppBrowser}</b> ซึ่งเพิ่มไอคอนลงหน้าจอไม่ได้ ต้องเปิดใน{isIOS ? ' Safari' : ' Chrome'} ก่อน</p>
      <Steps items={[
        <>แตะปุ่ม <DotsIcon /> หรือ <ShareIcon /> ที่มุมจอ แล้วเลือก <b>"เปิดใน{isIOS ? 'เบราว์เซอร์ / Safari' : 'เบราว์เซอร์ / Chrome'}"</b></>,
        <>ถ้าไม่เจอ กดปุ่มด้านล่างเพื่อคัดลอกลิงก์ แล้วไปวางใน{isIOS ? ' Safari' : ' Chrome'}</>,
        <>เปิดเว็บแล้ว กดปุ่ม <b>"ติดตั้งบนหน้าจอ"</b> อีกครั้ง</>,
      ]} />
      <button className="btn pr lg" onClick={copy}><Icon name={copied ? 'check' : 'send'} size={20} />{copied ? 'คัดลอกลิงก์แล้ว' : 'คัดลอกลิงก์'}</button>
    </>);
  } else if (isIOS) {
    body = (<>
      {iosNotSafari && <p className="help" style={{ fontSize: 15 }}>ถ้าทำตามแล้วไม่เจอเมนู ให้เปิดเว็บนี้ใน <b>Safari</b> (เข็มทิศสีฟ้า) แล้วลองใหม่</p>}
      <Steps items={[
        <>แตะปุ่ม <b>แชร์</b> <ShareIcon /> {iosNotSafari ? 'ที่แถบด้านบนหรือล่าง' : 'ที่แถบด้านล่างของจอ (หรือแตะ ••• ก่อน ถ้าไม่เห็น)'}</>,
        <>เลื่อนลงมา แตะ <PlusBox /> <b>"เพิ่มไปยังหน้าจอโฮม"</b></>,
        <>แตะ <b>"เพิ่ม"</b> มุมขวาบน · จะมีไอคอน <b>บ้านเรา</b> อยู่บนหน้าจอ</>,
      ]} />
    </>);
  } else if (isAndroid) {
    body = <Steps items={[
      <>แตะปุ่ม <DotsIcon /> ที่มุมขวาบนของ Chrome</>,
      <>แตะ <b>"ติดตั้งแอป"</b> หรือ <b>"เพิ่มลงในหน้าจอหลัก"</b></>,
      <>แตะ <b>"ติดตั้ง"</b> · จะมีไอคอน <b>บ้านเรา</b> อยู่บนหน้าจอ</>,
    ]} />;
  } else {
    body = (<>
      <p style={{ fontSize: 17 }}>วิธีที่ง่ายที่สุดคือทำบน<b>โทรศัพท์</b> เปิดเว็บนี้ในโทรศัพท์ แล้วกดปุ่ม "ติดตั้งบนหน้าจอ"</p>
      <Steps items={[<>บนคอมพิวเตอร์ (Chrome / Edge): กดไอคอน <PlusBox /> ที่ช่องที่อยู่เว็บด้านขวา แล้วกด <b>"ติดตั้ง"</b></>]} />
    </>);
  }
  return (
    <Modal title="ติดตั้งบ้านเราบนหน้าจอ" onClose={onClose}>
      <div className="row" style={{ gap: 14 }}>
        <img src={`${import.meta.env.BASE_URL}apple-touch-icon.png`} alt="" width={64} height={64} style={{ borderRadius: 16, boxShadow: 'var(--shadow)', border: '1px solid var(--border)' }} />
        <p style={{ fontSize: 16 }}>ใช้ได้เหมือนแอปจริง เปิดเต็มจอ ไม่มีแถบเว็บ แตะไอคอนเดียวก็เข้าได้เลย</p>
      </div>
      {body}
      {isIOS && !inAppBrowser && <p className="sub" style={{ fontSize: 14 }}>ครั้งแรกที่เปิดจากไอคอน ต้องเข้าสู่ระบบอีกครั้ง: ใส่อีเมล แล้วพิมพ์<b>รหัส 6 ตัว</b>จากอีเมล (ไม่ต้องกดลิงก์)</p>}
      <button className="btn lg" onClick={onClose}>ปิด</button>
    </Modal>
  );
}

/** Button that installs directly where the browser allows, otherwise shows the step-by-step guide. */
export function InstallButton({ className = 'btn', label = 'ติดตั้งบนหน้าจอ' }: { className?: string; label?: string }) {
  const { installed, prompt } = useInstall();
  const [guide, setGuide] = useState(false);
  if (installed) return null;
  return (<>
    <button className={className} onClick={async () => { if (prompt) await promptInstall(); else setGuide(true); }}><Icon name="plus" size={20} />{label}</button>
    {guide && <InstallGuide onClose={() => setGuide(false)} />}
  </>);
}

/** Friendly banner on the home page, phones only, until installed or dismissed. */
export function InstallBanner() {
  const { installed } = useInstall();
  const [hidden, setHidden] = useState(() => seen('install_banner'));
  if (installed || hidden || !isMobile) return null;
  return (
    <section className="task" style={{ background: 'linear-gradient(135deg, #E2F0EB, #FDF3DC)', borderColor: '#BBD9CF', flexWrap: 'wrap', alignItems: 'center' }}>
      <Mascot mood="wave" size={64} />
      <div style={{ flex: '1 1 200px' }}>
        <b style={{ fontSize: 18 }}>ใส่บ้านเราไว้บนหน้าจอโทรศัพท์</b>
        <div className="m" style={{ fontSize: 15 }}>เปิดง่ายเหมือนแอป เต็มจอ ไม่ต้องพิมพ์เว็บอีก</div>
      </div>
      <div className="row" style={{ gap: 8, marginLeft: 'auto' }}>
        <button className="btn ghost sm" onClick={() => { markSeen('install_banner'); setHidden(true); }}>ไว้ทีหลัง</button>
        <InstallButton className="btn pr" label="ติดตั้งเลย" />
      </div>
    </section>
  );
}
