import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useHouse, useRows } from '../lib/house';
import { supabase } from '../lib/supabase';
import { kmoney, money, thMonthShort, toISO } from '../lib/format';
import { KIND_LABEL, latestRounds, myShareOf, roundsLeft } from '../lib/expenses';
import type { CfBudget, CfGoal, CfItem, Expense, Share } from '../lib/types';
import { Empty, EntityForm, Icon, Page, must, type Field } from '../components/ui';
import { AddExpense } from './Expenses';

const ITEM_FIELDS: Field[] = [{ key: 'kind', label: 'ประเภท', type: 'select', options: [{ value: 'income', label: 'รายรับประจำ / เดือน' }, { value: 'oneoff', label: 'เงินก้อนพิเศษครั้งเดียว (+ รับ / − จ่าย)' }] }, { key: 'name', label: 'ชื่อ', required: true }, { key: 'amount', label: 'จำนวนเงิน (ก้อนพิเศษที่เป็นรายจ่าย ใส่ −)', type: 'number', required: true }, { key: 'pay_day', label: 'เงินเข้าทุกวันที่ (รายรับ)', type: 'number', placeholder: '25' }, { key: 'month', label: 'เดือนที่เกิด (เฉพาะก้อนพิเศษ)', type: 'date' }, { key: 'note', label: 'หมายเหตุ', full: true }];

interface Stream { e: Expense; amt: number; left: number }
const dayOf = (e: Expense) => e.recur_day ?? Number(e.due_date?.slice(8, 10) || 1);
const EXP_EDIT: Field[] = [{ key: 'title', label: 'ชื่อรายการ', full: true, required: true }, { key: 'amount', label: 'จำนวนเงิน / เดือน (หรือต่องวด)', type: 'number', required: true }, { key: 'recur_day', label: 'ต้องจ่ายทุกวันที่', type: 'number', required: true }, { key: 'due_date', label: 'ครบกำหนดรอบนี้', type: 'date', required: true }, { key: 'kind', label: 'ประเภท', type: 'select', options: [{ value: 'recurring', label: 'ประจำ' }, { value: 'installment', label: 'ผ่อน' }, { value: 'general', label: 'ครั้งเดียว' }] }, { key: 'months', label: 'ผ่อนทั้งหมดกี่งวด (ถ้าเป็นผ่อน)', type: 'number' }, { key: 'round_no', label: 'รอบนี้คืองวดที่', type: 'number' }, { key: 'note', label: 'หมายเหตุ', type: 'textarea' }];

