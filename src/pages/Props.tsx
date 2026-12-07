import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useHouse, useRows } from '../lib/house';
import { supabase, errMsg } from '../lib/supabase';
import { addMonths, daysUntil, dueLabel, money, thDate, thMonthShort, thShort, parseISO, todayISO } from '../lib/format';
import type { Prop, PropDoc, PropLease, PropLoan, PropTx } from '../lib/types';
import { DOC_CATS, PROP_STATUS, TX_IN, TX_OUT, activeLease, activeLoans, leaseEndingSoon, loanBalance, loanPayment, monthKey, payoffDate, refinanceSoon, rentDue, rentPaidFor, unitLabel, unitMonthly } from '../lib/props';
import { Empty, EntityForm, Icon, IconBox, Page, Tag, must, type Field } from '../components/ui';
import { CountUp } from '../components/CountUp';
import { useDialog } from '../components/dialog';
import { celebrate } from '../lib/celebrate';
import { compressImage, fmtSize } from '../lib/image';

const pct = (n: number | null) => (n == null ? '—' : `${n.toFixed(1)}%`);
const opt = (xs: string[]) => xs.map((x) => ({ value: x, label: x }));

/** All portfolio data for the signed-in person (private: RLS = owner only). */
export function usePortfolio() {
  const [props, rP, loading] = useRows<Prop>('hm_props', { scope: 'user', order: 'created_at' });
  const [loans, rL] = useRows<PropLoan>('hm_prop_loans', { scope: 'user', order: 'start_date' });
  const [leases, rLe] = useRows<PropLease>('hm_prop_leases', { scope: 'user', order: 'start_date', asc: false });
  const [tx, rT] = useRows<PropTx>('hm_prop_tx', { scope: 'user', order: 'tx_date', asc: false });
  const [docs, rD] = useRows<PropDoc>('hm_prop_docs', { scope: 'user', order: 'created_at', asc: false });
  return { props, loans, leases, tx, docs, loading, reload: () => Promise.all([rP(), rL(), rLe(), rT(), rD()]), reloadDocs: rD, reloadTx: rT };
}

async function recordRent(l: PropLease, month = monthKey()) {
  must(await supabase.from('hm_prop_tx').insert({ prop_id: l.prop_id, lease_id: l.id, kind: 'in', category: 'ค่าเช่า', amount: l.rent, tx_date: todayISO(), for_month: month }));
}

/** Portfolio to-dos for the home page: unpaid rent, leases ending, refinance windows. */
export function PropTodos({ onCount }: { onCount?: (n: number) => void } = {}) {
  const { toast } = useHouse();
  const { props, leases, loans, tx, reloadTx } = usePortfolio();
  const name = (id: string) => { const p = props.find((x) => x.id === id); return p ? unitLabel(p) : ''; };
  const rent = leases.filter((l) => rentDue(l) && !rentPaidFor(tx, l.id));
  const ending = leases.filter((l) => leaseEndingSoon(l, 45));
  const refi = loans.filter((l) => refinanceSoon(l, 60));
  const n = rent.length + ending.length + refi.length;
  useEffect(() => { onCount?.(n); }, [n, onCount]);
  if (!n) return null;
  return (
    <div className="stack" style={{ gap: 10 }}>
      {rent.map((l) => (
        <div key={l.id} className="task" style={{ flexWrap: 'wrap' }}>
          <IconBox name="home" color="#7A4FD6" />
          <div style={{ flex: '1 1 220px' }}><b style={{ fontSize: 17 }}>ค่าเช่า {thMonthShort(new Date())} {money(l.rent)} ได้รับหรือยัง?</b><div className="sub" style={{ fontSize: 14 }}>{name(l.prop_id)} · {l.tenant_name}{l.pay_day ? ` · จ่ายทุกวันที่ ${l.pay_day}` : ''}</div></div>
          <button className="btn pr" style={{ marginLeft: 'auto' }} onClick={async () => { try { await recordRent(l); celebrate(); toast('บันทึกค่าเช่าแล้ว'); await reloadTx(); } catch (x) { toast(errMsg(x)); } }}><Icon name="check" size={20} sw={2.6} />ได้รับแล้ว</button>
        </div>))}
      {ending.map((l) => { const d = dueLabel(l.end_date); return (
        <Link key={'e' + l.id} to={`/props/${l.prop_id}?tab=lease`} className="task" style={{ textDecoration: 'none', color: 'inherit' }}>
          <IconBox name="calendar" color="#7A4FD6" />
          <div className="grow" style={{ minWidth: 0 }}><b style={{ fontSize: 17 }}>สัญญาเช่าใกล้หมด</b><div className="sub" style={{ fontSize: 14 }}>{name(l.prop_id)} · {l.tenant_name}</div><div style={{ fontSize: 14, fontWeight: 600, color: d.color }}>หมด {thShort(l.end_date!)} ({d.text})</div></div>
          <Icon name="right" size={24} />
        </Link>); })}
      {refi.map((l) => (
        <Link key={'r' + l.id} to={`/props/${l.prop_id}?tab=loan`} className="task" style={{ textDecoration: 'none', color: 'inherit' }}>
          <IconBox name="card" color="#7A4FD6" />
          <div className="grow" style={{ minWidth: 0 }}><b style={{ fontSize: 17 }}>ถึงเวลาดูรีไฟแนนซ์</b><div className="sub" style={{ fontSize: 14 }}>{name(l.prop_id)}</div><div className="sub" style={{ fontSize: 14 }}>{l.bank} ดอกเบี้ยพิเศษหมด {thShort(l.fixed_until!)}</div></div>
          <Icon name="right" size={24} />
        </Link>))}
    </div>
  );
}

