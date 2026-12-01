import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useHouse } from '../lib/house';
import { loadEvents, monthRange, type CalEvent } from '../lib/events';
import { CATS, PRIORITY, chipColors, shade, thMonth, toISO, todayISO, thDate, type CatKey } from '../lib/format';
import { Icon, Page } from '../components/ui';

export function CalendarPage() {
  const { house } = useHouse();
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [off, setOff] = useState<Partial<Record<CatKey, boolean>>>({});
  const [sel, setSel] = useState(todayISO());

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
    <Page title="ปฏิทินบ้าน" sub="รวมทุกหมวด · สีบอกหมวด ความเข้มบอกความสำคัญ">
      <div className="row wrap">
        <button className="btn" style={{ width: 40, padding: 0 }} aria-label="เดือนก่อน" onClick={() => shift(-1)}><Icon name="left" /></button>
        <button className="btn" style={{ width: 40, padding: 0 }} aria-label="เดือนถัดไป" onClick={() => shift(1)}><Icon name="right" /></button>
        <h2 style={{ fontSize: 20 }}>{thMonth(cursor)}</h2>
        <button className="btn sm" onClick={() => { const d = new Date(); d.setDate(1); setCursor(d); setSel(today); }}>วันนี้</button>
      </div>
      <div className="row wrap" style={{ gap: 8 }}>
        {(Object.keys(CATS) as CatKey[]).map((k) => (
          <button key={k} className="btn sm" aria-pressed={!off[k]} style={{ borderRadius: 999, opacity: off[k] ? 0.45 : 1 }} onClick={() => setOff({ ...off, [k]: !off[k] })}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: CATS[k].color }} />{CATS[k].name}
          </button>
        ))}
      </div>
      <div className="row wrap" style={{ alignItems: 'flex-start', gap: 16 }}>
        <div className="tw" style={{ flex: '999 1 600px', minWidth: 0 }}>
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
        </div>
        <aside className="stack" style={{ flex: '1 1 280px' }}>
          <section className="card stack" style={{ gap: 10 }}>
            <h2 style={{ fontSize: 16 }}>{sel === today ? 'วันนี้ · ' : ''}{thDate(sel)}</h2>
            {visible.filter((e) => e.date === sel).length === 0 && <p className="m" style={{ fontSize: 14 }}>ไม่มีรายการ</p>}
            {visible.filter((e) => e.date === sel).map((e, i) => (
              <Link key={i} to={e.link} className="row" style={{ gap: 10, textDecoration: 'none', color: 'inherit', alignItems: 'flex-start' }}>
                <span style={{ width: 4, height: 40, borderRadius: 2, background: shade(CATS[e.cat].color, PRIORITY[e.priority].o), flex: 'none' }} />
                <div><b style={{ fontSize: 14 }}>{e.title}</b><div className="sub">{CATS[e.cat].name}{e.sub ? ` · ${e.sub}` : ''}</div></div>
              </Link>
            ))}
          </section>
          <section className="card stack" style={{ gap: 8 }}>
            <h2 style={{ fontSize: 16 }}>คำอธิบายสี</h2>
            {(Object.keys(CATS) as CatKey[]).map((k) => (
              <div key={k} className="row" style={{ gap: 6 }}><span style={{ width: 92, fontSize: 13 }}>{CATS[k].name}</span>{(['P1', 'P2', 'P3', 'P4'] as const).map((p) => <span key={p} title={PRIORITY[p].label} style={{ width: 30, height: 20, borderRadius: 5, background: shade(CATS[k].color, PRIORITY[p].o) }} />)}</div>
            ))}
            <p className="sub">เข้ม → อ่อน: ด่วน+สำคัญ · สำคัญ · ด่วน · ไม่ด่วน</p>
          </section>
        </aside>
      </div>
    </Page>
  );
}
