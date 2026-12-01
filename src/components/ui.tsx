import { useState, type ReactNode } from 'react';
import { PRIORITY, avatarColors, initial, type Priority } from '../lib/format';
import { errMsg } from '../lib/supabase';

const P: Record<string, string> = {
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-6"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 3v4M21 5h-4"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  paw: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
  box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
};
export function Icon({ name, size = 20, color = 'currentColor', sw = 1.8 }: { name: string; size?: number; color?: string; sw?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: P[name] ?? '' }} />;
}

export const PriBadge = ({ p }: { p: Priority }) => <span className={`b ${PRIORITY[p]?.cls ?? 'p4'}`}>{PRIORITY[p]?.short ?? p}</span>;
const STATUS = { unpaid: ['p1', 'ยังไม่จ่าย'], waiting: ['p2', 'รอยืนยันรับเงิน'], paid: ['ok', 'จ่ายแล้ว'] } as const;
export const StatusBadge = ({ s }: { s: keyof typeof STATUS }) => <span className={`b ${STATUS[s][0]}`}>{STATUS[s][1]}</span>;
export const Tag = ({ text, color, bg }: { text: string; color: string; bg: string }) => <span className="st" style={{ color, background: bg }}>{text}</span>;

export function Avatar({ id, name, size = 28 }: { id: string; name: string; size?: number }) {
  return <span className="av" title={name} style={{ ...avatarColors(id), width: size, height: size, fontSize: Math.round(size * 0.42) }}>{initial(name)}</span>;
}

export function Page({ title, sub, action, children }: { title: string; sub?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <>
      <header className="topbar">
        <div style={{ flex: '1 1 300px', minWidth: 0 }}><h1>{title}</h1>{sub && <p className="m" style={{ fontSize: 14, marginTop: 2 }}>{sub}</p>}</div>
        {action}
      </header>
      {children}
    </>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row"><h2 className="ttl grow">{title}</h2><button className="btn ghost sm" aria-label="ปิด" onClick={onClose}><Icon name="x" /></button></div>
        {children}
      </div>
    </div>
  );
}

export type Field = { key: string; label: string; type?: 'text' | 'number' | 'date' | 'select' | 'textarea'; options?: { value: string; label: string }[]; full?: boolean; required?: boolean; placeholder?: string };

/** Generic add/edit form in a modal. Returns cleaned values (numbers parsed, '' -> null). */
export function EntityForm({ title, fields, initial, onSubmit, onClose, onDelete }: {
  title: string; fields: Field[]; initial?: Record<string, any>; onClose: () => void;
  onSubmit: (v: Record<string, any>) => Promise<unknown>; onDelete?: () => Promise<unknown>;
}) {
  const [v, setV] = useState<Record<string, any>>(() => Object.fromEntries(fields.map((f) => [f.key, initial?.[f.key] ?? (f.type === 'select' ? f.options?.[0]?.value ?? '' : '')])));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const out: Record<string, any> = {};
    for (const f of fields) { const x = v[f.key]; out[f.key] = x === '' || x == null ? null : f.type === 'number' ? Number(x) : x; }
    try { await onSubmit(out); onClose(); } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={save} className="stack" style={{ gap: 14 }}>
        <div className="form-grid">
          {fields.map((f) => (
            <label key={f.key} className={`field${f.full || f.type === 'textarea' ? ' full' : ''}`}>{f.label}
              {f.type === 'select' ? (
                <select value={v[f.key] ?? ''} onChange={(e) => setV({ ...v, [f.key]: e.target.value })}>{f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
              ) : f.type === 'textarea' ? (
                <textarea value={v[f.key] ?? ''} placeholder={f.placeholder} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
              ) : (
                <input type={f.type ?? 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined} step={f.type === 'number' ? 'any' : undefined} required={f.required} placeholder={f.placeholder} value={v[f.key] ?? ''} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
              )}
            </label>
          ))}
        </div>
        {err && <p className="err">{err}</p>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          {onDelete && <button type="button" className="btn danger" style={{ marginRight: 'auto' }} disabled={busy} onClick={async () => { if (confirm('ลบรายการนี้ถาวร?')) { setBusy(true); try { await onDelete(); onClose(); } catch (ex) { setErr(errMsg(ex)); setBusy(false); } } }}>ลบ</button>}
          <button type="button" className="btn" onClick={onClose}>ยกเลิก</button>
          <button className="btn pr" disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึก'}</button>
        </div>
      </form>
    </Modal>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => onChange(!on)}><span /></button>;
}

export function Empty({ children }: { children: ReactNode }) { return <div className="empty">{children}</div>; }

/** Throw on Supabase error so callers can surface it. */
export function must<T>(r: { data: T; error: any }): T { if (r.error) throw r.error; return r.data; }
