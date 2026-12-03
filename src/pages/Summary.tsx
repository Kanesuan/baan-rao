import { useMemo, useState } from 'react';
import { useHouse, useRows } from '../lib/house';
import { money, thMonthShort, todayISO } from '../lib/format';
import type { Expense, Share } from '../lib/types';
import { Avatar, Empty, Page } from '../components/ui';

const COLORS = ['#1E4C9A', '#2F6FDE', '#82A9EB', '#E07A1F', '#D9487A', '#14998B', '#BDBAB2'];

export function SummaryPage() {
  const { active, nameOf } = useHouse();
  const [expenses] = useRows<Expense>('hm_expenses', { filter: (q) => q.eq('scope', 'house') });
  const [shares] = useRows<Share>('hm_expense_shares');
  const [range, setRange] = useState(1);
  const today = todayISO();
  const fromDate = new Date(); fromDate.setDate(1); fromDate.setMonth(fromDate.getMonth() - (range - 1));
  const from = fromDate.toISOString().slice(0, 7);
  const inRange = expenses.filter((e) => e.due_date.slice(0, 7) >= from && e.due_date <= today.slice(0, 7) + '-31');
  const total = inRange.reduce((t, e) => t + Number(e.amount), 0);
  const byCat = useMemo(() => { const m: Record<string, number> = {}; inRange.forEach((e) => { m[e.category] = (m[e.category] ?? 0) + Number(e.amount); }); return Object.entries(m).sort((a, b) => b[1] - a[1]); }, [inRange]);
  let acc = 0;
  const conic = byCat.map(([, v], i) => { const s = acc; acc += (v / (total || 1)) * 100; return `${COLORS[i % COLORS.length]} ${s}% ${acc}%`; }).join(',');

  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - i)); return d; });
  const mData = months.map((d) => { const k = d.toISOString().slice(0, 7); const ex = expenses.filter((e) => e.due_date.startsWith(k)); return { d, rec: ex.filter((e) => e.kind !== 'general').reduce((t, e) => t + Number(e.amount), 0), gen: ex.filter((e) => e.kind === 'general').reduce((t, e) => t + Number(e.amount), 0) }; });
  const maxM = Math.max(1, ...mData.map((m) => m.rec + m.gen));

  const exMap = Object.fromEntries(expenses.map((e) => [e.id, e]));
  const per = active.map((m) => { const mine = shares.filter((s) => s.user_id === m.user_id); const owe = mine.reduce((t, s) => t + Number(s.amount), 0); const paid = mine.filter((s) => s.status === 'paid').reduce((t, s) => t + Number(s.amount), 0); return { m, owe, paid, left: owe - paid }; });
  // net who-owes-whom from open shares
  const net: Record<string, number> = {};
  shares.filter((s) => s.status !== 'paid').forEach((s) => { const payer = exMap[s.expense_id]?.paid_by; if (!payer || payer === s.user_id) return; const k = [s.user_id, payer].sort().join('|'); const sign = s.user_id < payer ? 1 : -1; net[k] = (net[k] ?? 0) + sign * Number(s.amount); });
  const transfers = Object.entries(net).filter(([, v]) => Math.abs(v) > 0.5).map(([k, v]) => { const [a, b] = k.split('|'); return v > 0 ? { from: a, to: b, amt: v } : { from: b, to: a, amt: -v }; });

  return (
    <Page title="สรุปรายจ่ายบ้าน" sub="บ้านใช้เงินไปกับอะไร เท่าไร และใครต้องโอนให้ใคร" help={<>หน้านี้ <b>ดูอย่างเดียว</b> ไม่ต้องกรอกอะไร ตัวเลขมาจากหน้า "ค่าใช้จ่าย"<br />เลือกช่วงเวลาด้านบน · ด้านล่างสุดบอกว่า <b>ใครต้องโอนให้ใคร</b> (หักลบกันให้แล้ว)</>}>
      <div className="seg" role="group" aria-label="ช่วงเวลา" style={{ alignSelf: 'flex-start' }}>
        {[[1, 'เดือนนี้'], [3, '3 เดือน'], [6, '6 เดือน'], [12, '12 เดือน']].map(([n, l]) => <button key={n} aria-pressed={range === n} onClick={() => setRange(n as number)}>{l}</button>)}
      </div>
      <div className="row wrap" style={{ alignItems: 'stretch', gap: 16 }}>
        <section className="card stack" style={{ flex: '1 1 380px' }}>
          <h2 className="ttl">แยกตามหมวด</h2>
          {byCat.length === 0 ? <Empty>ยังไม่มีรายจ่ายในช่วงนี้</Empty> : (
            <div className="row wrap" style={{ gap: 24 }}>
              <div role="img" aria-label={`รวม ${money(total)}`} style={{ width: 170, height: 170, borderRadius: '50%', background: `conic-gradient(${conic})`, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
                <div style={{ width: 112, height: 112, borderRadius: '50%', background: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}><span className="sub">รวม</span><b>{money(total)}</b></div>
              </div>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minWidth: 180, fontSize: 15 }}>
                {byCat.map(([c, v], i) => <li key={c} className="row" style={{ gap: 8 }}><span style={{ width: 10, height: 10, borderRadius: '50%', background: COLORS[i % COLORS.length] }} /><span className="grow">{c}</span><b>{money(v)}</b></li>)}
              </ul>
            </div>
          )}
        </section>
        <section className="card stack" style={{ flex: '999 1 440px' }}>
          <h2 className="ttl">6 เดือนล่าสุด</h2>
          <div className="row sub" style={{ gap: 16 }}><span className="row" style={{ gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#1E5B4F' }} />จ่ายทุกเดือน + ผ่อน</span><span className="row" style={{ gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#9CC5B9' }} />จ่ายครั้งเดียว</span></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,minmax(0,1fr))', gap: 12, alignItems: 'end', height: 220 }}>
            {mData.map((m, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <span className="sub">{money(m.rec + m.gen)}</span>
                <span style={{ width: '60%', height: (m.gen / maxM) * 150, background: '#9CC5B9', borderRadius: '6px 6px 0 0' }} />
                <span style={{ width: '60%', height: (m.rec / maxM) * 150, background: '#1E5B4F' }} />
                <span className="sub">{thMonthShort(m.d)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
      <div className="row wrap" style={{ alignItems: 'flex-start', gap: 16 }}>
        <section className="card stack" style={{ flex: '999 1 480px', gap: 10 }}>
          <h2 className="ttl">แต่ละคนรับผิดชอบเท่าไร (ทั้งหมด)</h2>
          {per.map(({ m, owe, paid, left }) => (
            <div key={m.user_id} className="row wrap" style={{ gap: 12, padding: 12, borderRadius: 14, background: 'var(--bg)' }}>
              <Avatar id={m.user_id} name={m.display_name} size={44} />
              <div style={{ flex: '1 1 140px' }}><b style={{ fontSize: 17 }}>{m.display_name}</b><div className="sub">ส่วนของตัวเอง {money(owe)} · จ่ายแล้ว {money(paid)}</div></div>
              <div style={{ textAlign: 'right' }}><div className="sub">ยังค้าง</div><b style={{ fontSize: 20, color: left > 0.5 ? 'var(--danger)' : 'var(--ok)' }}>{left > 0.5 ? money(left) : 'ไม่ค้าง'}</b></div>
            </div>))}
        </section>
        <section className="card stack" style={{ flex: '1 1 320px', gap: 12 }}>
          <h2 className="ttl">ใครต้องโอนให้ใคร</h2>
          <p className="sub">หักลบยอดค้างระหว่างกันให้อัตโนมัติ</p>
          {transfers.length === 0 ? <p className="m">ไม่มีใครค้างใคร เรียบร้อยดี</p> : transfers.map((t, i) => (
            <div key={i} className="row" style={{ gap: 10, padding: 12, borderRadius: 12, background: 'var(--bg)' }}>
              <Avatar id={t.from} name={nameOf(t.from)} size={30} /><span className="m">→</span><Avatar id={t.to} name={nameOf(t.to)} size={30} />
              <div className="grow"><b style={{ fontSize: 16 }}>{nameOf(t.from)} ต้องโอนให้ {nameOf(t.to)}</b><div style={{ fontSize: 20, fontWeight: 700 }}>{money(t.amt)}</div></div>
            </div>
          ))}
        </section>
      </div>
    </Page>
  );
}