const PROP_FIELDS: Field[] = [
  { key: 'name', label: 'ชื่อโครงการ', required: true, full: true, placeholder: 'เช่น Life Asoke Rama 9' },
  { key: 'unit_no', label: 'เลขห้อง', placeholder: 'เช่น 12/345' }, { key: 'status', label: 'สถานะ', type: 'select', options: Object.entries(PROP_STATUS).map(([v, s]) => ({ value: v, label: s.label })) },
  { key: 'purchase_price', label: 'ราคาซื้อ (บาท)', type: 'number' }, { key: 'size_sqm', label: 'ขนาด (ตร.ม.)', type: 'number' },
  { key: 'room_type', label: 'แบบห้อง', placeholder: 'เช่น 1 ห้องนอน', more: true }, { key: 'building', label: 'อาคาร', more: true }, { key: 'floor', label: 'ชั้น', more: true },
  { key: 'location', label: 'ทำเล / ที่อยู่', full: true, more: true, placeholder: 'เช่น ใกล้ MRT พระราม 9' }, { key: 'developer', label: 'ผู้พัฒนาโครงการ', more: true },
  { key: 'est_value', label: 'มูลค่าตลาดตอนนี้ (บาท)', type: 'number', more: true, hint: 'ประเมินคร่าวๆ ไว้ดูกำไร' },
  { key: 'booking_date', label: 'วันจอง', type: 'date', more: true }, { key: 'contract_date', label: 'วันทำสัญญา', type: 'date', more: true }, { key: 'transfer_date', label: 'วันโอน', type: 'date', more: true },
  { key: 'common_fee_year', label: 'ค่าส่วนกลางต่อปี (บาท)', type: 'number', more: true }, { key: 'sinking_fund', label: 'กองทุนส่วนกลาง (บาท)', type: 'number', more: true },
  { key: 'notes', label: 'บันทึก', type: 'textarea', more: true },
];

export function PropsPage() {
  const { props, loans, leases, tx, loading, reload } = usePortfolio();
  const [adding, setAdding] = useState(false);
  const nav = useNavigate();
  const live = props.filter((p) => p.status !== 'sold');
  const totals = useMemo(() => {
    let rent = 0, loan = 0, fee = 0, value = 0, price = 0, debt = 0, rented = 0;
    for (const p of live) {
      const m = unitMonthly(p, leases, loans); rent += m.rent; loan += m.loan; fee += m.fee;
      value += Number(p.est_value ?? p.purchase_price ?? 0); price += Number(p.purchase_price ?? 0);
      debt += activeLoans(loans, p.id).reduce((t, l) => t + loanBalance(l).value, 0);
      if (activeLease(leases, p.id)) rented++;
    }
    return { rent, loan, fee, net: rent - loan - fee, value, price, debt, equity: value - debt, rented, yieldPct: price ? (rent * 12) / price * 100 : null };
  }, [live, leases, loans]);
  const year = String(new Date().getFullYear());
  const yearIn = tx.filter((t) => t.kind === 'in' && t.tx_date.startsWith(year)).reduce((s, t) => s + Number(t.amount), 0);
  const yearOut = tx.filter((t) => t.kind === 'out' && t.tx_date.startsWith(year)).reduce((s, t) => s + Number(t.amount), 0);

  return (
    <Page title="พอร์ตอสังหาฯ ของฉัน" sub="คอนโดปล่อยเช่า สินเชื่อ ผู้เช่า และเอกสาร · เห็นคนเดียว"
      help={<>1) กด <b>"เพิ่มห้อง"</b> ใส่ชื่อโครงการ เลขห้อง ราคาซื้อ<br />2) แตะที่ห้อง แล้วเพิ่ม <b>สินเชื่อธนาคาร</b>, <b>ผู้เช่า</b> และ <b>อัปโหลดเอกสาร</b> (PDF หรือรูปถ่าย)<br />ระบบจะคำนวณผลตอบแทน (yield) กระแสเงินสดต่อเดือน หนี้คงเหลือ และเตือนเวลาค่าเช่ายังไม่เข้า สัญญาใกล้หมด หรือถึงเวลารีไฟแนนซ์<br />ข้อมูลส่วนนี้ <b>คนอื่นในบ้านมองไม่เห็น</b></>}
      action={<button className="btn warm lg" onClick={() => setAdding(true)}><Icon name="plus" size={22} color="#fff" sw={2.4} />เพิ่มห้อง</button>}>
      <span className="row" style={{ gap: 6, fontSize: 14, fontWeight: 600, color: 'var(--primary)', background: 'var(--primary-soft)', borderRadius: 999, padding: '4px 12px', alignSelf: 'flex-start' }}><Icon name="lock" size={16} />ส่วนตัว · คนอื่นในบ้านไม่เห็น</span>

      {live.length > 0 && (
        <section className="card stack" style={{ gap: 14, background: 'linear-gradient(135deg, #F1ECFB, #FFF)' }}>
          <div className="row wrap" style={{ gap: 6 }}><h2 className="ttl grow">ภาพรวมพอร์ต</h2><span className="sub">{live.length} ห้อง · มีผู้เช่า {totals.rented} ห้อง</span></div>
          <div>
            <p className="m">กระแสเงินสดสุทธิต่อเดือน (ค่าเช่า − ค่างวด − ค่าส่วนกลาง)</p>
            <b style={{ fontSize: 34, color: totals.net >= 0 ? 'var(--ok)' : 'var(--danger)' }}>{totals.net < 0 ? '−' : '+'}<CountUp value={Math.abs(totals.net)} format={money} /></b>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
            {[['ค่าเช่ารวม / เดือน', money(totals.rent), 'var(--ok)'], ['ค่างวดธนาคาร / เดือน', money(totals.loan), undefined], ['Gross yield เฉลี่ย', pct(totals.yieldPct), '#5B33A8'],
              ['มูลค่าพอร์ต', money(totals.value), undefined], ['หนี้คงเหลือ (ประมาณ)', money(totals.debt), 'var(--danger)'], ['ส่วนของเรา (มูลค่า − หนี้)', money(totals.equity), 'var(--primary)']].map(([l, v, c]) => (
              <div key={l} style={{ background: '#fff', borderRadius: 14, padding: 12, border: '1px solid var(--border)' }}><p className="sub" style={{ fontSize: 13 }}>{l}</p><b style={{ fontSize: 19, color: c }}>{v}</b></div>))}
          </div>
          <p className="sub">ปี {Number(year) + 543}: รับจริง {money(yearIn)} · จ่ายจริง {money(yearOut)} (จากที่บันทึกในแต่ละห้อง)</p>
        </section>
      )}

      <PropTodos />

      {!loading && props.length === 0 && <Empty mood="happy" action={<button className="btn pr" onClick={() => setAdding(true)}><Icon name="plus" size={20} />เพิ่มห้องแรก</button>}>ยังไม่มีห้องในพอร์ต เริ่มจากเพิ่มคอนโดห้องแรกได้เลย</Empty>}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 }}>
        {props.map((p) => {
          const m = unitMonthly(p, leases, loans); const lease = activeLease(leases, p.id); const st = PROP_STATUS[p.status];
          const unpaid = lease && rentDue(lease) && !rentPaidFor(tx, lease.id);
          return (
            <button key={p.id} className="card stack" onClick={() => nav(`/props/${p.id}`)} style={{ gap: 10, textAlign: 'left', cursor: 'pointer', font: 'inherit', opacity: p.status === 'sold' ? 0.6 : 1 }}>
              <span className="row" style={{ gap: 12 }}><IconBox name="home" color="#7A4FD6" size={48} />
                <span className="grow" style={{ minWidth: 0 }}><b style={{ display: 'block', fontSize: 18 }}>{p.name}</b><span className="sub">{[p.unit_no && `ห้อง ${p.unit_no}`, p.size_sqm && `${p.size_sqm} ตร.ม.`, p.room_type].filter(Boolean).join(' · ') || '—'}</span></span>
                <Tag text={lease ? 'มีผู้เช่า' : st.label} color={lease ? PROP_STATUS.rented.color : st.color} bg={lease ? PROP_STATUS.rented.bg : st.bg} /></span>
              <span style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                <span><span className="sub" style={{ display: 'block' }}>ค่าเช่า</span><b style={{ color: 'var(--ok)' }}>{m.rent ? money(m.rent) : '—'}</b></span>
                <span><span className="sub" style={{ display: 'block' }}>ค่างวด</span><b>{m.loan ? money(Math.round(m.loan)) : '—'}</b></span>
                <span><span className="sub" style={{ display: 'block' }}>เหลือ/เดือน</span><b style={{ color: m.net >= 0 ? 'var(--ok)' : 'var(--danger)' }}>{m.rent || m.loan ? money(Math.round(m.net)) : '—'}</b></span>
              </span>
              <span className="row wrap" style={{ gap: 8, fontSize: 14 }}>
                {m.grossYield != null && <span className="st" style={{ background: '#EDE6FB', color: '#5B33A8' }}>Yield {pct(m.grossYield)}</span>}
                {lease && <span className="sub">{lease.tenant_name}{lease.end_date ? ` · หมดสัญญา ${thShort(lease.end_date)}` : ''}</span>}
                {unpaid && <span className="st" style={{ background: '#FDE3E1', color: '#A62E25' }}>ค่าเช่าเดือนนี้ยังไม่เข้า</span>}
              </span>
            </button>);
        })}
      </section>
      {adding && <EntityForm title="เพิ่มห้อง" fields={PROP_FIELDS} initial={{ status: 'owned' }} onClose={() => setAdding(false)}
        onSubmit={async (v) => { const p = must(await supabase.from('hm_props').insert(v).select().single()) as Prop; await reload(); nav(`/props/${p.id}`); }} />}
    </Page>
  );
}

