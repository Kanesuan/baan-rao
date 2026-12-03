import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, errMsg } from '../lib/supabase';
import type { House, Member } from '../lib/types';
import { Icon, IconBox } from '../components/ui';
import { Say } from '../components/Mascot';

export function HouseSelect({ session, onPick }: { session: Session; onPick: (h: House) => void }) {
  const [mine, setMine] = useState<(Member & { house?: House })[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'create' | 'join' | null>(null);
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
        const { data: hid, error } = await supabase.rpc('hm_create_house', { p_name: name.trim(), p_code: code, p_display_name: display.trim() });
        if (error) throw error;
        const { data: h } = await supabase.from('hm_houses').select('id,name,owner_id,require_approval,sms_rules,created_at').eq('id', hid).single();
        if (h) { onPick(h as House); return; }
      } else {
        const { data, error } = await supabase.rpc('hm_join_house', { p_name: name.trim(), p_code: code, p_display_name: display.trim() });
        if (error) throw error;
        if (!data?.length) throw new Error('ชื่อบ้านหรือรหัสไม่ถูกต้อง ลองถามเจ้าของบ้านอีกครั้ง (ตัวพิมพ์เล็ก-ใหญ่ต้องตรงกัน)');
        if (data[0].status === 'pending') setInfo('ส่งคำขอแล้ว! รอเจ้าของบ้านกด "อนุมัติ" แล้วกลับมาที่หน้านี้อีกครั้ง');
      }
      setName(''); setCode(''); setMode(null);
      await load();
    } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
  }

  const activeHouses = mine.filter((m) => m.status === 'active' && m.house);
  const pending = mine.filter((m) => m.status === 'pending');
  const first = !loading && activeHouses.length === 0;
  return (
    <div style={{ minHeight: '100vh', padding: '32px 16px 48px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}>
      <div style={{ width: '100%', maxWidth: 560 }}>
        <Say mood="wave" size={92}>
          <b style={{ fontSize: 19 }}>สวัสดีครับ ผม "น้องบ้าน"</b>
          <div style={{ fontSize: 16, marginTop: 4 }}>{first ? 'มาเริ่มกันเลย! คุณจะสร้างบ้านใหม่ หรือเข้าบ้านที่มีคนสร้างไว้แล้ว?' : 'เลือกบ้านที่จะเข้าได้เลยครับ'}</div>
        </Say>
      </div>
      {loading && <p className="m">กำลังโหลด…</p>}
      {activeHouses.length > 0 && (
        <section className="stack" style={{ width: '100%', maxWidth: 560, gap: 10 }}>
          {activeHouses.map((m) => (
            <button key={m.house_id} className="task" style={{ cursor: 'pointer', textAlign: 'left', font: 'inherit' }} onClick={() => onPick(m.house!)}>
              <IconBox name="home" color="#1E5B4F" />
              <span className="grow"><b style={{ fontSize: 18 }}>{m.house!.name}</b><div className="sub">{m.role === 'owner' ? 'คุณเป็นเจ้าของบ้าน' : 'คุณเป็นสมาชิก'}</div></span>
              <span className="btn pr">เข้าบ้าน<Icon name="right" size={18} /></span>
            </button>
          ))}
        </section>
      )}
      {pending.length > 0 && <div className="help" style={{ maxWidth: 560, width: '100%' }}><Icon name="hourglass" size={26} /><p>มีคำขอเข้าบ้าน {pending.length} หลังที่รอเจ้าของบ้านอนุมัติ</p></div>}
      {info && <div className="help" style={{ maxWidth: 560, width: '100%', background: 'var(--ok-soft)', borderColor: '#B6E0C5' }}><Icon name="check" size={26} color="var(--ok)" /><p>{info}</p></div>}

      {!loading && !mode && (
        <section style={{ width: '100%', maxWidth: 560, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          {!first && <h2 className="ttl" style={{ gridColumn: '1/-1', fontSize: 18 }}>หรือเพิ่มบ้านอีกหลัง</h2>}
          <button className="tile" onClick={() => { setMode('join'); setErr(''); }} style={{ minHeight: 170 }}>
            <IconBox name="users" color="#2F6FDE" size={60} />
            <span style={{ fontSize: 19 }}>เข้าบ้านที่มีอยู่แล้ว</span>
            <span className="sub" style={{ fontWeight: 400 }}>มีคนในบ้านสร้างไว้แล้ว และให้ชื่อบ้าน + รหัสมา</span>
          </button>
          <button className="tile" onClick={() => { setMode('create'); setErr(''); }} style={{ minHeight: 170 }}>
            <IconBox name="plus" color="#D9653B" size={60} />
            <span style={{ fontSize: 19 }}>สร้างบ้านใหม่</span>
            <span className="sub" style={{ fontWeight: 400 }}>คุณเป็นคนแรก แล้วค่อยชวนคนในบ้านเข้ามา</span>
          </button>
        </section>
      )}

      {mode && (
        <form onSubmit={submit} className="card stack" style={{ width: '100%', maxWidth: 560, padding: 24, borderRadius: 22, gap: 16 }}>
          <div className="row"><button type="button" className="btn icon-btn" aria-label="ย้อนกลับ" onClick={() => setMode(null)}><Icon name="left" /></button><h1 className="grow" style={{ fontSize: 24 }}>{mode === 'create' ? 'สร้างบ้านใหม่' : 'เข้าบ้านที่มีอยู่แล้ว'}</h1></div>
          <label className="field">1. ชื่อบ้าน
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="เช่น บ้านสุขสันต์" />
            <span className="hint">{mode === 'create' ? 'ตั้งชื่ออะไรก็ได้ที่คนในบ้านจำง่าย' : 'พิมพ์ให้ตรงกับที่เจ้าของบ้านบอก'}</span>
          </label>
          <label className="field">2. {mode === 'create' ? 'ตั้งรหัสบ้าน' : 'รหัสบ้าน'}
            <input required minLength={4} maxLength={12} pattern="[0-9A-Za-z]{4,12}" autoCapitalize="off" autoCorrect="off" value={code} onChange={(e) => setCode(e.target.value.replace(/\s/g, ''))} style={{ letterSpacing: 6, fontSize: 22, fontWeight: 700 }} />
            <span className="hint">ตัวเลขหรือตัวอักษรอังกฤษ 4–12 ตัว {mode === 'create' ? 'เช่น 2580 — จดไว้ให้คนในบ้านด้วย' : ''}</span>
          </label>
          <label className="field">3. ชื่อของคุณ (ให้คนในบ้านเห็น)
            <input required value={display} onChange={(e) => setDisplay(e.target.value)} placeholder="เช่น แม่, พ่อ, น้องมิ้น" />
          </label>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn pr lg" disabled={busy}>{busy ? 'กำลังดำเนินการ…' : mode === 'create' ? 'สร้างบ้านเลย' : 'ขอเข้าบ้าน'}</button>
        </form>
      )}
      <button type="button" className="btn ghost" onClick={() => supabase.auth.signOut()}><Icon name="logout" size={18} />ออกจากระบบ ({session.user.email})</button>
    </div>
  );
}
