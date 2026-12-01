import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useHouse, useRows } from '../lib/house';
import { loadEvents, type CalEvent } from '../lib/events';
import { CATS, PRIORITY, addDays, dueLabel, money, shade, thShort, todayISO } from '../lib/format';
import type { Expense, Item, Share } from '../lib/types';
import { Avatar, Empty, Icon, Page, PriBadge } from '../components/ui';

export function Dashboard() {
  const { house, me, userId, nameOf } = useHouse();
  const [expenses] = useRows<Expense>('hm_expenses', { filter: (q) => q.eq('scope', 'house') });
  const [shares] = useRows<Share>('hm_expense_shares');
  const [items] = useRows<Item>('hm_items', { order: 'next_due' });
  const [events, setEvents] = useState<CalEvent[]>([]);
  const today = todayISO();
  useEffect(() => { void loadEvents(house.id, today, addDays(today, 7)).then(setEvents); }, [house.id, today]);

  const exMap = useMemo(() => Object.fromEntries(expenses.map((e) => [e.id, e])), [expenses]);
  const month = today.slice(0, 7);
  const monthTotal = expenses.filter((e) => e.due_date.startsWith(month)).reduce((t, e) => t + Number(e.amount), 0);
  const iOwe = shares.filter((s) => s.user_id === userId && s.status !== 'paid' && exMap[s.expense_id]?.paid_by !== userId);
  const toConfirm = shares.filter((s) => s.status === 'waiting' && exMap[s.expense_id]?.paid_by === userId);
  const careSoon = items.filter((i) => i.module !== 'plan' && i.next_due && i.next_due <= addDays(today, 21));
  const sum = (a: Share[]) => a.reduce((t, s) => t + Number(s.amount), 0);
  const hour = new Date().getHours();
  const hi = hour < 12 ? 'สวัสดีตอนเช้า' : hour < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนค่ำ';

  const stat = (icon: string, col: string, label: string, value: string, sub: string, to: string) => (
    <Link to={to} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6, textDecoration: 'none', color: 'inherit' }}>
      <span className="row m" style={{ gap: 8, fontSize: 13 }}><span style={{ width: 32, height: 32, borderRadius: 8, background: shade(col, 0.12), display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={18} color={col} /></span>{label}</span>
      <b style={{ fontSize: 26 }}>{value}</b><span className="sub">{sub}</span>
    </Link>
  );

  return (
    <Page title={`${hi}, ${me.display_name}`} sub={`${new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${house.name}`}>
      <section className="grid-auto">
        {stat('wallet', '#1E5B4F', 'รายจ่ายบ้านเดือนนี้', money(monthTotal), `${expenses.filter((e) => e.due_date.startsWith(month)).length} รายการ`, '/summary')}
        {stat('clock', '#C2392F', 'ฉันต้องจ่าย', money(sum(iOwe)), `${iOwe.length} รายการ`, '/expenses')}
        {stat('check', '#9A6408', 'รอฉันยืนยันรับเงิน', `${toConfirm.length} รายการ`, `รวม ${money(sum(toConfirm))}`, '/expenses')}
        {stat('wrench', '#7A4FD6', 'งานดูแลบ้านใกล้ถึง', `${careSoon.length} งาน`, 'ภายใน 3 สัปดาห์', '/assets')}
      </section>
      <div className="row wrap" style={{ alignItems: 'flex-start', gap: 16 }}>
        <section className="card" style={{ flex: '999 1 480px' }}>
          <div className="row" style={{ marginBottom: 8 }}><h2 className="ttl grow">7 วันข้างหน้า</h2><Link to="/calendar" style={{ fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>ดูปฏิทิน →</Link></div>
          {events.length === 0 ? <Empty>ยังไม่มีรายการใน 7 วันข้างหน้า</Empty> : events.slice(0, 8).map((e, i) => (
            <Link key={i} to={e.link} className="row" style={{ padding: '10px 0', gap: 14, textDecoration: 'none', color: 'inherit' }}>
              <span style={{ width: 5, height: 42, borderRadius: 3, background: shade(CATS[e.cat].color, PRIORITY[e.priority].o), flex: 'none' }} />
              <div style={{ width: 80, flex: 'none' }}><b style={{ fontSize: 13 }}>{e.date === today ? 'วันนี้' : thShort(e.date)}</b><div style={{ fontSize: 11, color: CATS[e.cat].color }}>{CATS[e.cat].name}</div></div>
              <div className="grow"><b style={{ fontSize: 15, fontWeight: 600 }}>{e.title}</b>{e.sub && <div className="sub">{e.sub}</div>}</div>
              <PriBadge p={e.priority} />
            </Link>
          ))}
        </section>
        <section className="card stack" style={{ flex: '1 1 320px', gap: 12 }}>
          <h2 className="ttl">รอคุณยืนยันรับเงิน</h2>
          {toConfirm.length === 0 ? <p className="m" style={{ fontSize: 14 }}>ไม่มีรายการรอยืนยัน</p> : toConfirm.map((s) => (
            <Link key={s.id} to="/expenses" className="row" style={{ background: '#FFF8EC', border: '1px solid #F5DFB5', borderRadius: 12, padding: 12, textDecoration: 'none', color: 'inherit' }}>
              <Avatar id={s.user_id} name={nameOf(s.user_id)} size={34} /><div className="grow"><b style={{ fontSize: 14 }}>{nameOf(s.user_id)} แจ้งว่าโอนแล้ว</b><div className="sub">{exMap[s.expense_id]?.title}</div></div><b>{money(s.amount)}</b>
            </Link>
          ))}
          <h2 className="ttl" style={{ marginTop: 8 }}>ต้องดูแลเร็วๆ นี้</h2>
          {careSoon.length === 0 ? <p className="m" style={{ fontSize: 14 }}>ไม่มีงานใกล้ถึง</p> : careSoon.slice(0, 5).map((i) => { const d = dueLabel(i.next_due); return (
            <Link key={i.id} to={i.module === 'maint' ? '/assets' : `/${i.module}`} className="row" style={{ textDecoration: 'none', color: 'inherit' }}><div className="grow"><b style={{ fontSize: 14 }}>{i.title}</b><div className="sub">{i.task ?? ''}</div></div><span style={{ fontSize: 12, fontWeight: 600, color: d.color }}>{d.text}</span></Link>); })}
        </section>
      </div>
    </Page>
  );
}