type Tab = 'info' | 'loan' | 'lease' | 'money' | 'docs';
export function PropDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { toast } = useHouse();
  const dialog = useDialog();
  const data = usePortfolio();
  const { props, loans, leases, tx, docs, loading, reload } = data;
  const p = props.find((x) => x.id === id);
  const initialTab = (new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('tab') as Tab) || 'info';
  const [tab, setTab] = useState<Tab>(initialTab);
  const [form, setForm] = useState<null | { t: 'prop' } | { t: 'loan'; row?: PropLoan } | { t: 'lease'; row?: PropLease } | { t: 'tx'; row?: PropTx; kind?: 'in' | 'out' }>(null);
  if (!p) return loading ? <p className="m">กำลังโหลด…</p> : <Empty action={<Link to="/props" className="btn pr">กลับไปพอร์ต</Link>}>ไม่พบห้องนี้</Empty>;
  const m = unitMonthly(p, leases, loans);
  const myLoans = loans.filter((l) => l.prop_id === p.id); const myLeases = leases.filter((l) => l.prop_id === p.id);
  const myTx = tx.filter((t) => t.prop_id === p.id); const myDocs = docs.filter((d) => d.prop_id === p.id);
  const lease = activeLease(leases, p.id);
  const st = PROP_STATUS[lease ? 'rented' : p.status];

  const LOAN_FIELDS: Field[] = [
    { key: 'bank', label: 'ธนาคาร', required: true, placeholder: 'เช่น กสิกรไทย' }, { key: 'amount', label: 'วงเงินกู้ (บาท)', type: 'number', required: true },
    { key: 'rate', label: 'ดอกเบี้ยตอนนี้ (% ต่อปี)', type: 'number', placeholder: '3.5' }, { key: 'term_years', label: 'ระยะเวลากู้ (ปี)', type: 'number', placeholder: '30' },
    { key: 'monthly_payment', label: 'ค่างวดต่อเดือน (บาท)', type: 'number', hint: 'เว้นว่างได้ ระบบคำนวณจากดอกเบี้ยและระยะเวลาให้' }, { key: 'pay_day', label: 'จ่ายทุกวันที่', type: 'number' },
    { key: 'start_date', label: 'เริ่มผ่อนวันที่', type: 'date' }, { key: 'fixed_until', label: 'ดอกเบี้ยพิเศษหมดวันที่', type: 'date', hint: 'มักเป็น 3 ปีแรก ระบบจะเตือนให้ดูรีไฟแนนซ์' },
    { key: 'balance', label: 'หนี้คงเหลือตามใบแจ้งยอด (บาท)', type: 'number', more: true, hint: 'ถ้าใส่ จะแม่นกว่าการประมาณ' }, { key: 'balance_as_of', label: 'ยอดคงเหลือ ณ วันที่', type: 'date', more: true },
    { key: 'account_no', label: 'เลขที่บัญชีสินเชื่อ', more: true }, { key: 'insurance', label: 'ประกัน (MRTA / อัคคีภัย)', more: true },
    { key: 'active', label: 'สถานะ', type: 'select', more: true, options: [{ value: 'true', label: 'กำลังผ่อน' }, { value: 'false', label: 'ปิดแล้ว / รีไฟแนนซ์ไปแล้ว' }] },
    { key: 'notes', label: 'บันทึก', type: 'textarea', more: true },
  ];
  const LEASE_FIELDS: Field[] = [
    { key: 'tenant_name', label: 'ชื่อผู้เช่า', required: true }, { key: 'tenant_phone', label: 'เบอร์โทร', type: 'tel' },
    { key: 'rent', label: 'ค่าเช่าต่อเดือน (บาท)', type: 'number', required: true }, { key: 'pay_day', label: 'จ่ายค่าเช่าทุกวันที่', type: 'number', placeholder: '5' },
    { key: 'start_date', label: 'เริ่มสัญญา', type: 'date', required: true }, { key: 'end_date', label: 'สิ้นสุดสัญญา', type: 'date', hint: 'ระบบจะเตือนก่อนหมด 45 วัน' },
    { key: 'deposit', label: 'เงินประกัน (บาท)', type: 'number' }, { key: 'advance', label: 'ค่าเช่าล่วงหน้า (บาท)', type: 'number', more: true },
    { key: 'tenant_line', label: 'LINE ผู้เช่า', more: true }, { key: 'agent', label: 'นายหน้า / เอเจนต์', more: true }, { key: 'agent_fee', label: 'ค่านายหน้า (บาท)', type: 'number', more: true },
    { key: 'active', label: 'สถานะ', type: 'select', more: true, options: [{ value: 'true', label: 'ยังเช่าอยู่' }, { value: 'false', label: 'ย้ายออกแล้ว' }] },
    { key: 'notes', label: 'บันทึก', type: 'textarea', more: true },
  ];
  const TX_FIELDS = (kind: 'in' | 'out'): Field[] => [
    { key: 'category', label: 'หมวด', type: 'select', options: opt(kind === 'in' ? TX_IN : TX_OUT) }, { key: 'amount', label: 'จำนวนเงิน (บาท)', type: 'number', required: true },
    { key: 'tx_date', label: 'วันที่', type: 'date', required: true }, { key: 'note', label: 'บันทึก', placeholder: kind === 'in' ? 'เช่น ค่าเช่าเดือน ธ.ค.' : 'เช่น เปลี่ยนแอร์' },
  ];
  const bool = (v: Record<string, any>) => { if (typeof v.active === 'string') v.active = v.active !== 'false'; return v; };
  const tabs: [Tab, string, number?][] = [['info', 'ข้อมูลห้อง'], ['loan', 'สินเชื่อ', myLoans.length], ['lease', 'ผู้เช่า & ค่าเช่า', myLeases.length], ['money', 'รายรับ-รายจ่าย', myTx.length], ['docs', 'เอกสาร', myDocs.length]];
  const setTabUrl = (t: Tab) => { setTab(t); window.history.replaceState(null, '', `#/props/${p.id}?tab=${t}`); };

  return (
    <>
      <header className="topbar">
        <Link to="/props" className="btn icon-btn" aria-label="กลับไปพอร์ต"><Icon name="left" /></Link>
        <div style={{ flex: '1 1 220px', minWidth: 0 }}><h1 style={{ fontSize: 26 }}>{p.name}</h1><p className="m" style={{ fontSize: 16 }}>{[p.unit_no && `ห้อง ${p.unit_no}`, p.building && `อาคาร ${p.building}`, p.floor && `ชั้น ${p.floor}`, p.size_sqm && `${p.size_sqm} ตร.ม.`].filter(Boolean).join(' · ')}</p></div>
        <Tag text={st.label} color={st.color} bg={st.bg} />
        <button className="btn" onClick={() => setForm({ t: 'prop' })}><Icon name="edit" size={18} />แก้ไขข้อมูลห้อง</button>
      </header>
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
        {[['ค่าเช่า / เดือน', m.rent ? money(m.rent) : '—', 'var(--ok)'], ['ค่างวด / เดือน', m.loan ? money(Math.round(m.loan)) : '—', undefined], ['เหลือ / เดือน', m.rent || m.loan ? money(Math.round(m.net)) : '—', m.net >= 0 ? 'var(--ok)' : 'var(--danger)'], ['Gross yield', pct(m.grossYield), '#5B33A8']].map(([l, v, c]) => (
          <div key={l} className="card" style={{ padding: 14 }}><p className="sub" style={{ fontSize: 13 }}>{l}</p><b style={{ fontSize: 21, color: c }}>{v}</b></div>))}
      </section>
      <div className="tabs" role="tablist">{tabs.map(([k, l, n]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTabUrl(k)}>{l}{n ? ` (${n})` : ''}</button>)}</div>

      {tab === 'info' && (
        <section key="info" className="card stack month-swap" style={{ gap: 12 }}>
          <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'minmax(120px, 40%) 1fr', gap: '10px 12px', fontSize: 16 }}>
            {([['ราคาซื้อ', p.purchase_price != null ? money(p.purchase_price) : '—'], ['มูลค่าตลาดตอนนี้', p.est_value != null ? money(p.est_value) : '—'],
              ['ราคาต่อ ตร.ม.', p.purchase_price && p.size_sqm ? money(Math.round(Number(p.purchase_price) / Number(p.size_sqm))) : '—'],
              ['แบบห้อง', p.room_type ?? '—'], ['ทำเล', p.location ?? '—'], ['ผู้พัฒนาโครงการ', p.developer ?? '—'],
              ['วันจอง', thDate(p.booking_date)], ['วันทำสัญญา', thDate(p.contract_date)], ['วันโอน', thDate(p.transfer_date)],
              ['ค่าส่วนกลาง', p.common_fee_year != null ? `${money(p.common_fee_year)} / ปี (≈ ${money(Math.round(Number(p.common_fee_year) / 12))} / เดือน)` : '—'],
              ['กองทุนส่วนกลาง', p.sinking_fund != null ? money(p.sinking_fund) : '—']] as [string, string][]).map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt className="m">{k}</dt><dd style={{ margin: 0, fontWeight: 600 }}>{v}</dd></div>)}
          </dl>
          {p.est_value != null && p.purchase_price != null && <p style={{ fontSize: 15, fontWeight: 600, color: Number(p.est_value) >= Number(p.purchase_price) ? 'var(--ok)' : 'var(--danger)' }}>มูลค่าเพิ่มขึ้น {money(Number(p.est_value) - Number(p.purchase_price))} ({((Number(p.est_value) / Number(p.purchase_price) - 1) * 100).toFixed(1)}%)</p>}
          {p.notes && <p style={{ whiteSpace: 'pre-line' }}>{p.notes}</p>}
        </section>
      )}

      {tab === 'loan' && (
        <section key="loan" className="stack month-swap" style={{ gap: 12 }}>
          <button className="btn pr" style={{ alignSelf: 'flex-start' }} onClick={() => setForm({ t: 'loan' })}><Icon name="plus" size={20} />เพิ่มสินเชื่อ</button>
          {myLoans.length === 0 && <Empty>ยังไม่มีข้อมูลสินเชื่อ ถ้าซื้อเงินสดก็ข้ามได้เลย</Empty>}
          {myLoans.map((l) => { const bal = loanBalance(l); const pay = loanPayment(l); const off = payoffDate(l); const refi = refinanceSoon(l);
            return (
              <article key={l.id} className="card stack" style={{ gap: 10, opacity: l.active ? 1 : 0.6 }}>
                <div className="row wrap"><IconBox name="card" color="#2F6FDE" size={44} /><div className="grow"><b style={{ fontSize: 18 }}>{l.bank}</b><div className="sub">วงเงิน {money(l.amount)}{l.rate != null ? ` · ดอกเบี้ย ${l.rate}%` : ''}{l.term_years ? ` · ${l.term_years} ปี` : ''}{!l.active ? ' · ปิดแล้ว' : ''}</div></div>
                  <button className="btn sm" onClick={() => setForm({ t: 'loan', row: l })}><Icon name="edit" size={18} />แก้ไข</button></div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                  <div><p className="sub">ค่างวด / เดือน</p><b style={{ fontSize: 18 }}>{pay ? money(Math.round(pay)) : '—'}</b>{!l.monthly_payment && pay > 0 && <p className="sub" style={{ fontSize: 12 }}>(คำนวณให้)</p>}</div>
                  <div><p className="sub">หนี้คงเหลือ{bal.estimated ? ' (ประมาณ)' : ''}</p><b style={{ fontSize: 18, color: 'var(--danger)' }}>{money(Math.round(bal.value))}</b></div>
                  <div><p className="sub">จ่ายไปแล้ว</p><b style={{ fontSize: 18 }}>{Math.max(0, Math.round((1 - bal.value / Number(l.amount)) * 100))}%</b></div>
                  <div><p className="sub">ผ่อนหมดประมาณ</p><b style={{ fontSize: 18 }}>{off ? thMonthShort(parseISO(off)) : '—'}</b></div>
                </div>
                <div className="bar"><span style={{ width: `${Math.max(0, Math.min(100, (1 - bal.value / Number(l.amount)) * 100))}%`, background: '#2F6FDE' }} /></div>
                <p className="m" style={{ fontSize: 15 }}>{l.pay_day ? `จ่ายทุกวันที่ ${l.pay_day} · ` : ''}เริ่ม {thDate(l.start_date)}{l.account_no ? ` · บัญชี ${l.account_no}` : ''}{l.insurance ? ` · ${l.insurance}` : ''}</p>
                {l.fixed_until && <p style={{ fontWeight: 600, color: refi ? 'var(--warn)' : 'var(--muted)', fontSize: 15 }}>{refi ? '⚠️ ' : ''}ดอกเบี้ยพิเศษหมด {thDate(l.fixed_until)}{refi ? ' — ถึงเวลาเทียบดอกเบี้ย / รีไฟแนนซ์' : ` (อีก ${Math.round(daysUntil(l.fixed_until) / 30)} เดือน)`}</p>}
                {l.notes && <p className="sub">{l.notes}</p>}
              </article>); })}
          <p className="sub" style={{ fontSize: 13 }}>หนี้คงเหลือเป็นการประมาณจากดอกเบี้ยและค่างวดคงที่ ใส่ยอดจากใบแจ้งยอดธนาคารในช่อง "หนี้คงเหลือ" เพื่อให้แม่นขึ้น</p>
        </section>
      )}

      {tab === 'lease' && (
        <section key="lease" className="stack month-swap" style={{ gap: 12 }}>
          <button className="btn pr" style={{ alignSelf: 'flex-start' }} onClick={() => setForm({ t: 'lease' })}><Icon name="plus" size={20} />เพิ่มผู้เช่า / สัญญาเช่า</button>
          {myLeases.length === 0 && <Empty>ยังไม่มีผู้เช่า</Empty>}
          {myLeases.map((l) => <LeaseCard key={l.id} lease={l} tx={myTx} onEdit={() => setForm({ t: 'lease', row: l })} onChanged={reload} />)}
        </section>
      )}

      {tab === 'money' && (
        <section key="money" className="stack month-swap" style={{ gap: 12 }}>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn pr" onClick={() => setForm({ t: 'tx', kind: 'in' })}><Icon name="plus" size={20} />บันทึกรายรับ</button>
            <button className="btn" onClick={() => setForm({ t: 'tx', kind: 'out' })}><Icon name="plus" size={20} />บันทึกรายจ่าย</button>
          </div>
          {(() => { const inn = myTx.filter((t) => t.kind === 'in').reduce((s, t) => s + Number(t.amount), 0); const out = myTx.filter((t) => t.kind === 'out').reduce((s, t) => s + Number(t.amount), 0);
            return <div className="grid-auto"><div className="card"><p className="m">รับทั้งหมด</p><b style={{ fontSize: 24, color: 'var(--ok)' }}>{money(inn)}</b></div><div className="card"><p className="m">จ่ายทั้งหมด</p><b style={{ fontSize: 24 }}>{money(out)}</b></div><div className="card"><p className="m">สุทธิ</p><b style={{ fontSize: 24, color: inn - out >= 0 ? 'var(--ok)' : 'var(--danger)' }}>{money(inn - out)}</b></div></div>; })()}
          {myTx.length === 0 ? <Empty>ยังไม่มีรายการ เช่น ค่าเช่าที่ได้รับ ค่าซ่อม ค่าส่วนกลาง</Empty> : (
            <div className="card stack" style={{ gap: 0, padding: '6px 16px' }}>
              {myTx.map((t, i) => (
                <button key={t.id} onClick={() => setForm({ t: 'tx', row: t, kind: t.kind })} className="row" style={{ padding: '12px 0', borderTop: i ? '1px solid var(--border)' : undefined, background: 'none', border: 0, borderTopStyle: 'solid', font: 'inherit', textAlign: 'left', cursor: 'pointer', width: '100%' }}>
                  <span style={{ width: 70, flex: 'none' }} className="sub">{thShort(t.tx_date)}</span>
                  <span className="grow" style={{ minWidth: 0 }}><b style={{ fontWeight: 600 }}>{t.category}</b>{(t.note || t.for_month) && <span className="sub" style={{ display: 'block' }}>{t.for_month ? `เดือน${thMonthShort(parseISO(t.for_month))} ` : ''}{t.note ?? ''}</span>}</span>
                  <b style={{ color: t.kind === 'in' ? 'var(--ok)' : undefined }}>{t.kind === 'in' ? '+' : '−'}{money(t.amount)}</b>
                </button>))}
            </div>)}
        </section>
      )}

      {tab === 'docs' && <DocsPanel key="docs" prop={p} docs={myDocs} onChanged={data.reloadDocs} />}

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn danger sm" onClick={async () => {
          if (!(await dialog.confirm({ title: `ลบ ${unitLabel(p)}?`, message: 'ข้อมูลสินเชื่อ ผู้เช่า รายรับ-รายจ่าย และเอกสารของห้องนี้จะถูกลบทั้งหมด กู้คืนไม่ได้', ok: 'ลบทั้งหมด', danger: true }))) return;
          try {
            if (myDocs.length) await supabase.storage.from('hm-docs').remove(myDocs.map((d) => d.file_path));
            must(await supabase.from('hm_props').delete().eq('id', p.id)); await reload(); nav('/props');
          } catch (x) { toast(errMsg(x)); }
        }}><Icon name="trash" size={18} />ลบห้องนี้</button>
      </div>

      {form?.t === 'prop' && <EntityForm title="แก้ไขข้อมูลห้อง" fields={PROP_FIELDS} initial={p} onClose={() => setForm(null)} onSubmit={async (v) => { must(await supabase.from('hm_props').update(v).eq('id', p.id)); await reload(); }} />}
      {form?.t === 'loan' && <EntityForm title={form.row ? 'แก้ไขสินเชื่อ' : 'เพิ่มสินเชื่อ'} fields={LOAN_FIELDS} initial={form.row ? { ...form.row, active: String(form.row.active) } : { active: 'true' }} onClose={() => setForm(null)} deleteLabel="ลบสินเชื่อนี้"
        onSubmit={async (v) => { bool(v); if (form.row) must(await supabase.from('hm_prop_loans').update(v).eq('id', form.row.id)); else must(await supabase.from('hm_prop_loans').insert({ ...v, prop_id: p.id })); await reload(); }}
        onDelete={form.row ? async () => { must(await supabase.from('hm_prop_loans').delete().eq('id', form.row!.id)); await reload(); } : undefined} />}
      {form?.t === 'lease' && <EntityForm title={form.row ? 'แก้ไขสัญญาเช่า' : 'เพิ่มผู้เช่า'} fields={LEASE_FIELDS} initial={form.row ? { ...form.row, active: String(form.row.active) } : { active: 'true', start_date: todayISO(), end_date: addMonths(todayISO(), 12) }} onClose={() => setForm(null)} deleteLabel="ลบสัญญาเช่านี้"
        onSubmit={async (v) => {
          bool(v);
          if (form.row) must(await supabase.from('hm_prop_leases').update(v).eq('id', form.row.id));
          else { if (v.active !== false) must(await supabase.from('hm_prop_leases').update({ active: false }).eq('prop_id', p.id).eq('active', true)); must(await supabase.from('hm_prop_leases').insert({ ...v, prop_id: p.id })); }
          const anyActive = v.active !== false || myLeases.some((x) => x.active && x.id !== form.row?.id);
          if (p.status === 'rented' || p.status === 'vacant' || p.status === 'owned') must(await supabase.from('hm_props').update({ status: anyActive ? 'rented' : 'vacant' }).eq('id', p.id));
          await reload();
        }}
        onDelete={form.row ? async () => { must(await supabase.from('hm_prop_leases').delete().eq('id', form.row!.id)); await reload(); } : undefined} />}
      {form?.t === 'tx' && <EntityForm title={form.row ? 'แก้ไขรายการ' : form.kind === 'in' ? 'บันทึกรายรับ' : 'บันทึกรายจ่าย'} fields={TX_FIELDS(form.kind ?? 'out')} initial={form.row ?? { tx_date: todayISO(), category: (form.kind === 'in' ? TX_IN : TX_OUT)[0] }} onClose={() => setForm(null)} deleteLabel="ลบรายการนี้"
        onSubmit={async (v) => { if (form.row) must(await supabase.from('hm_prop_tx').update(v).eq('id', form.row.id)); else must(await supabase.from('hm_prop_tx').insert({ ...v, kind: form.kind, prop_id: p.id })); await reload(); }}
        onDelete={form.row ? async () => { must(await supabase.from('hm_prop_tx').delete().eq('id', form.row!.id)); await reload(); } : undefined} />}
    </>
  );
}

