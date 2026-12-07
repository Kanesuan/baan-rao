import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useHouse } from '../lib/house';
import { loadEvents, monthRange, type CalEvent } from '../lib/events';
import { CATS, PRIORITY, chipColors, shade, thMonth, toISO, todayISO, thDate, type CatKey } from '../lib/format';
import { Icon, Page, useIsNarrow } from '../components/ui';
import { CalendarSyncButton } from '../components/CalendarSync';

export function CalendarPage() {
  const { house } = useHouse();
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [off, setOff] = useState<Partial<Record<CatKey, boolean>>>({});
  const [sel, setSel] = useState(todayISO());
  const narrow = useIsNarrow();

  useEffect(() => {
    const first = new Date(cursor); first.setDate(1 - first.getDay());
    const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0); last.setDate(last.getDate() + (6 - last.getDay()));
    void loadEvents(house.id, toISO(first), toISO(last)).then(setEvents);
  }, [house.id, cursor]);

  const start = new Date(cursor); start.setDate(1 - start.getDay());
  const [mStart, mEnd] = monthRange(cursor);
  const weeks: Date[][] = [];
  for (let w = 0; w < 6; w++) { const row: Date[] = []; for (let d = 0; d < 7; d++) { const x = new Date(start); x.setDate(start.getDate() + w * 7 + d); row.push(x); } if (w < 5 || toISO(row[0]) <= mEnd) weeks.push(row); }
  const visible = events.filter((e) => !off[e.cat]);
  const today = todayISO();
  const shift = (n: number) => { const d = new Date(cursor); d.setMonth(d.getMonth() + n); setCursor(d); };

  return (
    <Page title="ปฏิทิน" sub="นัดและกำหนดต่างๆ ของบ้าน รวมไว้ในที่เดียว" help={<>แตะที่ <b>วันที่</b> เพื่อดูว่ามีอะไรบ้างในวันนั้น<br /><b>สี</b> บอกว่าเป็นเรื่องอะไร (เงิน ซ่อม งานบ้าน ฯลฯ) · <b>สีเข้ม</b> = สำคัญมาก สีอ่อน = ไม่รีบ<br />แตะปุ่มหมวดด้านบนเพื่อซ่อน/แสดงหมวดนั้น<br />อยากให้ขึ้นในปฏิทินโทรศัพท์ด้วย กด <b>"เชื่อมกับปฏิทินในโทรศัพท์"</b></>} action={<CalendarSyncButton />}>
      <div className="row wrap">
        <button className="btn" aria-label="เดือนก่อน" onClick={() => shift(-1)}><Icon name="left" />{narrow ? '' : 'เดือนก่อน'}</button>
        <h2 style={{ fontSize: 22, flex: 1, textAlign: 'center' }}>{thMonth(cursor)}</h2>
        <button className="btn" aria-label="เดือนถัดไป" onClick={() => shift(1)}>{narrow ? '' : 'เดือนหน้า'}<Icon name="right" /></button>
        <button className="btn" onClick={() => { const d = new Date(); d.setDate(1); setCursor(d); setSel(today); }}>กลับมาวันนี้</button>
      </div>
      <div className="row wrap" style={{ gap: 8 }}>
        {(Object.keys(CATS) as CatKey[]).map((k) => (
          <button key={k} className="btn sm" aria-pressed={!off[k]} style={{ borderRadius: 999, opacity: off[k] ? 0.5 : 1, textDecoration: off[k] ? 'line-through' : 'none' }} onClick={() => setOff({ ...off, [k]: !off[k] })}>
            <span style={{ width: 14, height: 14, borderRadius: '50%', background: CATS[k].color }} />{CATS[k].name}
          </button>
        ))}
      </div>
      <div className="row wrap" style={{ alignItems: 'flex-start', gap: 16 }}>
        <div key={cursor.getFullYear() * 12 + cursor.getMonth()} className="tw month-swap" style={{ flex: '999 1 600px', minWidth: 0 }}>
          {narrow ? (
            <div className="cal" style={{ minWidth: 0 }}>
              <div className="cal-head">{['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map((d) => <div key={d} style={{ textAlign: 'center', padding: 8 }}>{d}</div>)}</div>
              {weeks.map((w, i) => (
                <div key={i} className="cal-week">
                  {w.map((d) => { const iso = toISO(d); const other = iso < mStart || iso > mEnd; const evs = visible.filter((e) => e.date === iso); return (
                    <button key={iso} onClick={() => setSel(iso)} aria-label={`${thDate(iso)} ${evs.length} รายการ`} style={{ minHeight: 58, border: 0, borderBottom: '1px solid var(--border)', background: iso === sel ? 'var(--primary-soft)' : '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '6px 0', cursor: 'pointer', boxShadow: iso === sel ? 'inset 0 0 0 2px var(--primary)' : undefined }}>
                      <span style={iso === today ? { width: 30, height: 30, borderRadius: '50%', background: 'var(--primary)', color: '#fff', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 } : { fontSize: 16, fontWeight: 600, lineHeight: '30px', color: other ? '#B5B2AA' : 'var(--text)' }}>{d.getDate()}</span>
                      <span style={{ display: 'flex', gap: 3 }}>{evs.slice(0, 3).map((e, j) => <span key={j} style={{ width: 8, height: 8, borderRadius: '50%', background: shade(CATS[e.cat].color, Math.max(0.4, PRIORITY[e.priority].o)) }} />)}</span>
                    </button>); })}
                </div>))}
            </div>
          ) : (
          <div className="cal">
            <div className="cal-head">{['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map((d) => <div key={d}>{d}</div>)}</div>
            {weeks.map((w, i) => (
              <div key={i} className="cal-week">
                {w.map((d) => { const iso = toISO(d); const other = iso < mStart || iso > mEnd; const evs = visible.filter((e) => e.date === iso);
                  return (
                    <button key={iso} className="cal-day" onClick={() => setSel(iso)} style={{ background: iso === sel ? '#F3F8F6' : other ? '#FAF9F6' : '#fff', border: 0, borderRight: '1px solid var(--border)', borderBottom: '1px solid var(--border)', textAlign: 'left', cursor: 'pointer' }}>
                      <span style={iso === today ? { width: 24, height: 24, borderRadius: '50%', background: 'var(--primary)', color: '#fff', fontWeight: 700, fontSize: 13, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' } : { fontSize: 13, fontWeight: 500, paddingLeft: 4, color: other ? '#B5B2AA' : 'var(--text)' }}>{d.getDate()}</span>
                      {evs.slice(0, 3).map((e, j) => <span key={j} className="cal-ev" style={chipColors(e.cat, e.priority)}>{e.title}</span>)}
                      {evs.length > 3 && <span className="sub">+{evs.length - 3} รายการ</span>}
                    </button>);
                })}
              </div>
            ))}
          </div>
          )}
        </div>
        <aside className="stack" style={{ flex: '1 1 280px' }}>
          <section className="card stack" style={{ gap: 10 }}>
            <h2 key={sel} className="day-swap" style={{ fontSize: 20 }}>{sel === today ? 'วันนี้ · ' : ''}{thDate(sel)}</h2>
            {visible.filter((e) => e.date === sel).length === 0 && <p className="m">วันนี้ไม่มีนัดหรือกำหนดอะไร</p>}
            {visible.filter((e) => e.date === sel).map((e, i) => (
              <Link key={i} to={e.link} className="row" style={{ gap: 12, textDecoration: 'none', color: 'inherit', padding: 12, borderRadius: 12, background: shade(CATS[e.cat].color, 0.08) }}>
                <span style={{ width: 6, alignSelf: 'stretch', borderRadius: 3, background: shade(CATS[e.cat].color, Math.max(0.4, PRIORITY[e.priority].o)), flex: 'none' }} />
                <div className="grow"><b style={{ fontSize: 17 }}>{e.title}</b><div style={{ fontSize: 14, color: CATS[e.cat].color, fontWeight: 600 }}>{CATS[e.cat].name} · {PRIORITY[e.priority].short}</div>{e.sub && <div className="sub">{e.sub}</div>}</div>
                <Icon name="right" size={20} />
              </Link>
            ))}
          </section>
          <section className="card stack" style={{ gap: 8 }}>
            <h2 style={{ fontSize: 18 }}>สีหมายถึงอะไร</h2>
            {(Object.keys(CATS) as CatKey[]).map((k) => (
              <div key={k} className="row" style={{ gap: 6 }}><span style={{ width: 110, fontSize: 15 }}>{CATS[k].name}</span>{(['P1', 'P2', 'P3', 'P4'] as const).map((p) => <span key={p} title={PRIORITY[p].label} style={{ width: 30, height: 20, borderRadius: 5, background: shade(CATS[k].color, PRIORITY[p].o) }} />)}</div>
            ))}
            <p className="sub" style={{ fontSize: 14 }}>สีเข้ม = ด่วนและสำคัญ → สีอ่อน = ไว้ทีหลังได้</p>
          </section>
        </aside>
      </div>
    </Page>
  );
}
