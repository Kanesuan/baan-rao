import { useState } from 'react';
import { useHouse, useRows } from '../lib/house';
import { supabase, errMsg } from '../lib/supabase';
import { PRIORITY_OPTIONS, money, thMonthShort, type Priority } from '../lib/format';
import type { Installment, InstallmentShare } from '../lib/types';
import { Avatar, Empty, EntityForm, Icon, Modal, Page, PriBadge, must } from '../components/ui';

export const endMonth = (i: Installment) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + (i.months - i.paid_months) - 1); return d; };

export function InstallmentsPage() {
  const { userId, nameOf, toast } = useHouse();
  const [list, reloadL] = useRows<Installment>('hm_installments', { order: 'created_at' });
  const [shares, reloadS] = useRows<InstallmentShare>('hm_installment_shares');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Installment | null>(null);
  const reload = () => Promise.all([reloadL(), reloadS()]);
  const open = list.filter((i) => i.paid_months < i.months);
  const monthly = open.reduce((t, i) => t + Number(i.monthly), 0);
  const mine = shares.filter((s) => s.user_id === userId && open.some((i) => i.id === s.installment_id)).reduce((t, s) => t + Number(s.amount), 0);
  const remaining = open.reduce((t, i) => t + Number(i.monthly) * (i.months - i.paid_months), 0);

  async function payOne(i: Installment) {
    const { error } = await supabase.from('hm_installments').update({ paid_months: Math.min(i.months, i.paid_months + 1) }).eq('id', i.id);
    if (error) toast(errMsg(error)); else { toast(`บันทึกงวดที่ ${i.paid_months + 1} แล้ว`); await reloadL(); }
  }

  return (
    <Page title="ผ่อนชำระ" sub="ของที่กำลังผ่อน · ผ่อนต่อเดือนคนละเท่าไหร่ · จบเมื่อไหร่" action={<button className="btn pr" onClick={() => setAdding(true)}><Icon name="plus" size={18} color="#fff" sw={2} />เพิ่มรายการผ่อน</button>}>
      <section className="grid-auto">
        <div className="card"><p className="m" style={{ fontSize: 13 }}>กำลังผ่อน</p><b style={{ fontSize: 26 }}>{open.length} รายการ</b></div>
        <div className="card"><p className="m" style={{ fontSize: 13 }}>ยอดผ่อนรวม / เดือน</p><b style={{ fontSize: 26 }}>{money(monthly)}</b></div>
        <div className="card"><p className="m" style={{ fontSize: 13 }}>ส่วนของฉัน / เดือน</p><b style={{ fontSize: 26 }}>{money(mine)}</b></div>
        <div className="card"><p className="m" style={{ fontSize: 13 }}>ยอดคงเหลือทั้งหมด</p><b style={{ fontSize: 26 }}>{money(remaining)}</b></div>
      </section>
      {list.length === 0 ? <Empty>ยังไม่มีรายการผ่อน</Empty> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 16 }}>
          {list.map((i) => { const sh = shares.filter((s) => s.installment_id === i.id); const left = i.months - i.paid_months; return (
            <article key={i.id} className="card stack" style={{ gap: 12, opacity: left === 0 ? 0.6 : 1 }}>
              <div className="row" style={{ alignItems: 'flex-start' }}><div className="grow"><h3 style={{ fontSize: 16 }}>{i.title}</h3><p className="sub">{i.store}</p></div><PriBadge p={i.priority} /><button className="btn sm ghost" aria-label="แก้ไข" onClick={() => setEditing(i)}><Icon name="edit" size={16} /></button></div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
                <div><p className="sub">ราคารวม</p><b>{money(i.total)}</b></div><div><p className="sub">ต่อเดือน</p><b>{money(i.monthly)}</b></div><div><p className="sub">จบผ่อน</p><b>{left === 0 ? 'ผ่อนครบแล้ว' : thMonthShort(endMonth(i))}</b></div>
              </div>
              <div className="stack" style={{ gap: 6 }}><div className="row sub"><b className="grow" style={{ color: 'var(--text)' }}>จ่ายแล้ว {i.paid_months}/{i.months} งวด</b>อีก {left} งวด</div><div className="bar"><span style={{ width: `${(i.paid_months / i.months) * 100}%` }} /></div></div>
              <div className="row wrap" style={{ gap: 8, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                <span className="sub">{sh.length > 1 ? `หาร ${sh.length} คน:` : 'คนเดียว:'}</span>
                {sh.map((s) => <span key={s.user_id} className="row" style={{ gap: 6, padding: '3px 10px 3px 3px', borderRadius: 999, background: 'var(--bg)', fontSize: 12, fontWeight: 600 }}><Avatar id={s.user_id} name={nameOf(s.user_id)} size={22} />{money(s.amount)}</span>)}
                {left > 0 && <button className="btn sm" style={{ marginLeft: 'auto' }} onClick={() => payOne(i)}>จ่ายงวดนี้แล้ว</button>}
              </div>
            </article>); })}
        </div>
      )}
      {adding && <AddInstallment onClose={() => setAdding(false)} onSaved={reload} />}
      {editing && <EntityForm title="แก้ไขรายการผ่อน" initial={editing} onClose={() => setEditing(null)}
        fields={[{ key: 'title', label: 'ชื่อรายการ', full: true, required: true }, { key: 'store', label: 'ร้าน / ช่องทาง' }, { key: 'priority', label: 'ความสำคัญ', type: 'select', options: PRIORITY_OPTIONS }, { key: 'total', label: 'ราคารวม', type: 'number' }, { key: 'monthly', label: 'ต่อเดือน', type: 'number' }, { key: 'months', label: 'จำนวนงวด', type: 'number' }, { key: 'paid_months', label: 'จ่ายแล้วกี่งวด', type: 'number' }, { key: 'pay_day', label: 'จ่ายทุกวันที่', type: 'number' }]}
        onSubmit={async (v) => { must(await supabase.from('hm_installments').update(v).eq('id', editing.id)); await reload(); }}
        onDelete={async () => { must(await supabase.from('hm_installments').delete().eq('id', editing.id)); await reload(); }} />}
    </Page>
  );
}