/** Tenant + rent tracker: last months as tappable paid/unpaid boxes. */
function LeaseCard({ lease: l, tx, onEdit, onChanged }: { lease: PropLease; tx: PropTx[]; onEdit: () => void; onChanged: () => Promise<unknown> }) {
  const { toast } = useHouse();
  const dialog = useDialog();
  const months: string[] = [];
  const end = l.end_date && l.end_date < todayISO() ? l.end_date : todayISO();
  for (let d = end.slice(0, 7) + '-01'; d >= l.start_date.slice(0, 7) + '-01' && months.length < 12; d = addMonths(d, -1)) months.push(d);
  const paidRows = tx.filter((t) => t.lease_id === l.id && t.category === 'ค่าเช่า');
  const d = l.end_date ? dueLabel(l.end_date) : null;
  async function toggle(month: string) {
    const row = paidRows.find((t) => t.for_month === month);
    const label = thMonthShort(parseISO(month));
    if (row) {
      if (!(await dialog.confirm({ title: `ยกเลิกค่าเช่าเดือน${label}?`, message: 'ใช้เมื่อบันทึกผิด', ok: 'ยกเลิกรายการ', danger: true }))) return;
      const { error } = await supabase.from('hm_prop_tx').delete().eq('id', row.id); if (error) return toast(errMsg(error));
    } else {
      if (!(await dialog.confirm({ title: `ได้รับค่าเช่าเดือน${label}แล้ว?`, message: `${money(l.rent)} จาก ${l.tenant_name}`, ok: 'ได้รับแล้ว', mood: 'happy' }))) return;
      try { await recordRent(l, month); celebrate(); } catch (x) { return toast(errMsg(x)); }
    }
    await onChanged();
  }
  return (
    <article className="card stack" style={{ gap: 10, opacity: l.active ? 1 : 0.65 }}>
      <div className="row" style={{ alignItems: 'flex-start' }}><IconBox name="users" color="#7A4FD6" size={44} />
        <div className="grow" style={{ minWidth: 0 }}><b style={{ fontSize: 18 }}>{l.tenant_name}</b><div className="sub">{money(l.rent)} / เดือน{l.pay_day ? ` · จ่ายวันที่ ${l.pay_day}` : ''}{l.deposit ? ` · ประกัน ${money(l.deposit)}` : ''}{!l.active ? ' · ย้ายออกแล้ว' : ''}</div></div>
      </div>
      <div className="row wrap" style={{ gap: 8 }}>
        {l.tenant_phone && <a className="btn sm" href={`tel:${l.tenant_phone.replace(/[^0-9+]/g, '')}`}><Icon name="phone" size={18} />โทรหาผู้เช่า</a>}
        <button className="btn sm" onClick={onEdit}><Icon name="edit" size={18} />แก้ไขสัญญา</button>
      </div>
      <p className="m" style={{ fontSize: 15 }}>สัญญา {thDate(l.start_date)} – {thDate(l.end_date)}{l.agent ? ` · เอเจนต์ ${l.agent}` : ''}{l.tenant_line ? ` · LINE ${l.tenant_line}` : ''}</p>
      {d && l.active && l.end_date && (() => { const n = daysUntil(l.end_date); return <p style={{ fontWeight: 600, color: n < 0 ? 'var(--danger)' : n <= 45 ? 'var(--warn)' : 'var(--ok)', fontSize: 15 }}>{n < 0 ? `สัญญาหมดไปแล้ว ${-n} วัน` : n === 0 ? 'สัญญาหมดวันนี้' : `สัญญาจะหมดในอีก ${n} วัน`}</p>; })()}
      <div>
        <p className="sub" style={{ marginBottom: 6 }}>ค่าเช่าแต่ละเดือน (แตะเพื่อบันทึกว่าได้รับแล้ว)</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(74px, 1fr))', gap: 6 }}>
          {months.map((mo) => { const paid = paidRows.some((t) => t.for_month === mo); return (
            <button key={mo} onClick={() => toggle(mo)} style={{ border: 0, borderRadius: 12, padding: '8px 4px', cursor: 'pointer', font: 'inherit', background: paid ? 'var(--ok-soft)' : '#FDE3E1', color: paid ? 'var(--ok)' : '#A62E25', fontWeight: 700, fontSize: 14 }}>
              {thMonthShort(parseISO(mo))}<br /><span style={{ fontSize: 12, fontWeight: 600 }}>{paid ? '✓ ได้แล้ว' : 'ยังไม่ได้'}</span>
            </button>); })}
        </div>
      </div>
      {l.notes && <p className="sub">{l.notes}</p>}
    </article>
  );
}

