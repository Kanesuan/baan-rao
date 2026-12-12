import { useEffect, useState } from 'react';
import { CountUp } from '../components/CountUp';
import { Link } from 'react-router-dom';
import { useHouse, useRows } from '../lib/house';
import { loadEvents, type CalEvent } from '../lib/events';
import { CATS, PRIORITY, addDays, dueLabel, money, shade, thShort, todayISO } from '../lib/format';
import type { Expense, Item, Share } from '../lib/types';
import { Icon, IconBox, PriBadge } from '../components/ui';
import { Say } from '../components/Mascot';
import { PayCards, usePayLists } from '../components/PayCards';
import { InstallBanner } from '../components/Install';
import { LoanCards, useLoans } from './Loans';
import { PropTodos } from './Props';
import { SettleSummaryCard } from './Settle';

const QUICK = [
  { to: '/expenses?add=1', icon: 'wallet', label: 'จดรายจ่าย', color: '#D9653B' },
  { to: '/calendar', icon: 'calendar', label: 'ดูปฏิทิน', color: '#1E5B4F' },
  { to: '/assets', icon: 'wrench', label: 'นัดซ่อม/ล้าง', color: '#E07A1F' },
  { to: '/cashflow', icon: 'trend', label: 'เงินของฉัน', color: '#237A47' },
];