export function CashflowPage() {
  const { userId } = useHouse();
  const [items, reloadI] = useRows<CfItem>('hm_cf_items', { scope: 'user', order: 'created_at' });
  const [budgets, reloadB] = useRows<CfBudget>('hm_cf_budgets', { scope: 'user' });
  const [goals, reloadG] = useRows<CfGoal>('hm_cf_goals', { scope: 'user' });
  const [expenses, reloadE] = useRows<Expense>('hm_expenses', { order: 'due_date', asc: false });
  const [eshares] = useRows<Share>('hm_expense_shares');
  const [savings, setSavings] = useState(0);
  const [form, setForm] = useState<null | { t: 'item' | 'budget' | 'goal'; row?: any }>(null);
  const [addExp, setAddExp] = useState(false);
  const [editExp, setEditExp] = useState<Expense | null>(null);
  const [incDelta, setIncDelta] = useState(0);
  const [whatIf, setWhatIf] = useState({ on: false, amount: 1200, months: 10 });

  useEffect(() => { void supabase.from('hm_cf_settings').select('savings').eq('user_id', userId).maybeSingle().then(({ data }) => setSavings(Number(data?.savings ?? 0))); }, [userId]);
  async function saveSavings() { const v = prompt('เงินเก็บตอนนี้ (บาท)', String(savings)); if (v == null) return; const n = Number(v); await supabase.from('hm_cf_settings').upsert({ user_id: userId, savings: n }); setSavings(n); }

  const income = items.filter((i) => i.kind === 'income').reduce((t, i) => t + Number(i.amount), 0) + incDelta;
  // monthly streams: my personal recurring/installments + my share of the house's recurring/installments
  const streams: Stream[] = latestRounds(expenses)
    .map((e) => ({ e, amt: myShareOf(e, eshares, userId), left: e.kind === 'installment' ? roundsLeft(e) : Infinity }))
    .filter((x) => x.amt > 0 && x.left > 0);
  if (whatIf.on) streams.push({ e: { id: 'whatif', title: 'ผ่อนของใหม่ (สมมติ)', kind: 'installment', scope: 'personal' } as Expense, amt: whatIf.amount, left: whatIf.months });
  const personalStreams = streams.filter((s) => s.e.scope === 'personal' && s.e.id !== 'whatif');
  const houseStreams = streams.filter((s) => s.e.scope === 'house');
  const sumAmt = (a: Stream[]) => a.reduce((t, s) => t + s.amt, 0);

  const months = Array.from({ length: 12 }, (_, m) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + m); return d; });
  const thisMonth = toISO(months[0]).slice(0, 7);
  const personalOneoffs = expenses.filter((e) => e.kind === 'general' && e.scope === 'personal' && e.created_by === userId && e.due_date.slice(0, 7) >= thisMonth);
  let bal = savings;
  const rows = months.map((d, m) => {
    const key = toISO(d).slice(0, 7);
    const out = streams.reduce((t, s) => t + (m < s.left ? s.amt : 0), 0);
    const cf = items.filter((i) => i.kind === 'oneoff' && i.month?.startsWith(key));
    const pe = personalOneoffs.filter((e) => e.due_date.startsWith(key));
    const one = cf.reduce((t, i) => t + Number(i.amount), 0) - pe.reduce((t, e) => t + Number(e.amount), 0);
    const regular = income - out;
    const net = regular + one; bal += net;
    const events = [
      ...streams.filter((s) => Number.isFinite(s.left) && s.left === m && m > 0).map((s) => ({ t: `${s.e.title} จบ +${money(s.amt)}`, good: true })),
      ...cf.map((o) => ({ t: `${o.name} ${Number(o.amount) > 0 ? '+' : ''}${kmoney(Number(o.amount))}`, good: Number(o.amount) > 0 })),
      ...pe.map((e) => ({ t: `${e.title} ${kmoney(-Number(e.amount))}`, good: false })),
    ];
    return { d, regular, net, bal, events };
  });
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.net)));
  const maxBal = Math.max(1, ...rows.map((r) => r.bal));
  const now = rows[0];
  const firstPos = rows.find((r) => r.regular > 0);
  const outNow = sumAmt(streams.filter((s) => s.left > 0));
  const ending = streams.filter((s) => Number.isFinite(s.left) && s.left < 12 && s.e.id !== 'whatif').sort((a, b) => a.left - b.left);

  // this month's money in/out by day, to see whether bills land before payday
  const sched = [
    ...items.filter((i) => i.kind === 'income').map((i) => ({ day: i.pay_day ?? 1, name: i.name, amt: Number(i.amount), sub: 'รายรับ' })),
    ...items.filter((i) => i.kind === 'oneoff' && i.month?.startsWith(thisMonth)).map((i) => ({ day: 1, name: i.name, amt: Number(i.amount), sub: 'ก้อนพิเศษ' })),
    ...streams.filter((s) => s.e.id !== 'whatif').map((s) => ({ day: dayOf(s.e), name: s.e.title, amt: -s.amt, sub: s.e.scope === 'house' ? 'ส่วนแบ่งบ้าน' : s.e.kind === 'installment' ? `ผ่อน งวด ${s.e.round_no}/${s.e.months}` : 'ประจำ' })),
    ...personalOneoffs.filter((e) => e.due_date.startsWith(thisMonth)).map((e) => ({ day: dayOf(e), name: e.title, amt: -Number(e.amount), sub: 'ครั้งเดียว' })),
  ].sort((a, b) => a.day - b.day || b.amt - a.amt);
  let run = 0; const schedRows = sched.map((x) => { run += x.amt; return { ...x, run }; });
  const lowest = schedRows.reduce<null | (typeof schedRows)[number]>((m, r) => (!m || r.run < m.run ? r : m), null);
  const tips: { title: string; body: string; tone: 'warn' | 'bad' | 'good' }[] = [];
  if (items.length === 0 && streams.length === 0) tips.push({ title: 'เริ่มจากใส่รายรับ และรายจ่ายส่วนตัว', body: 'รายรับใส่ที่ "เพิ่มรายรับ" ส่วนรายจ่ายประจำ/ผ่อนของตัวเองใส่เป็น "รายจ่ายส่วนตัว" ส่วนแบ่งค่าบ้านที่ถูกแท็กชื่อจะถูกดึงมาให้อัตโนมัติ', tone: 'good' });
  else if (now.regular < 0) tips.push({ title: `ตอนนี้ติดลบเดือนละ ${money(-now.regular)}${firstPos ? ` · จะกลับเป็นบวกเดือน ${thMonthShort(firstPos.d)}` : ''}`, body: firstPos ? `เพราะค่าผ่อนทยอยจบ เดือนนั้นจะเหลือ ${money(firstPos.regular)} ระหว่างนี้ไม่ควรก่อหนี้ผ่อนใหม่` : 'ลองลดรายจ่ายประจำหรือหารายได้เพิ่ม เพราะยังไม่มีค่าผ่อนที่จะจบใน 12 เดือน', tone: 'warn' });
  else tips.push({ title: `เดือนนี้เหลือ ${money(now.regular)} หลังจ่ายทุกอย่าง`, body: 'ตั้งโอนเข้าบัญชีเงินเก็บอัตโนมัติในวันเงินเดือนออก ก่อนจะเผลอใช้', tone: 'good' });
  rows.filter((r) => r.net < 0 && r.regular >= 0).slice(0, 2).forEach((r) => { const i = rows.indexOf(r); tips.push({ title: `${thMonthShort(r.d)} ติดลบเพราะรายจ่ายก้อนพิเศษ`, body: `กันเงินไว้เดือนละ ${money(Math.ceil(-r.net / Math.max(1, i) / 100) * 100)} ตั้งแต่ตอนนี้ จะไม่ต้องดึงเงินสำรอง`, tone: 'bad' }); });
  ending.slice(0, 1).forEach((s) => tips.push({ title: `${thMonthShort(months[s.left])} ผ่อน${s.e.title}จบ · มีเงินเพิ่ม ${money(s.amt)}/เดือน`, body: 'ย้ายยอดนี้เข้าเป้าหมายเงินเก็บอัตโนมัติ แทนที่จะกลืนไปกับค่าใช้จ่าย', tone: 'good' }));
  if (lowest && lowest.run < 0) tips.push({ title: `วันที่ ${lowest.day} เงินในเดือนติดลบ ${money(-lowest.run)}`, body: 'มีรายจ่ายครบกำหนดก่อนเงินเดือนเข้า ต้องกันเงินจากเดือนก่อนไว้ หรือขอเลื่อนวันตัดบัตร/วันจ่ายให้หลังวันเงินเข้า', tone: 'bad' });
  budgets.filter((b) => Number(b.spent) > Number(b.limit_amount)).forEach((b) => tips.push({ title: `${b.name} เกินงบ ${money(Number(b.spent) - Number(b.limit_amount))}`, body: 'ลองดูรายการที่ใช้บ่อยในหมวดนี้ และปรับงบเดือนหน้า', tone: 'warn' }));
  const TONE = { warn: ['#FFF8EC', '#F5DFB5', '#8A520A'], bad: ['#FDF0EF', '#F6CFCB', '#B4302A'], good: ['#E3EFEB', '#C8DFD7', '#1E5B4F'] };
  const avgSurplus = Math.max(1, rows.reduce((t, r) => t + Math.max(0, r.regular), 0) / 12);

  const table = (t: 'item' | 'budget' | 'goal') => (t === 'item' ? 'hm_cf_items' : t === 'budget' ? 'hm_cf_budgets' : 'hm_cf_goals');
  async function submitForm(v: Record<string, any>) {
    if (v.month) v.month = v.month.slice(0, 7) + '-01';
    if (form!.row) must(await supabase.from(table(form!.t)).update(v).eq('id', form!.row.id)); else must(await supabase.from(table(form!.t)).insert({ ...v, user_id: userId }));
    await Promise.all([reloadI(), reloadB(), reloadG()]);
  }
  async function del() { must(await supabase.from(table(form!.t)).delete().eq('id', form!.row.id)); await Promise.all([reloadI(), reloadB(), reloadG()]); }

  const streamInner = (s: Stream) => (<>
    <span style={{ width: 44, flex: 'none', textAlign: 'center', borderRadius: 10, background: 'var(--bg)', padding: '4px 0' }}><b style={{ display: 'block', fontSize: 15 }}>{dayOf(s.e)}</b><span style={{ fontSize: 10 }} className="m">ทุกเดือน</span></span>
    <div className="grow"><b style={{ fontSize: 14 }}>{s.e.title}</b><p className="sub">{KIND_LABEL[s.e.kind]}{s.e.kind === 'installment' ? ` · เหลือ ${s.left} งวด · หลังจบ +${money(s.amt)}/เดือน` : ''}{s.e.scope === 'house' ? ' · ส่วนแบ่งของคุณ (แก้ที่หน้าค่าใช้จ่าย)' : ' · แตะเพื่อแก้ไข/วันที่จ่าย'}</p></div>
    <b>{money(s.amt)}</b>
  </>);
  const streamRow = (s: Stream) => s.e.scope === 'house'
    ? <Link key={s.e.id} to="/expenses" className="row" style={{ padding: '10px 0', borderTop: '1px solid var(--border)', textDecoration: 'none', color: 'inherit' }}>{streamInner(s)}</Link>
    : <button key={s.e.id} onClick={() => setEditExp(s.e)} className="row" style={{ padding: '10px 0', borderTop: '1px solid var(--border)', borderLeft: 0, borderRight: 0, borderBottom: 0, background: 'none', textAlign: 'left', cursor: 'pointer', width: '100%' }}>{streamInner(s)}</button>;

  return (
    <Page title="Cash flow ของฉัน" sub="เห็นเฉพาะคุณ · รวมรายจ่ายส่วนตัว และส่วนแบ่งค่าใช้จ่ายบ้านที่คุณถูกแท็ก" action={<div className="row wrap" style={{ gap: 8 }}><button className="btn" onClick={() => setForm({ t: 'item' })}>+ รายรับ / ก้อนพิเศษ</button><button className="btn pr" onClick={() => setAddExp(true)}><Icon name="plus" size={18} color="#fff" sw={2} />รายจ่ายส่วนตัว</button></div>}>
      <span className="row" style={{ gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--primary)', background: 'var(--primary-soft)', borderRadius: 999, padding: '4px 12px', alignSelf: 'flex-start' }}><Icon name="lock" size={14} sw={2} />ส่วนตัว · สมาชิกคนอื่นไม่เห็น</span>
      <section className="grid-auto">
        <div className="card"><p className="m" style={{ fontSize: 13 }}>รายรับ / เดือน</p><b style={{ fontSize: 26 }}>{money(income)}</b></div>
        <div className="card"><p className="m" style={{ fontSize: 13 }}>รายจ่ายประจำ + ผ่อน</p><b style={{ fontSize: 26 }}>{money(outNow)}</b><p className="sub">ส่วนตัว {money(sumAmt(personalStreams))} · ส่วนแบ่งบ้าน {money(sumAmt(houseStreams))}</p></div>
        <div className="card"><p className="m" style={{ fontSize: 13 }}>คงเหลือเดือนนี้</p><b style={{ fontSize: 26, color: now.regular < 0 ? '#B4302A' : '#1F7A44' }}>{now.regular > 0 ? '+' : ''}{money(now.regular)}</b></div>
        <button className="card" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={saveSavings}><p className="m" style={{ fontSize: 13 }}>เงินเก็บตอนนี้ <Icon name="edit" size={12} /></p><b style={{ fontSize: 26 }}>{money(savings)}</b><p className="sub">พอใช้จ่ายได้ {outNow ? (savings / outNow).toFixed(1) : '—'} เดือน</p></button>
      </section>
      <section className="card stack">
        <div className="row wrap" style={{ alignItems: 'flex-start' }}><div style={{ flex: '1 1 280px' }}><h2 className="ttl">คาดการณ์ 12 เดือน</h2><p className="sub">แท่ง = เงินเข้า–ออกสุทธิ · ด้านล่าง = เงินเก็บสะสมคาดการณ์</p></div><div style={{ textAlign: 'right' }}><p className="sub">เงินเก็บ ณ {thMonthShort(months[11])}</p><b style={{ fontSize: 24, color: 'var(--primary)' }}>{money(rows[11].bal)}</b></div></div>
        <div className="row wrap" style={{ gap: '10px 18px', padding: '12px 14px', borderRadius: 12, background: 'var(--bg)', fontSize: 13 }}>
          <b>ลองปรับ:</b>
          <span className="row" style={{ gap: 6 }}>รายรับ<button className="btn sm" aria-label="ลด" style={{ width: 34, padding: 0 }} onClick={() => setIncDelta(incDelta - 1000)}>−</button><b style={{ minWidth: 70, textAlign: 'center' }}>{incDelta >= 0 ? '+' : ''}{money(incDelta)}</b><button className="btn sm" aria-label="เพิ่ม" style={{ width: 34, padding: 0 }} onClick={() => setIncDelta(incDelta + 1000)}>+</button></span>
          <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={whatIf.on} onChange={(e) => setWhatIf({ ...whatIf, on: e.target.checked })} style={{ width: 18, minHeight: 18, accentColor: '#1E5B4F' }} />ถ้าผ่อนของใหม่</label>
          {whatIf.on && <span className="row" style={{ gap: 6 }}><input type="number" aria-label="ผ่อนต่อเดือน" value={whatIf.amount} onChange={(e) => setWhatIf({ ...whatIf, amount: Number(e.target.value) })} style={{ width: 100, minHeight: 34 }} />บาท ×<input type="number" aria-label="จำนวนเดือน" value={whatIf.months} onChange={(e) => setWhatIf({ ...whatIf, months: Number(e.target.value) })} style={{ width: 70, minHeight: 34 }} />เดือน</span>}
        </div>
        <div className="tw"><div style={{ minWidth: 860, display: 'grid', gridTemplateColumns: 'repeat(12,minmax(0,1fr))', gap: 8 }}>
          {rows.map((r, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: r.net < 0 ? '#B4302A' : '#1F7A44' }}>{kmoney(r.net)}</span>
              <div style={{ height: 90, width: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}><div style={{ width: '62%', borderRadius: '6px 6px 0 0', background: '#2E9A5B', height: r.net > 0 ? Math.max(3, (r.net / maxAbs) * 90) : 0 }} /></div>
              <div style={{ height: 2, width: '100%', background: '#1D1C1A', opacity: 0.35 }} />
              <div style={{ height: 90, width: '100%', display: 'flex', alignItems: 'flex-start', justifyContent: 'center' }}><div style={{ width: '62%', borderRadius: '0 0 6px 6px', background: '#E2685F', height: r.net < 0 ? Math.max(3, (-r.net / maxAbs) * 90) : 0 }} /></div>
              <b style={{ fontSize: 12 }}>{thMonthShort(r.d)}</b>
              <div style={{ height: 56, width: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}><div style={{ width: '62%', borderRadius: '4px 4px 0 0', background: '#9CC5B9', height: Math.max(3, (Math.max(0, r.bal) / maxBal) * 56) }} /></div>
              <span style={{ fontSize: 11 }}>{kmoney(r.bal)}</span>
              {r.events.map((e, j) => <span key={j} style={{ fontSize: 10, lineHeight: 1.3, textAlign: 'center', borderRadius: 6, padding: '3px 4px', width: '100%', background: e.good ? '#E3EFEB' : '#FDE3E1', color: e.good ? '#1E5B4F' : '#B4302A' }}>{e.t}</span>)}
            </div>
          ))}
        </div></div>
      </section>
      <section className="stack" style={{ gap: 10 }}>
        <h2 className="ttl">คำแนะนำจากข้อมูลของคุณ</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 12 }}>
          {tips.map((t, i) => <div key={i} style={{ borderRadius: 14, padding: '14px 16px', background: TONE[t.tone][0], border: `1px solid ${TONE[t.tone][1]}` }}><b style={{ fontSize: 14, color: TONE[t.tone][2] }}>{t.title}</b><p style={{ fontSize: 13, color: '#45433F', marginTop: 4, lineHeight: 1.5 }}>{t.body}</p></div>)}
        </div>
      </section>
      <section className="card" style={{ padding: '18px 0 4px' }}>
        <div className="row" style={{ padding: '0 20px 10px' }}><h2 className="ttl grow">ตารางเงินเข้า–ออก {thMonthShort(months[0])}</h2><span className="sub">เรียงตามวันที่ต้องจ่าย</span></div>
        {schedRows.length === 0 ? <div style={{ padding: '0 20px 16px' }}><Empty>ใส่รายรับ (พร้อมวันเงินเข้า) และรายจ่ายประจำ เพื่อดูตาราง</Empty></div> : (
          <div className="tw"><table className="tbl" style={{ minWidth: 520 }}>
            <thead><tr><th>วันที่</th><th>รายการ</th><th style={{ textAlign: 'right' }}>เข้า / ออก</th><th style={{ textAlign: 'right' }}>คงเหลือสะสมในเดือน</th></tr></thead>
            <tbody>{schedRows.map((r, i) => <tr key={i}><td><b>{r.day}</b></td><td>{r.name}<div className="sub">{r.sub}</div></td><td style={{ textAlign: 'right', fontWeight: 600, color: r.amt > 0 ? '#1F7A44' : undefined }}>{r.amt > 0 ? '+' : ''}{money(r.amt)}</td><td style={{ textAlign: 'right', fontWeight: 700, color: r.run < 0 ? '#B4302A' : '#1D1C1A' }}>{money(r.run)}</td></tr>)}</tbody>
          </table></div>
        )}
      </section>
      <div className="row wrap" style={{ alignItems: 'flex-start', gap: 16 }}>
        <section className="card stack" style={{ flex: '1 1 340px', gap: 4 }}>
          <div className="row" style={{ marginBottom: 8 }}><h2 className="ttl grow">รายรับ & เงินก้อนพิเศษ</h2><button className="btn sm" onClick={() => setForm({ t: 'item' })}>+ เพิ่ม</button></div>
          {items.length === 0 && <Empty>ยังไม่มีรายรับ</Empty>}
          {items.map((i) => (
            <button key={i.id} className="row" onClick={() => setForm({ t: 'item', row: i })} style={{ padding: '10px 0', borderTop: '1px solid var(--border)', background: 'none', borderLeft: 0, borderRight: 0, borderBottom: 0, textAlign: 'left', cursor: 'pointer' }}>
              <div className="grow"><b style={{ fontSize: 14 }}>{i.name}</b><p className="sub">{i.kind === 'income' ? `รายรับ / เดือน · เข้าทุกวันที่ ${i.pay_day ?? '—'}` : i.kind === 'oneoff' ? `ก้อนพิเศษ · ${i.month ? thMonthShort(new Date(i.month + 'T00:00')) : ''}` : 'รายจ่าย / เดือน'}{i.note ? ` · ${i.note}` : ''}</p></div>
              <b style={{ color: i.kind === 'income' || (i.kind === 'oneoff' && Number(i.amount) > 0) ? '#1F7A44' : undefined }}>{money(i.amount)}</b>
            </button>))}
        </section>
        <section className="card stack" style={{ flex: '1 1 340px', gap: 4 }}>
          <div className="row" style={{ marginBottom: 8 }}><h2 className="ttl grow">รายจ่ายประจำ & ผ่อนของฉัน</h2><button className="btn sm" onClick={() => setAddExp(true)}>+ ส่วนตัว</button></div>
          {personalStreams.length + houseStreams.length + personalOneoffs.length === 0 && <Empty>ยังไม่มีรายจ่าย</Empty>}
          {personalStreams.length > 0 && <p className="sub" style={{ fontWeight: 600, marginTop: 4 }}>ส่วนตัว</p>}
          {personalStreams.map(streamRow)}
          {houseStreams.length > 0 && <p className="sub" style={{ fontWeight: 600, marginTop: 10 }}>ส่วนแบ่งค่าใช้จ่ายบ้าน (ถูกแท็กชื่อ)</p>}
          {houseStreams.map(streamRow)}
          {personalOneoffs.length > 0 && <p className="sub" style={{ fontWeight: 600, marginTop: 10 }}>รายจ่ายครั้งเดียวที่กำลังจะถึง</p>}
          {personalOneoffs.map((e) => <Link key={e.id} to="/expenses?scope=personal" className="row" style={{ padding: '10px 0', borderTop: '1px solid var(--border)', textDecoration: 'none', color: 'inherit' }}><div className="grow"><b style={{ fontSize: 14 }}>{e.title}</b><p className="sub">{thMonthShort(new Date(e.due_date + 'T00:00'))}</p></div><b>{money(e.amount)}</b></Link>)}
        </section>
      </div>
      <div className="row wrap" style={{ alignItems: 'flex-start', gap: 16 }}>
        <section className="card stack" style={{ flex: '1 1 300px', gap: 12 }}>
          <div className="row"><h2 className="ttl grow">งบรายหมวด</h2><button className="btn sm" onClick={() => setForm({ t: 'budget' })}>+ งบ</button></div>
          {budgets.length === 0 && <p className="m" style={{ fontSize: 14 }}>ยังไม่ได้ตั้งงบ</p>}
          {budgets.map((b) => { const r = Number(b.spent) / Math.max(1, Number(b.limit_amount)); return (
            <button key={b.id} className="stack" onClick={() => setForm({ t: 'budget', row: b })} style={{ gap: 5, background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer' }}>
              <div className="row" style={{ fontSize: 13 }}><span className="grow">{b.name}</span><span>{money(b.spent)} / {money(b.limit_amount)}</span></div>
              <div className="bar"><span style={{ width: `${Math.min(100, r * 100)}%`, background: r > 1 ? '#D6453D' : r > 0.85 ? '#E0A21F' : '#3F7D6F' }} /></div>
            </button>); })}
        </section>
        <section className="card stack" style={{ flex: '1 1 300px', gap: 12 }}>
          <div className="row"><h2 className="ttl grow">เป้าหมายเงินเก็บ</h2><button className="btn sm" onClick={() => setForm({ t: 'goal' })}>+ เป้า</button></div>
          {goals.length === 0 && <p className="m" style={{ fontSize: 14 }}>ยังไม่มีเป้าหมาย</p>}
          {goals.map((g) => { const left = Number(g.target) - Number(g.have); return (
            <button key={g.id} className="stack" onClick={() => setForm({ t: 'goal', row: g })} style={{ gap: 6, padding: 12, borderRadius: 12, background: 'var(--bg)', border: 0, textAlign: 'left', cursor: 'pointer' }}>
              <div className="row"><b className="grow" style={{ fontSize: 14 }}>{g.name}</b><span className="sub">{g.by_text}</span></div>
              <div className="bar" style={{ background: '#E3E0D8' }}><span style={{ width: `${Math.min(100, (Number(g.have) / Math.max(1, Number(g.target))) * 100)}%` }} /></div>
              <div className="row" style={{ fontSize: 12 }}><span className="grow">{money(g.have)} / {money(g.target)}</span><b>{left <= 0 ? 'ถึงเป้าแล้ว' : `ถึงเป้าในราว ${Math.ceil(left / avgSurplus)} เดือน`}</b></div>
            </button>); })}
        </section>
      </div>
      {editExp && <EntityForm title="แก้ไขรายจ่ายส่วนตัว" fields={EXP_EDIT} initial={editExp} onClose={() => setEditExp(null)}
        onSubmit={async (v) => { must(await supabase.from('hm_expenses').update(v).eq('id', editExp.id)); await reloadE(); }}
        onDelete={async () => { must(await supabase.from('hm_expenses').delete().eq('id', editExp.id)); await reloadE(); }} />}
      {addExp && <AddExpense initialScope="personal" initialKind="recurring" onClose={() => setAddExp(false)} onSaved={reloadE} />}
      {form && <EntityForm title={form.row ? 'แก้ไข' : form.t === 'item' ? 'เพิ่มรายรับ / ก้อนพิเศษ' : form.t === 'budget' ? 'ตั้งงบหมวด' : 'เพิ่มเป้าหมาย'} initial={form.row ?? (form.t === 'item' ? { kind: 'income' } : {})} onClose={() => setForm(null)} onSubmit={submitForm} onDelete={form.row ? del : undefined}
        fields={form.t === 'item' ? ITEM_FIELDS : form.t === 'budget' ? [{ key: 'name', label: 'หมวด', required: true }, { key: 'limit_amount', label: 'งบต่อเดือน', type: 'number', required: true }, { key: 'spent', label: 'ใช้ไปแล้วเดือนนี้', type: 'number' }] : [{ key: 'name', label: 'ชื่อเป้าหมาย', required: true }, { key: 'target', label: 'เป้า (บาท)', type: 'number', required: true }, { key: 'have', label: 'มีแล้ว (บาท)', type: 'number' }, { key: 'by_text', label: 'ภายในเมื่อไหร่', placeholder: 'ต.ค. 2570' }]} />}
    </Page>
  );
}