function AddInstallment({ onClose, onSaved }: { onClose: () => void; onSaved: () => Promise<unknown> }) {
  const { house, active, userId, toast } = useHouse();
  const [f, setF] = useState({ title: '', store: '', total: '', months: '10', paid_months: '0', pay_day: '1', priority: 'P2' as Priority });
  const [who, setWho] = useState<Record<string, boolean>>({ [userId]: true });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const monthly = Number(f.total || 0) / Math.max(1, Number(f.months || 1));
  const sel = active.filter((m) => who[m.user_id]);
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!sel.length) { setErr('เลือกผู้ผ่อนอย่างน้อย 1 คน'); return; }
    setBusy(true); setErr('');
    try {
      const ins = must(await supabase.from('hm_installments').insert({ house_id: house.id, title: f.title, store: f.store || null, total: Number(f.total), monthly: Math.round(monthly * 100) / 100, months: Number(f.months), paid_months: Number(f.paid_months), pay_day: Number(f.pay_day), priority: f.priority }).select().single()) as Installment;
      must(await supabase.from('hm_installment_shares').insert(sel.map((m) => ({ installment_id: ins.id, house_id: house.id, user_id: m.user_id, amount: Math.round((monthly / sel.length) * 100) / 100 }))));
      toast('เพิ่มรายการผ่อนแล้ว'); await onSaved(); onClose();
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  return (
    <Modal title="เพิ่มรายการผ่อน" onClose={onClose}>
      <form onSubmit={save} className="stack" style={{ gap: 14 }}>
        <div className="form-grid">
          <label className="field full">ของที่ผ่อน<input required value={f.title} onChange={(e) => set('title', e.target.value)} placeholder='เช่น ทีวี Samsung 65"' /></label>
          <label className="field">ร้าน / ช่องทาง<input value={f.store} onChange={(e) => set('store', e.target.value)} /></label>
          <label className="field">ราคารวม<input required type="number" min="0" step="any" value={f.total} onChange={(e) => set('total', e.target.value)} /></label>
          <label className="field">จำนวนงวด<input required type="number" min="1" value={f.months} onChange={(e) => set('months', e.target.value)} /></label>
          <label className="field">จ่ายไปแล้วกี่งวด<input type="number" min="0" value={f.paid_months} onChange={(e) => set('paid_months', e.target.value)} /></label>
          <label className="field">จ่ายทุกวันที่<input type="number" min="1" max="31" value={f.pay_day} onChange={(e) => set('pay_day', e.target.value)} /></label>
          <label className="field">ความสำคัญ<select value={f.priority} onChange={(e) => set('priority', e.target.value)}>{PRIORITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
        </div>
        <div className="row wrap" style={{ gap: 8 }}>{active.map((m) => <button type="button" key={m.user_id} aria-pressed={!!who[m.user_id]} onClick={() => setWho({ ...who, [m.user_id]: !who[m.user_id] })} className="btn sm" style={{ borderRadius: 999, background: who[m.user_id] ? 'var(--primary-soft)' : '#fff', borderColor: who[m.user_id] ? 'var(--primary)' : 'var(--border)' }}><Avatar id={m.user_id} name={m.display_name} size={22} />{m.display_name}</button>)}</div>
        <p style={{ background: 'var(--primary-soft)', color: 'var(--primary)', borderRadius: 10, padding: '10px 12px', fontWeight: 600, fontSize: 14 }}>ผ่อนเดือนละ {money(monthly)}{sel.length > 1 ? ` · คนละ ${money(monthly / sel.length)}` : ''}</p>
        {err && <p className="err">{err}</p>}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={onClose}>ยกเลิก</button><button className="btn pr" disabled={busy}>บันทึก</button></div>
      </form>
    </Modal>
  );
}