export function Dashboard() {
  const { house, me, userId } = useHouse();
  const [expenses, reloadEx] = useRows<Expense>('hm_expenses', { filter: (q) => q.eq('scope', 'house') });
  const [shares, reloadSh] = useRows<Share>('hm_expense_shares');
  const [items] = useRows<Item>('hm_items', { order: 'next_due' });
  const [events, setEvents] = useState<CalEvent[]>([]);
  const today = todayISO();
  useEffect(() => { void loadEvents(house.id, today, addDays(today, 7)).then(setEvents); }, [house.id, today]);

  const { iOwe, toConfirm, myDue } = usePayLists(expenses, shares);
  const lo = useLoans();
  const [propCount, setPropCount] = useState(0);
  const loanTodo = lo.pays.filter((p) => p.status === 'waiting' && lo.loans.find((l) => l.id === p.loan_id)?.lender_id === userId).length
    + lo.loans.filter((l) => l.borrower_id === userId && lo.left(l) > 0 && !lo.pays.some((p) => p.loan_id === l.id && p.status === 'waiting')).length;
  const month = today.slice(0, 7);
  const monthEx = expenses.filter((e) => e.due_date.startsWith(month));
  const monthTotal = monthEx.reduce((t, e) => t + Number(e.amount), 0);
  const careDue = items.filter((i) => i.module !== 'plan' && i.next_due && i.next_due <= addDays(today, 7));
  const hour = new Date().getHours();
  const hi = hour < 12 ? 'สวัสดีตอนเช้า' : hour < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น';
  const todo = toConfirm.length + iOwe.length + myDue.length + careDue.length + loanTodo + propCount;
  const sumOwe = iOwe.reduce((t, s) => t + Number(s.amount), 0);

  return (
    <>
      <header className="stack" style={{ gap: 6 }}>
        <p className="m" style={{ fontSize: 16 }}>{new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <Say mood={todo ? 'wave' : 'cheer'} size={96}>
          <b style={{ fontSize: 22, fontFamily: 'var(--font-display)' }}>{hi} คุณ{me.display_name}</b>
          <div style={{ fontSize: 17, marginTop: 4 }}>
            {todo === 0 ? 'วันนี้ไม่มีอะไรค้างเลย เยี่ยมมาก!' : <>วันนี้มี <b style={{ color: 'var(--roof)' }}>{todo} เรื่อง</b> ที่ต้องดู อยู่ด้านล่างนี้เลย</>}
          </div>
        </Say>
      </header>

      <InstallBanner />
      <section className="stack" style={{ gap: 10 }}>
        <h2 className="ttl" style={{ fontSize: 21 }}>สิ่งที่ต้องทำ</h2>
        <PayCards expenses={expenses} shares={shares} onDone={() => Promise.all([reloadEx(), reloadSh()])} limit={6} />
        <LoanCards limit={4} />
        <PropTodos onCount={setPropCount} />
        <SettleSummaryCard />
        {careDue.map((i) => { const d = dueLabel(i.next_due); const col = i.module === 'maint' ? CATS.mnt.color : CATS.cln.color; return (
          <Link key={i.id} to={i.module === 'maint' ? '/assets' : `/${i.module}`} className="task" style={{ textDecoration: 'none', color: 'inherit' }}>
            <IconBox name={i.module === 'maint' ? 'wrench' : 'sparkles'} color={col} />
            <div className="grow"><b style={{ fontSize: 17 }}>{i.task ? `${i.task} · ${i.title}` : i.title}</b><div style={{ fontSize: 14, fontWeight: 600, color: d.color }}>{d.text}</div></div>
            <span className="btn sm">เปิดดู<Icon name="right" size={18} /></span>
          </Link>); })}
        {todo === 0 && <div className="task" style={{ background: 'var(--ok-soft)', borderColor: '#B6E0C5' }}><IconBox name="check" color="#237A47" /><b style={{ fontSize: 17 }}>ไม่มีงานค้าง ไม่มีเงินค้าง</b></div>}
      </section>

      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }} aria-label="ทางลัด">
        {QUICK.map((q) => <Link key={q.to} to={q.to} className="tile"><IconBox name={q.icon} color={q.color} size={56} />{q.label}</Link>)}
      </section>

      <div className="row wrap" style={{ alignItems: 'stretch', gap: 16 }}>
        <section className="card stack" style={{ flex: '999 1 440px', gap: 4 }}>
          <div className="row" style={{ marginBottom: 6 }}><h2 className="ttl grow">7 วันข้างหน้า</h2><Link to="/calendar" className="btn sm">ดูปฏิทินเต็ม<Icon name="right" size={18} /></Link></div>
          {events.length === 0 ? <p className="m">ยังไม่มีนัดหรือกำหนดจ่ายใน 7 วันนี้</p> : events.slice(0, 7).map((e, i) => (
            <Link key={i} to={e.link} className="row" style={{ padding: '12px 0', gap: 14, textDecoration: 'none', color: 'inherit', borderTop: i ? '1px solid var(--border)' : undefined }}>
              <span style={{ width: 6, height: 46, borderRadius: 3, background: shade(CATS[e.cat].color, Math.max(.35, PRIORITY[e.priority].o)), flex: 'none' }} />
              <div style={{ width: 76, flex: 'none' }}><b style={{ fontSize: 16 }}>{e.date === today ? 'วันนี้' : thShort(e.date)}</b><div style={{ fontSize: 13, color: CATS[e.cat].color, fontWeight: 600 }}>{CATS[e.cat].name}</div></div>
              <div className="grow" style={{ minWidth: 0 }}><b style={{ fontSize: 16, fontWeight: 600 }}>{e.title}</b>{e.sub && <div className="sub">{e.sub}</div>}{e.priority === 'P1' && <div style={{ marginTop: 4 }}><PriBadge p={e.priority} /></div>}</div>
            </Link>
          ))}
        </section>
        <section className="card stack" style={{ flex: '1 1 260px', gap: 14 }}>
          <h2 className="ttl">ตัวเลขเดือนนี้</h2>
          <Link to="/summary" style={{ textDecoration: 'none', color: 'inherit' }}><div className="sub" style={{ fontSize: 15 }}>บ้านใช้จ่ายไปแล้ว</div><b style={{ fontSize: 30 }}><CountUp value={monthTotal} format={money} /></b><div className="sub">{monthEx.length} รายการ · แตะเพื่อดูสรุป</div></Link>
          <div style={{ height: 1, background: 'var(--border)' }} />
          <div><div className="sub" style={{ fontSize: 15 }}>คุณต้องโอนให้คนอื่น</div><b style={{ fontSize: 26, color: sumOwe ? 'var(--danger)' : 'var(--ok)' }}>{sumOwe ? <CountUp value={sumOwe} format={money} /> : 'ไม่มี'}</b></div>
        </section>
      </div>
    </>
  );
}
