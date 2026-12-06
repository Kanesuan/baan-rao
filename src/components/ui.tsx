import { useEffect, useState, type ReactNode } from 'react';
import { PRIORITY, avatarColors, initial, shade, type Priority } from '../lib/format';
import { errMsg } from '../lib/supabase';
import { TEXT_SIZES, applyTextSize, getTextSize, markSeen, seen, type TextSize } from '../lib/prefs';
import { Mascot, type Mood } from './Mascot';
import { useDialog } from './dialog';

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
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', check: '<path d="M20 6 9 17l-5-5"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>', trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  text: '<path d="M4 20 9 6l5 14M5.8 15h6.4M15 20l3.5-9 3.5 9M16 17.5h5"/>',
  bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>', drop: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
  wifi: '<path d="M5 13a10 10 0 0 1 14 0M8.5 16.5a5 5 0 0 1 7 0M2 9.5a15 15 0 0 1 20 0M12 20h.01"/>', cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>', dots: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  hourglass: '<path d="M5 22h14M5 2h14M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2"/>',
  send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>', swap: '<path d="M16 3l4 4-4 4"/><path d="M20 7H8"/><path d="M8 21l-4-4 4-4"/><path d="M4 17h12"/>', bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
};
export function Icon({ name, size = 22, color = 'currentColor', sw = 2 }: { name: string; size?: number; color?: string; sw?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: P[name] ?? '' }} />;
}
/** Icon in a soft coloured square — used on tiles, tasks and choices. */
export function IconBox({ name, color = '#1E5B4F', size = 52 }: { name: string; color?: string; size?: number }) {
  return <span className="ic" style={{ width: size, height: size, background: shade(color, 0.14), color }}><Icon name={name} size={Math.round(size * 0.5)} /></span>;
}

export const PriBadge = ({ p }: { p: Priority }) => <span className={`b ${PRIORITY[p]?.cls ?? 'p4'}`}>{PRIORITY[p]?.short ?? p}</span>;
const STATUS = {
  unpaid: ['p1', 'ยังไม่จ่าย', 'clock'],
  waiting: ['p2', 'รอคนรับเงินยืนยัน', 'hourglass'],
  paid: ['ok', 'จ่ายครบแล้ว', 'check'],
} as const;
export const StatusBadge = ({ s }: { s: keyof typeof STATUS }) => <span className={`b noDot ${STATUS[s][0]}`}><Icon name={STATUS[s][2]} size={14} sw={2.4} />{STATUS[s][1]}</span>;
export const Tag = ({ text, color, bg }: { text: string; color: string; bg: string }) => <span className="st" style={{ color, background: bg }}>{text}</span>;

export function Avatar({ id, name, size = 32 }: { id: string; name: string; size?: number }) {
  return <span className="av" title={name} style={{ ...avatarColors(id), width: size, height: size, fontSize: Math.round(size * 0.44) }}>{initial(name)}</span>;
}

export function TextSizeControl({ compact = false }: { compact?: boolean }) {
  const [k, setK] = useState<TextSize>(getTextSize());
  return (
    <div className="seg" role="group" aria-label="ขนาดตัวอักษร">
      {TEXT_SIZES.map((t, i) => <button key={t.key} type="button" aria-pressed={k === t.key} onClick={() => { applyTextSize(t.key); setK(t.key); }} title={`ตัวอักษร${t.label}`} style={{ fontSize: 14 + i * 3, padding: compact ? '6px 12px' : undefined }}>ก{compact ? '' : ` ${t.label}`}</button>)}
    </div>
  );
}