/** Upload and view PDFs / photos, grouped by document type. Private bucket + short-lived signed links. */
function DocsPanel({ prop, docs, onChanged }: { prop: Prop; docs: PropDoc[]; onChanged: () => Promise<unknown> }) {
  const { userId, toast } = useHouse();
  const dialog = useDialog();
  const [cat, setCat] = useState(DOC_CATS[0]);
  const [busy, setBusy] = useState('');
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const imgs = docs.filter((d) => d.mime?.startsWith('image/') && !thumbs[d.file_path]);
    if (!imgs.length) return;
    void supabase.storage.from('hm-docs').createSignedUrls(imgs.map((d) => d.file_path), 3600).then(({ data }) => {
      if (data) setThumbs((t) => ({ ...t, ...Object.fromEntries(data.filter((x) => x.signedUrl).map((x) => [x.path as string, x.signedUrl as string])) }));
    });
  }, [docs]); // eslint-disable-line react-hooks/exhaustive-deps
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    let ok = 0; let before = 0; let after = 0;
    for (const f of Array.from(files)) {
      // photos are shrunk (long side 2000px — still sharp enough to read a contract); PDFs are kept as they are
      let body: Blob = f; let type = f.type; let ext = (f.name.split('.').pop() || (f.type === 'application/pdf' ? 'pdf' : 'jpg')).toLowerCase().replace(/[^a-z0-9]/g, '');
      if (f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name)) {
        setBusy(`กำลังย่อรูป ${f.name}…`);
        try { const c = await compressImage(f, { max: 2000, quality: 0.82 }); body = c.blob; type = c.type; ext = c.ext; } catch { /* keep the original */ }
      }
      if (body.size > 20 * 1024 * 1024) { toast(`${f.name} ใหญ่เกิน 20MB`); continue; }
      before += f.size; after += body.size;
      setBusy(`กำลังอัปโหลด ${f.name}…`);
      const path = `${userId}/${prop.id}/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from('hm-docs').upload(path, body, { contentType: type || undefined });
      if (up.error) { toast(`อัปโหลดไม่ได้: ${errMsg(up.error)}`); continue; }
      const title = f.name.replace(/\.[^.]+$/, '');
      const { error } = await supabase.from('hm_prop_docs').insert({ prop_id: prop.id, category: cat, title, file_path: path, file_name: f.name, mime: type || null, size_bytes: body.size });
      if (error) { await supabase.storage.from('hm-docs').remove([path]); toast(errMsg(error)); continue; }
      ok++;
    }
    setBusy(''); if (input.current) input.current.value = ''; if (camera.current) camera.current.value = '';
    if (ok) { celebrate(); toast(`อัปโหลดแล้ว ${ok} ไฟล์${after < before * 0.9 ? ` (ย่อจาก ${fmtSize(before)} เหลือ ${fmtSize(after)})` : ''}`); await onChanged(); }
  }
  async function open(d: PropDoc) {
    const w = window.open('', '_blank');
    const { data, error } = await supabase.storage.from('hm-docs').createSignedUrl(d.file_path, 600);
    if (error || !data) { w?.close(); return toast(errMsg(error)); }
    if (w) w.location.href = data.signedUrl; else window.location.href = data.signedUrl;
  }
  async function rename(d: PropDoc) {
    const t = await dialog.prompt({ title: 'ตั้งชื่อเอกสาร', ok: 'บันทึก', mood: 'happy', input: { label: 'ชื่อเอกสาร', value: d.title } });
    if (!t?.trim()) return; const { error } = await supabase.from('hm_prop_docs').update({ title: t.trim() }).eq('id', d.id);
    if (error) toast(errMsg(error)); else await onChanged();
  }
  async function del(d: PropDoc) {
    if (!(await dialog.confirm({ title: `ลบ "${d.title}"?`, message: 'ลบไฟล์แล้วกู้คืนไม่ได้', ok: 'ลบเลย', danger: true }))) return;
    await supabase.storage.from('hm-docs').remove([d.file_path]);
    const { error } = await supabase.from('hm_prop_docs').delete().eq('id', d.id);
    if (error) toast(errMsg(error)); else await onChanged();
  }
  const groups = DOC_CATS.map((c) => [c, docs.filter((d) => d.category === c)] as const).filter(([, xs]) => xs.length);
  const kb = (n: number | null) => (n == null ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  return (
    <section className="stack month-swap" style={{ gap: 14 }}>
      <div className="card stack" style={{ gap: 12 }}>
        <b style={{ fontSize: 17 }}>อัปโหลดเอกสาร (PDF หรือรูปภาพ ไม่เกิน 20MB)</b>
        <label className="field">เป็นเอกสารประเภทไหน<select value={cat} onChange={(e) => setCat(e.target.value)}>{DOC_CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <input ref={input} type="file" accept="application/pdf,image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => upload(e.target.files)} />
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn pr lg grow" disabled={!!busy} onClick={() => input.current?.click()}><Icon name="plus" size={22} />เลือกไฟล์</button>
          <button className="btn lg grow" disabled={!!busy} onClick={() => camera.current?.click()}><Icon name="sparkles" size={22} />ถ่ายรูปเอกสาร</button>
        </div>
        {busy && <div className="stack" style={{ gap: 6 }}><p className="m">{busy}</p><div className="skeleton" style={{ height: 8 }} /></div>}
        <p className="sub" style={{ fontSize: 13 }}><Icon name="lock" size={13} /> เก็บแบบส่วนตัว เปิดดูได้เฉพาะคุณ ลิงก์เปิดไฟล์หมดอายุใน 10 นาที</p>
      </div>
      {docs.length === 0 && <Empty>ยังไม่มีเอกสาร เช่น ใบจอง สัญญาจะซื้อจะขาย สัญญาเงินกู้ สัญญาเช่า</Empty>}
      {groups.map(([c, xs]) => (
        <div key={c} className="stack" style={{ gap: 8 }}>
          <h3 style={{ fontSize: 17 }}>{c} <span className="sub">({xs.length})</span></h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 10 }}>
            {xs.map((d) => (
              <div key={d.id} className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                <button onClick={() => open(d)} style={{ border: 0, padding: 0, cursor: 'pointer', background: '#F7F2E8', height: 120, display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-label={`เปิด ${d.title}`}>
                  {d.mime?.startsWith('image/') && thumbs[d.file_path]
                    ? <img src={thumbs[d.file_path]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, color: '#C2392F', fontWeight: 800 }}><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></svg>{d.mime === 'application/pdf' ? 'PDF' : 'ไฟล์'}</span>}
                </button>
                <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                  <b style={{ fontSize: 14, lineHeight: 1.35, wordBreak: 'break-word' }}>{d.title}</b>
                  <span className="sub" style={{ fontSize: 12 }}>{thShort(d.created_at.slice(0, 10))} · {kb(d.size_bytes)}</span>
                  <div className="row" style={{ gap: 4, marginTop: 'auto' }}>
                    <button className="btn sm grow" style={{ padding: '0 8px' }} onClick={() => open(d)}>เปิด</button>
                    <button className="btn sm icon-btn" style={{ width: 40, height: 40, minHeight: 40 }} aria-label="เปลี่ยนชื่อ" onClick={() => rename(d)}><Icon name="edit" size={16} /></button>
                    <button className="btn sm icon-btn danger" style={{ width: 40, height: 40, minHeight: 40 }} aria-label="ลบ" onClick={() => del(d)}><Icon name="trash" size={16} /></button>
                  </div>
                </div>
              </div>))}
          </div>
        </div>))}
    </section>
  );
}
