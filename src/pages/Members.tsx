import { useEffect, useState } from 'react';
import { useHouse } from '../lib/house';
import { supabase, errMsg } from '../lib/supabase';
import { Avatar, Page, Switch } from '../components/ui';

const RULES: [string, string, string][] = [
  ['due', 'ค่าใช้จ่ายใกล้ครบกำหนด', 'ล่วงหน้า 3 วัน · ถึงคนที่หาร'],
  ['paid_notice', 'มีคนแจ้งโอนเงินให้คุณ', 'ทันที · เพื่อกดยืนยันรับเงิน'],
  ['overdue', 'ยังไม่จ่ายเกินกำหนด', 'เตือนซ้ำทุกวัน สูงสุด 3 ครั้ง'],
  ['maint', 'บำรุงรักษาใกล้ถึงรอบ', 'ล่วงหน้า 7 วัน'],
  ['pet', 'นัดสัตว์เลี้ยง', 'ล่วงหน้า 1 วัน'],
  ['clean', 'งานทำความสะอาด', 'ล่วงหน้า 1 วัน'],
  ['plan', 'แผนอนาคตใกล้เริ่ม', 'ล่วงหน้า 14 วัน'],
];

export function MembersPage() {
  const { house, members, userId, isOwner, reloadHouse, toast, session } = useHouse();
  const [phone, setPhone] = useState('');
  const pending = members.filter((m) => m.status === 'pending');
  const active = members.filter((m) => m.status === 'active');
  const me = members.find((m) => m.user_id === userId);

  useEffect(() => { void supabase.from('hm_profiles').select('phone').eq('id', userId).maybeSingle().then(({ data }) => setPhone(data?.phone ?? '')); }, [userId]);
  const run = async (p: PromiseLike<{ error: any }>, ok: string) => { const { error } = await p; if (error) toast(errMsg(error)); else { toast(ok); await reloadHouse(); } };

  return (
    <Page title="สมาชิก & ตั้งค่าบ้าน" sub="ชื่อบ้าน รหัสเข้าบ้าน สมาชิก และการแจ้งเตือน SMS">
      <div className="row wrap" style={{ alignItems: 'flex-start', gap: 16 }}>
        <div className="stack" style={{ flex: '999 1 520px', minWidth: 0 }}>
          <section className="card stack" style={{ gap: 14 }}>
            <div className="row"><h2 className="ttl grow">ข้อมูลบ้าน</h2>{isOwner && <span className="st" style={{ background: 'var(--primary)', color: '#fff' }}>คุณเป็นเจ้าของบ้าน</span>}</div>
            <div className="row" style={{ padding: '10px 10px 10px 14px', borderRadius: 10, background: 'var(--bg)' }}><b className="grow">{house.name}</b>{isOwner && <button className="btn sm" onClick={() => { const n = prompt('ชื่อบ้านใหม่', house.name); if (n?.trim()) void run(supabase.from('hm_houses').update({ name: n.trim() }).eq('id', house.id), 'เปลี่ยนชื่อบ้านแล้ว'); }}>แก้ไข</button>}</div>
            {isOwner && <div className="row" style={{ padding: '10px 10px 10px 14px', borderRadius: 10, background: 'var(--bg)' }}><span className="grow">รหัสเข้าบ้าน <span className="sub">(เก็บแบบเข้ารหัส ดูย้อนหลังไม่ได้)</span></span><button className="btn sm" onClick={() => { const c = prompt('ตั้งรหัสเข้าบ้านใหม่ (4–12 ตัว)'); if (c) void run(supabase.rpc('hm_change_code', { p_house: house.id, p_code: c }), 'เปลี่ยนรหัสแล้ว แจ้งคนในบ้านด้วยนะ'); }}>เปลี่ยนรหัส</button></div>}
            <p className="sub">วิธีเชิญ: บอกชื่อบ้าน "{house.name}" และรหัสเข้าบ้าน ให้คนในบ้านเปิดเว็บนี้ เข้าสู่ระบบ แล้วเลือก "เข้าร่วมบ้าน"</p>
            {isOwner && <div className="row" style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}><div className="grow"><b style={{ fontSize: 14 }}>สมาชิกใหม่ต้องรอเจ้าของบ้านอนุมัติ</b><p className="sub">แม้ใส่ชื่อบ้านและรหัสถูก ก็ต้องกดอนุมัติก่อน</p></div><Switch label="ต้องอนุมัติ" on={house.require_approval} onChange={(v) => void run(supabase.from('hm_houses').update({ require_approval: v }).eq('id', house.id), 'บันทึกแล้ว')} /></div>}
          </section>
          <section className="card stack" style={{ gap: 4 }}>
            <h2 className="ttl" style={{ marginBottom: 8 }}>สมาชิกในบ้าน ({active.length})</h2>
            {isOwner && pending.map((m) => (
              <div key={m.user_id} className="row wrap" style={{ padding: '12px 14px', borderRadius: 12, background: '#FFF8EC', border: '1px solid #F5DFB5', marginBottom: 8 }}>
                <Avatar id={m.user_id} name={m.display_name} size={36} /><div style={{ flex: '1 1 200px' }}><b>{m.display_name} ขอเข้าร่วมบ้าน</b><p className="sub">ใส่ชื่อบ้านและรหัสถูกต้อง</p></div>
                <button className="btn sm" onClick={() => run(supabase.rpc('hm_set_member_status', { p_house: house.id, p_user: m.user_id, p_status: 'remove' }), 'ปฏิเสธแล้ว')}>ปฏิเสธ</button>
                <button className="btn sm pr" onClick={() => run(supabase.rpc('hm_set_member_status', { p_house: house.id, p_user: m.user_id, p_status: 'active' }), 'อนุมัติแล้ว')}>อนุมัติ</button>
              </div>
            ))}
            {active.map((m) => (
              <div key={m.user_id} className="row wrap" style={{ padding: '12px 0', borderTop: '1px solid var(--border)', gap: 14 }}>
                <Avatar id={m.user_id} name={m.display_name} size={40} />
                <div style={{ minWidth: 140 }}><b>{m.display_name}{m.user_id === userId ? ' (คุณ)' : ''}</b><p className="sub">{m.role === 'owner' ? 'เจ้าของบ้าน' : 'สมาชิก'}</p></div>
                <span className="grow" />
                {m.user_id === userId ? <span className="row" style={{ gap: 8, fontSize: 12 }}>SMS<Switch label="รับ SMS" on={m.sms_enabled} onChange={(v) => void run(supabase.from('hm_members').update({ sms_enabled: v }).eq('house_id', house.id).eq('user_id', userId), 'บันทึกแล้ว')} /></span> : <span className="sub">SMS {m.sms_enabled ? 'เปิด' : 'ปิด'}</span>}
                {isOwner && m.user_id !== userId && <button className="btn sm danger" onClick={() => { if (confirm(`นำ ${m.display_name} ออกจากบ้าน?`)) void run(supabase.rpc('hm_set_member_status', { p_house: house.id, p_user: m.user_id, p_status: 'remove' }), 'นำออกแล้ว'); }}>นำออก</button>}
              </div>
            ))}
          </section>
        </div>
        <aside className="stack" style={{ flex: '1 1 340px' }}>
          <section className="card stack" style={{ gap: 12 }}>
            <h2 className="ttl">โปรไฟล์ของฉัน</h2>
            <label className="field">ชื่อที่คนในบ้านเห็น<input defaultValue={me?.display_name} onBlur={(e) => { if (e.target.value.trim() && e.target.value !== me?.display_name) void run(supabase.from('hm_members').update({ display_name: e.target.value.trim() }).eq('house_id', house.id).eq('user_id', userId), 'บันทึกชื่อแล้ว'); }} /></label>
            <label className="field">เบอร์มือถือสำหรับ SMS<input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => void run(supabase.from('hm_profiles').upsert({ id: userId, phone, display_name: me?.display_name ?? '' }), 'บันทึกเบอร์แล้ว')} placeholder="08x-xxx-xxxx" /></label>
            <p className="sub">เข้าสู่ระบบด้วย {session.user.email}</p>
          </section>
          <section className="card stack" style={{ gap: 2 }}>
            <h2 className="ttl">แจ้งเตือนผ่าน SMS</h2>
            <p style={{ fontSize: 12, background: '#FFF8EC', border: '1px solid #F5DFB5', borderRadius: 10, padding: '8px 10px', margin: '6px 0' }}>ตั้งค่าไว้ล่วงหน้าได้ การส่ง SMS จริงจะเริ่มเมื่อเชื่อมผู้ให้บริการ SMS แล้ว</p>
            {RULES.map(([k, t, s]) => { const on = house.sms_rules?.[k] ?? false; return (
              <div key={k} className="row" style={{ padding: '10px 0', borderTop: '1px solid var(--border)' }}>
                <div className="grow"><b style={{ fontSize: 14, color: on ? undefined : 'var(--muted)' }}>{t}</b><p className="sub">{s}</p></div>
                <Switch label={t} on={on} onChange={(v) => { if (!isOwner) { toast('เฉพาะเจ้าของบ้านที่ตั้งค่านี้ได้'); return; } void run(supabase.from('hm_houses').update({ sms_rules: { ...house.sms_rules, [k]: v } }).eq('id', house.id), 'บันทึกแล้ว'); }} />
              </div>); })}
          </section>
        </aside>
      </div>
    </Page>
  );
}
