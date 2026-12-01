import { NavLink, Outlet } from 'react-router-dom';
import { useHouse } from '../lib/house';
import { Icon, Avatar } from './ui';
import { supabase } from '../lib/supabase';

export const NAV: ([string, string, string] | [string])[] = [
  ['/', 'home', 'ภาพรวม'], ['/calendar', 'calendar', 'ปฏิทิน'],
  ['การเงิน'], ['/expenses', 'wallet', 'ค่าใช้จ่าย'], ['/installments', 'clock', 'ผ่อนชำระ'], ['/summary', 'chart', 'สรุปรายจ่าย'], ['/cashflow', 'trend', 'Cash flow ของฉัน'],
  ['ดูแลบ้าน'], ['/maint', 'wrench', 'บำรุงรักษา'], ['/clean', 'sparkles', 'ทำความสะอาด'], ['/plans', 'flag', 'แผนอนาคต'], ['/pets', 'paw', 'สัตว์เลี้ยง'], ['/assets', 'box', 'ทรัพย์สิน'],
  ['ตั้งค่า'], ['/members', 'users', 'สมาชิก & SMS'],
];

export function Layout() {
  const { house, me, userId, active, switchHouse, session } = useHouse();
  return (
    <div className="app">
      <aside className="sidebar" aria-label="เมนูหลัก">
        <div className="row" style={{ padding: '4px 8px 16px' }}>
          <span style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><Icon name="home" color="#fff" size={22} sw={2} /></span>
          <div className="grow"><div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{house.name}</div><div className="sub">{active.length} สมาชิก</div></div>
          <button className="btn ghost sm" title="สลับบ้าน" aria-label="สลับบ้าน" onClick={switchHouse}><Icon name="left" size={16} /></button>
        </div>
        <nav className="nav" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {NAV.map((n, i) => n.length === 1 ? <div key={i} className="sec">{n[0]}</div> : (
            <NavLink key={n[0]} to={n[0]} end={n[0] === '/'}><Icon name={n[1]} />{n[2]}</NavLink>
          ))}
        </nav>
        <div style={{ flex: 1, minHeight: 24 }} />
        <div className="row" style={{ padding: 12, borderRadius: 12, background: 'var(--bg)', gap: 10 }}>
          <Avatar id={userId} name={me.display_name} size={32} />
          <div className="grow"><div style={{ fontSize: 14, fontWeight: 600 }}>{me.display_name}</div><div className="sub" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{session.user.email}</div></div>
          <button className="btn ghost sm" aria-label="ออกจากระบบ" title="ออกจากระบบ" onClick={() => supabase.auth.signOut()}><Icon name="logout" size={18} /></button>
        </div>
      </aside>
      <main className="main"><Outlet /></main>
      <nav className="tabbar" aria-label="เมนูมือถือ">
        <NavLink to="/" end><Icon name="home" size={22} />หน้าหลัก</NavLink>
        <NavLink to="/calendar"><Icon name="calendar" size={22} />ปฏิทิน</NavLink>
        <NavLink to="/expenses?add=1" className="fab" aria-label="เพิ่มรายจ่าย"><Icon name="plus" size={26} color="#fff" sw={2.2} /></NavLink>
        <NavLink to="/cashflow"><Icon name="trend" size={22} />เงินของฉัน</NavLink>
        <NavLink to="/more"><Icon name="menu" size={22} />เมนู</NavLink>
      </nav>
    </div>
  );
}

export function MorePage() {
  const { house, switchHouse } = useHouse();
  return (
    <>
      <header className="topbar"><h1>เมนู</h1></header>
      <p className="m">{house.name}</p>
      <div className="card" style={{ padding: 8 }}>
        <nav className="nav" style={{ display: 'flex', flexDirection: 'column' }}>
          {NAV.filter((n) => n.length === 3).map((n) => <NavLink key={n[0]} to={n[0]} end={n[0] === '/'}><Icon name={n[1]!} />{n[2]}</NavLink>)}
        </nav>
      </div>
      <div className="row wrap"><button className="btn" onClick={switchHouse}>สลับบ้าน</button><button className="btn danger" onClick={() => supabase.auth.signOut()}>ออกจากระบบ</button></div>
    </>
  );
}
