import { useEffect, useState } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { useHouse } from '../lib/house';
import { Icon, IconBox, Avatar, TextSizeControl, Switch } from './ui';
import { applyReduceMotion, getReduceMotion } from '../lib/prefs';
import { Mascot } from './Mascot';
import { useDialog } from './dialog';
import { supabase } from '../lib/supabase';
import { InstallButton } from './Install';
import { ChangePinButton } from './Pin';
import { isStandalone } from '../lib/pwa';

type NavItem = { to: string; icon: string; label: string; desc: string; color: string };
export const NAV_GROUPS: { title?: string; items: NavItem[] }[] = [
  { items: [
    { to: '/', icon: 'home', label: 'หน้าแรก', desc: 'วันนี้มีอะไรต้องทำ', color: '#1E5B4F' },
    { to: '/calendar', icon: 'calendar', label: 'ปฏิทิน', desc: 'ดูนัดและกำหนดทั้งเดือน', color: '#1E5B4F' },
  ] },
  { title: 'เรื่องเงิน', items: [
    { to: '/expenses', icon: 'wallet', label: 'ค่าใช้จ่าย', desc: 'จดรายจ่าย ค่าน้ำไฟ ของผ่อน', color: '#2F6FDE' },
    { to: '/loans', icon: 'swap', label: 'ยืม-คืน & หารกัน', desc: 'ใครยืมเงินใคร ซื้อของแล้วหาร', color: '#2F6FDE' },
    { to: '/settle', icon: 'check', label: 'เคลียร์หนี้', desc: 'รวมทุกยอด ใครต้องจ่ายใครเท่าไร', color: '#237A47' },
    { to: '/summary', icon: 'chart', label: 'สรุปรายจ่ายบ้าน', desc: 'เดือนนี้บ้านใช้ไปเท่าไร', color: '#2F6FDE' },
    { to: '/cashflow', icon: 'trend', label: 'เงินของฉัน', desc: 'รายรับ รายจ่าย เงินเก็บส่วนตัว', color: '#237A47' },
  ] },
  { title: 'การลงทุน', items: [
    { to: '/props', icon: 'home', label: 'พอร์ตคอนโดของฉัน', desc: 'ห้องปล่อยเช่า สินเชื่อ ผู้เช่า เอกสาร', color: '#B7791F' },
  ] },
  { title: 'ดูแลบ้าน', items: [
    { to: '/assets', icon: 'wrench', label: 'ของในบ้าน & ซ่อม', desc: 'แอร์ ทีวี รถ และนัดล้าง/ซ่อม', color: '#E07A1F' },
    { to: '/clean', icon: 'sparkles', label: 'ทำความสะอาด', desc: 'งานบ้าน ใครทำอะไร เมื่อไร', color: '#14998B' },
    { to: '/plans', icon: 'flag', label: 'แผนในอนาคต', desc: 'สิ่งที่อยากทำ ของที่อยากซื้อ', color: '#7A4FD6' },
    { to: '/pets', icon: 'paw', label: 'สัตว์เลี้ยง', desc: 'วัคซีน หาหมอ นัดครั้งหน้า', color: '#D9487A' },
  ] },
  { title: 'ตั้งค่า', items: [
    { to: '/members', icon: 'users', label: 'คนในบ้าน & ตั้งค่า', desc: 'ชวนคนเข้าบ้าน รหัสบ้าน SMS', color: '#5E5A53' },
  ] },
];
const ALL = NAV_GROUPS.flatMap((g) => g.items);

function useSignOut() {
  const dialog = useDialog();
  return async () => { if (await dialog.confirm({ title: 'ออกจากระบบ?', message: 'ครั้งหน้าต้องเข้าสู่ระบบด้วยอีเมลอีกครั้ง', ok: 'ออกจากระบบ' })) await supabase.auth.signOut(); };
}