/** Page header with a plain "what is this page for" explanation that shows until dismissed. */
export function Page({ title, sub, action, help, helpKey, children }: { title: string; sub?: string; action?: ReactNode; help?: ReactNode; helpKey?: string; children: ReactNode }) {
  const key = helpKey ?? title;
  const [showHelp, setShowHelp] = useState(() => !!help && !seen('help_' + key));
  return (
    <>
      <header className="topbar">
        <div style={{ flex: '1 1 260px', minWidth: 0 }}><h1>{title}</h1>{sub && <p className="m" style={{ fontSize: 16, marginTop: 2 }}>{sub}</p>}</div>
        {help && !showHelp && <button className="btn ghost sm" onClick={() => { setShowHelp(true); markSeen('help_' + key, false); }}><Icon name="help" size={20} />หน้านี้ใช้ยังไง</button>}
        {action}
      </header>
      {help && showHelp && (
        <div className="help" role="note">
          <Mascot mood="wave" size={64} />
          <div className="grow stack" style={{ gap: 8 }}>
            <b style={{ fontSize: 16 }}>หน้านี้ใช้ทำอะไร?</b>
            <div style={{ fontSize: 15, lineHeight: 1.65 }}>{help}</div>
            <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => { setShowHelp(false); markSeen('help_' + key); }}><Icon name="check" size={18} />เข้าใจแล้ว</button>
          </div>
        </div>
      )}
      {children}
    </>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={wide ? { maxWidth: 680 } : undefined}>
        <div className="row"><h2 className="ttl grow" style={{ fontSize: 22 }}>{title}</h2><button className="btn icon-btn" aria-label="ปิด" onClick={onClose}><Icon name="x" /></button></div>
        {children}
      </div>
    </div>
  );
}

