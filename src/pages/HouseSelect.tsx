import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, errMsg } from '../lib/supabase';
import type { House, Member } from '../lib/types';
import { Icon } from '../components/ui';

export function HouseSelect({ session, onPick }: { session: Session; onPick: (h: House) => void }) {
  const [mine, setMine] = useState<(Member & { house?: House })[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'create' | 'join'>('join');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [display, setDisplay] = useState((session.user.user_metadata?.full_name as string) || session.user.email?.split('@')[0] || '');
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data: m } = await supabase.from('hm_members').select('*').eq('user_id', session.user.id);
    const ids = (m ?? []).map((x) => x.house_id);
    const { data: hs } = ids.length ? await supabase.from('hm_houses').select('id,name,owner_id,require_approval,sms_rules,created_at').in('id', ids) : { data: [] as House[] };
    const rows = (m ?? []).map((x) => ({ ...(x as Member), house: (hs ?? []).find((h) => h.id === x.house_id) as House | undefined }));
    setMine(rows); setLoading(false);
    const last = localStorage.getItem('hm_house');
    const auto = rows.find((r) => r.house_id === last && r.status === 'active' && r.house);
    if (auto?.house) onPick(auto.house);
  }
  useEffect(() => { void load(); /* eslint-disable-next-line */ }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(''); setInfo('');
    try {
      if (mode === 'create') {
        const { data: hid, error } = await supabase.rpc('hm_create_house', { p_name: name, p_code: code, p_display_name: display });
        if (error) throw error;
        const { data: h } = await supabase.from('hm_houses').select('id,name,owner_id,require_approval,sms_rules,created_at').eq('id', hid).single();
        if (h) { onPick(h as House); return; }
      } else {
        const { data, error } = await supabase.rpc('hm_join_house', { p_name: name, p_code: code, p_display_name: display });
        if (error) throw error;
        if (!data?.length) throw new Error('ชื่อบ้านหรือรหัสไม่ถูกต้อง');
        if (data[0].status === 'pending') setInfo('ส่งคำขอเข้าบ้านแล้ว รอเจ้าของบ้านกดอนุมัติ');
      }
      setName(''); setCode('');
      await load();
    } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  }

  const activeHouses = mine.filter((m) => m.status === 'active' && m.house);
  const pending = mine.filter((m) => m.status === 'pending');
  return (
    <div style={{ minHeight: '100vh', padding: '40px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24 }}>
      <div className="row"><span style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="home" color="#fff" sw={2} /></span><b style={{ fontSize: 20 }}>บ้านเรา</b></div>
      {!loading && activeHouses.length > 0 && (
        <section className="card stack" style={{ width: '100%', maxWidth: 520, gap: 10 }}>
          <h2 className="ttl">บ้านของคุณ</h2>
          {activeHouses.map((m) => (
            <button key={m.house_id} className="btn" style={{ justifyContent: 'flex-start', minHeight: 54 }} onClick={() => onPick(m.house!)}>
              <Icon name="home" color="#1E5B4F" /><span className="grow" style={{ textAlign: 'left' }}>{m.house!.name}</span><span className="sub">{m.role === 'owner' ? 'เจ้าของบ้าน' : 'สมาชิก'}</span>
            </button>
          ))}
        </section>
      )}
      {pending.length > 0 && <p style={{ background: '#FFF8EC', border: '1px solid #F5DFB5', borderRadius: 12, padding: 12, maxWidth: 520, width: '100%' }}>มีคำขอเข้าบ้าน {pending.length} หลังที่รอเจ้าของบ้านอนุมัติ</p>}
      <form onSubmit={submit} className="card stack" style={{ width: '100%', maxWidth: 520, padding: 28, borderRadius: 20, gap: 14 }}>
        <h1 style={{ fontSize: 24 }}>{activeHouses.length ? 'เพิ่มบ้านอีกหลัง' : 'เริ่มต้นใช้งาน'}</h1>
        <div className="seg" role="group" aria-label="เลือกวิธี" style={{ alignSelf: 'flex-start' }}>
          <button type="button" aria-pressed={mode === 'join'} onClick={() => setMode('join')}>เข้าร่วมบ้าน</button>
          <button type="button" aria-pressed={mode === 'create'} onClick={() => setMode('create')}>สร้างบ้านใหม่</button>
        </div>
        <label className="field">ชื่อบ้าน<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="เช่น บ้านสุขสันต์" /></label>
        <label className="field">{mode === 'create' ? 'ตั้งรหัสเข้าบ้าน (4–12 ตัว ตัวเลขหรือตัวอักษร)' : 'รหัสเข้าบ้าน'}
          <input required minLength={4} maxLength={12} pattern="[0-9A-Za-z]{4,12}" value={code} onChange={(e) => setCode(e.target.value)} style={{ letterSpacing: 6, fontSize: 20, fontWeight: 700 }} />
        </label>
        <label className="field">ชื่อที่ให้คนในบ้านเห็น<input required value={display} onChange={(e) => setDisplay(e.target.value)} /></label>
        <p className="sub">{mode === 'create' ? 'แชร์ชื่อบ้าน + รหัสนี้ให้คนในบ้าน เมื่อมีคนขอเข้า คุณจะกดอนุมัติได้ในหน้าสมาชิก' : 'ขอชื่อบ้านและรหัสจากเจ้าของบ้าน เจ้าของบ้านจะได้รับคำขอให้อนุมัติ'}</p>
        {err && <p className="err">{err}</p>}
        {info && <p style={{ color: 'var(--primary)', fontSize: 14 }}>{info}</p>}
        <button className="btn pr" style={{ minHeight: 48 }} disabled={busy}>{mode === 'create' ? 'สร้างบ้าน' : 'เข้าบ้าน'}</button>
        <button type="button" className="btn ghost sm" onClick={() => supabase.auth.signOut()}>ออกจากระบบ ({session.user.email})</button>
      </form>
    </div>
  );
}