export function Layout() {
  const { house, me, userId, active, switchHouse, session } = useHouse();
  const signOut = useSignOut();
  const location = useLocation();
  // scroll back to the top on every page change
  useEffect(() => { window.scrollTo({ top: 0 }); }, [location.pathname]);
  return (
    <div className="app">
      <aside className="sidebar" aria-label="เมนูหลัก">
        <Link to="/" className="row" style={{ padding: '0 6px 14px', textDecoration: 'none', color: 'inherit' }}>
          <Mascot size={52} />
          <div className="grow"><div className="ttl" style={{ fontSize: 18, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{house.name}</div><div className="sub">บ้านเรา · {active.length} คน</div></div>
        </Link>
        <nav className="nav" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {NAV_GROUPS.map((g, i) => (
            <div key={i} style={{ display: 'contents' }}>
              {g.title && <div className="sec">{g.title}</div>}
              {g.items.map((n) => <NavLink key={n.to} to={n.to} end={n.to === '/'}><Icon name={n.icon} />{n.label}</NavLink>)}
            </div>
          ))}
        </nav>
        <div style={{ flex: 1, minHeight: 24 }} />
        <div className="stack" style={{ gap: 8, padding: 12, borderRadius: 14, background: 'var(--bg)' }}>
          <div className="sub" style={{ fontWeight: 600 }}>ขนาดตัวอักษร</div>
          <TextSizeControl compact />
        </div>
        <div style={{ marginTop: 8 }}><InstallButton className="btn sm block" label="ติดตั้งเป็นแอป" /></div>
        <div className="row" style={{ padding: 12, marginTop: 8, borderRadius: 14, background: 'var(--bg)', gap: 10 }}>
          <Avatar id={userId} name={me.display_name} size={36} />
          <div className="grow" style={{ minWidth: 0 }}><div style={{ fontSize: 15, fontWeight: 600 }}>{me.display_name}</div><div className="sub" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{session.user.email}</div></div>
        </div>
        <div className="row" style={{ marginTop: 8, gap: 8 }}>
          <button className="btn sm grow" onClick={switchHouse}><Icon name="home" size={18} />เปลี่ยนบ้าน</button>
          <button className="btn sm grow" onClick={signOut}><Icon name="logout" size={18} />ออกจากระบบ</button>
        </div>
      </aside>
      <main className="main"><div key={location.pathname} className="page-enter"><Outlet /></div></main>
      <nav className="tabbar" aria-label="เมนูมือถือ">
        <NavLink to="/" end><Icon name="home" size={26} />หน้าแรก</NavLink>
        <NavLink to="/calendar"><Icon name="calendar" size={26} />ปฏิทิน</NavLink>
        <NavLink to="/expenses?add=1" className="fab" aria-label="จดรายจ่ายใหม่"><Icon name="plus" size={28} color="#fff" sw={2.4} />จดรายจ่าย</NavLink>
        <NavLink to="/cashflow"><Icon name="trend" size={26} />เงินของฉัน</NavLink>
        <NavLink to="/more"><Icon name="grid" size={26} />เมนูทั้งหมด</NavLink>
      </nav>
    </div>
  );
}

export function MorePage() {
  const { house, switchHouse, me } = useHouse();
  const signOut = useSignOut();
  return (
    <>
      <header className="topbar"><div className="grow"><h1>เมนูทั้งหมด</h1><p className="m" style={{ fontSize: 16 }}>แตะเพื่อเปิดหน้าที่ต้องการ</p></div></header>
      {NAV_GROUPS.map((g, i) => (
        <section key={i} className="stack" style={{ gap: 10 }}>
          {g.title && <h2 className="ttl" style={{ fontSize: 18 }}>{g.title}</h2>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12 }}>
            {g.items.map((n) => (
              <Link key={n.to} to={n.to} className="tile" style={{ alignItems: 'flex-start', textAlign: 'left', justifyContent: 'flex-start', minHeight: 140 }}>
                <IconBox name={n.icon} color={n.color} size={52} />
                <span>{n.label}</span>
                <span className="sub" style={{ fontWeight: 400 }}>{n.desc}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
      {!isStandalone() && <section className="card stack" style={{ gap: 12, background: 'var(--primary-soft)', borderColor: '#BBD9CF' }}>
        <h2 className="ttl" style={{ fontSize: 18 }}>ใช้เหมือนแอปบนโทรศัพท์</h2>
        <p className="m">ใส่ไอคอนบ้านเราไว้บนหน้าจอ เปิดเต็มจอ ไม่มีแถบเว็บ</p>
        <InstallButton className="btn pr lg" />
      </section>}
      <section className="card stack" style={{ gap: 14 }}>
        <h2 className="ttl" style={{ fontSize: 18 }}>ปรับให้ดูสบายตา</h2>
        <p className="m">เลือกขนาดที่อ่านสบายตา ระบบจะจำไว้ในเครื่องนี้</p>
        <TextSizeControl />
        <MotionToggle />
      </section>
      <section className="card stack" style={{ gap: 12 }}>
        <div className="m">ตอนนี้อยู่ที่ <b style={{ color: 'var(--text)' }}>{house.name}</b> ในชื่อ <b style={{ color: 'var(--text)' }}>{me.display_name}</b></div>
        <div className="row wrap">
          <button className="btn grow" onClick={switchHouse}><Icon name="home" size={20} />เปลี่ยนไปบ้านอื่น</button>
          <ChangePinButton className="btn grow" />
          <button className="btn danger grow" onClick={signOut}><Icon name="logout" size={20} />ออกจากระบบ</button>
        </div>
      </section>
    </>
  );
}

function MotionToggle() {
  const [on, setOn] = useState(getReduceMotion());
  return (
    <label className="row" style={{ gap: 12, cursor: 'pointer', paddingTop: 6, borderTop: '1px solid var(--border)' }}>
      <span className="grow"><b style={{ fontSize: 16 }}>ลดภาพเคลื่อนไหว</b><br /><span className="sub">เปิดถ้ารู้สึกเวียนหัว หรืออยากให้หน้าจอนิ่งๆ</span></span>
      <Switch on={on} label="ลดภาพเคลื่อนไหว" onChange={(v) => { applyReduceMotion(v); setOn(v); }} />
    </label>
  );
}

export const navInfo = (to: string) => ALL.find((n) => n.to === to);