/** Big tappable alternatives (instead of a dropdown). */
export function Choices<T extends string>({ value, onChange, options, label, columns }: { value: T; onChange: (v: T) => void; label?: string; columns?: number; options: { value: T; label: string; desc?: string; icon?: string; color?: string }[] }) {
  return (
    <div role="radiogroup" aria-label={label} className="choices" style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0,1fr))` } : undefined}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className="choice" onClick={() => onChange(o.value)}>
          {o.icon && <IconBox name={o.icon} color={o.color} size={40} />}
          {!o.icon && o.color && <span style={{ width: 28, height: 8, borderRadius: 99, background: o.color }} />}
          {o.label}{o.desc && <small>{o.desc}</small>}
        </button>
      ))}
    </div>
  );
}
export const PRIORITY_CHOICES = (Object.keys(PRIORITY) as Priority[]).map((k) => ({ value: k, label: PRIORITY[k].label, desc: PRIORITY[k].desc, color: ['#C2392F', '#D58A12', '#2F6FDE', '#A9A39A'][Number(k[1]) - 1] }));

export type Field = { key: string; label: string; type?: 'text' | 'number' | 'date' | 'select' | 'textarea' | 'priority' | 'tel'; options?: { value: string; label: string }[]; full?: boolean; required?: boolean; placeholder?: string; hint?: string; more?: boolean };

/** Generic add/edit form. Rare fields go under "ตัวเลือกเพิ่มเติม" so the first screen stays short. */
export function EntityForm({ title, fields, initial, onSubmit, onClose, onDelete, deleteLabel = 'ลบรายการนี้' }: {
  title: string; fields: Field[]; initial?: Record<string, any>; onClose: () => void;
  onSubmit: (v: Record<string, any>) => Promise<unknown>; onDelete?: () => Promise<unknown>; deleteLabel?: string;
}) {
  const dialog = useDialog();
  const [v, setV] = useState<Record<string, any>>(() => Object.fromEntries(fields.map((f) => [f.key, initial?.[f.key] ?? (f.type === 'select' ? f.options?.[0]?.value ?? '' : f.type === 'priority' ? 'P2' : '')])));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const out: Record<string, any> = {};
    for (const f of fields) { const x = v[f.key]; out[f.key] = x === '' || x == null ? null : f.type === 'number' ? Number(x) : x; }
    try { await onSubmit(out); onClose(); } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  }
  const input = (f: Field) => (
    <label key={f.key} className={`field${f.full || f.type === 'textarea' || f.type === 'priority' ? ' full' : ''}`}>
      <span>{f.label}{f.required && <span style={{ color: 'var(--danger)' }}> *</span>}</span>
      {f.type === 'select' ? (
        <select value={v[f.key] ?? ''} onChange={(e) => setV({ ...v, [f.key]: e.target.value })}>{f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
      ) : f.type === 'priority' ? (
        <Choices value={v[f.key] || 'P2'} onChange={(x) => setV({ ...v, [f.key]: x })} options={PRIORITY_CHOICES} label={f.label} />
      ) : f.type === 'textarea' ? (
        <textarea value={v[f.key] ?? ''} placeholder={f.placeholder} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
      ) : (
        <input type={f.type ?? 'text'} inputMode={f.type === 'number' ? 'decimal' : f.type === 'tel' ? 'tel' : undefined} step={f.type === 'number' ? 'any' : undefined} required={f.required} placeholder={f.placeholder} value={v[f.key] ?? ''} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
      )}
      {f.hint && <span className="hint">{f.hint}</span>}
    </label>
  );
  const main = fields.filter((f) => !f.more); const more = fields.filter((f) => f.more);
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={save} className="stack" style={{ gap: 16 }}>
        <div className="form-grid">{main.map(input)}</div>
        {more.length > 0 && (
          <details className="more" open={more.some((f) => initial?.[f.key] != null && initial?.[f.key] !== '')}>
            <summary><Icon name="plus" size={18} />ตัวเลือกเพิ่มเติม (ไม่บังคับ)</summary>
            <div className="form-grid" style={{ marginTop: 8 }}>{more.map(input)}</div>
          </details>
        )}
        {err && <p className="err">{err}</p>}
        <div className="row wrap" style={{ justifyContent: 'flex-end' }}>
          {onDelete && <button type="button" className="btn danger" style={{ marginRight: 'auto' }} disabled={busy} onClick={async () => {
            if (await dialog.confirm({ title: `${deleteLabel}?`, message: 'ลบแล้วจะกู้คืนไม่ได้', ok: 'ลบเลย', danger: true })) { setBusy(true); try { await onDelete(); onClose(); } catch (ex) { setErr(errMsg(ex)); setBusy(false); } }
          }}><Icon name="trash" size={18} />ลบ</button>}
          <button type="button" className="btn" onClick={onClose}>ยกเลิก</button>
          <button className="btn pr" disabled={busy}><Icon name="check" size={18} />{busy ? 'กำลังบันทึก…' : 'บันทึก'}</button>
        </div>
      </form>
    </Modal>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => onChange(!on)}><span /></button>;
}

/** Friendly empty state: the mascot explains what goes here and offers the next step. */
export function Empty({ children, mood = 'think', action }: { children: ReactNode; mood?: Mood; action?: ReactNode }) {
  return <div className="empty"><Mascot mood={mood} size={72} /><div>{children}</div>{action}</div>;
}

/** Throw on Supabase error so callers can surface it. */
export function must<T>(r: { data: T; error: any }): T { if (r.error) throw r.error; return r.data; }

/** True on phone-sized screens; used to open detail panels as a full sheet instead of below the list. */
export function useIsNarrow(q = '(max-width: 860px)') {
  const [n, setN] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => { const m = window.matchMedia(q); const f = () => setN(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]);
  return n;
}

/** Detail panel: side card on desktop, bottom sheet on phones. */
export function DetailPanel({ title, onClose, children, empty }: { title?: string; onClose: () => void; children?: ReactNode; empty: ReactNode }) {
  const narrow = useIsNarrow();
  if (!children) return narrow ? null : <>{empty}</>;
  if (narrow) return <Modal title={title ?? ''} onClose={onClose}>{children}</Modal>;
  return <section className="card stack" style={{ gap: 14 }}><div className="row"><h2 className="ttl grow" style={{ fontSize: 21 }}>{title}</h2><button className="btn icon-btn ghost" aria-label="ปิด" onClick={onClose}><Icon name="x" /></button></div>{children}</section>;
}
