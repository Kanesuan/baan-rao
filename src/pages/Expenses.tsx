import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useHouse, useRows } from '../lib/house';
import { supabase, errMsg } from '../lib/supabase';
import { PRIORITY_OPTIONS, addMonths, money, thShort, todayISO, type Priority } from '../lib/format';
import type { Expense, Share } from '../lib/types';
import { Avatar, Empty, EntityForm, Icon, Modal, Page, PriBadge, StatusBadge, must } from '../components/ui';

export const EXP_CATS = ['ค่าน้ำ-ไฟ-เน็ต', 'อาหาร & ของใช้', 'ส่วนกลาง', 'บำรุงรักษา', 'สัตว์เลี้ยง', 'ผ่อนชำระ', 'อื่นๆ'];

export function ExpensesPage() {
  const { userId, nameOf, toast } = useHouse();
  const [expenses, reloadEx] = useRows<Expense>('hm_expenses', { order: 'due_date', asc: false });
  const [shares, reloadSh] = useRows<Share>('hm_expense_shares');
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<'all' | 'general' | 'recurring'>('all');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  useEffect(() => { if (params.get('add')) { setAdding(true); setParams({}, { replace: true }); } }, [params, setParams]);
  const reload = () => Promise.all([reloadEx(), reloadSh()]);

  const byExp = useMemo(() => { const m: Record<string, Share[]> = {}; shares.forEach((s) => (m[s.expense_id] ||= []).push(s)); return m; }, [shares]);
  const exMap = useMemo(() => Object.fromEntries(expenses.map((e) => [e.id, e])), [expenses]);
  const iOwe = shares.filter((s) => s.user_id === userId && s.status !== 'paid' && exMap[s.expense_id]?.paid_by !== userId);
  const owedToMe = shares.filter((s) => s.user_id !== userId && s.status !== 'paid' && exMap[s.expense_id]?.paid_by === userId);
  const toConfirm = owedToMe.filter((s) => s.status === 'waiting');
  const sum = (a: Share[]) => a.reduce((t, s) => t + Number(s.amount), 0);
  const list = expenses.filter((e) => tab === 'all' || e.kind === tab);

  async function rpc(fn: string, args: Record<string, unknown>, ok: string) {
    const { error } = await supabase.rpc(fn, args);
    if (error) toast(errMsg(error)); else { toast(ok); await reloadSh(); }
  }
  async function nextRound(e: Expense) {
    const due = addMonths(e.due_date, 1);
    const { id: _id, created_at: _c, created_by: _cb, ...rest } = e;
    const ne = must(await supabase.from('hm_expenses').insert({ ...rest, due_date: due }).select().single()) as Expense;
    const old = byExp[e.id] ?? [];
    if (old.length) must(await supabase.from('hm_expense_shares').insert(old.map((s) => ({ expense_id: ne.id, house_id: ne.house_id, user_id: s.user_id, amount: s.amount, status: s.user_id === ne.paid_by ? 'paid' : 'unpaid' }))));
    toast(`สร้างรอบ ${thShort(due)} แล้ว`); await reload();
  }

  return (
    <Page title="ค่าใช้จ่าย" sub="รายจ่ายทั่วไป & รายจ่ายประจำ · จ่ายคนเดียวหรือหารกัน" action={<button className="btn pr" onClick={() => setAdding(true)}><Icon name="plus" size={18} color="#fff" sw={2} />เพิ่มรายจ่าย</button>}>
      {toConfirm.map((s) => { const e = exMap[s.expense_id]; return (
        <section key={s.id} className="row wrap" style={{ padding: '14px 16px', borderRadius: 14, background: '#FFF8EC', border: '1px solid #F5DFB5' }}>
          <Avatar id={s.user_id} name={nameOf(s.user_id)} size={40} />
          <div style={{ flex: '1 1 260px' }}><b>{nameOf(s.user_id)} แจ้งว่าโอน{e?.title} {money(s.amount)} ให้คุณแล้ว</b><p className="sub">{s.slip_note ? `หมายเหตุ: ${s.slip_note}` : 'ตรวจสอบยอดในบัญชีแล้วกดยืนยันเพื่อปิดยอด'}</p></div>
          <button className="btn" onClick={() => rpc('hm_confirm_share', { p_share: s.id, p_accept: false }, 'ส่งกลับเป็นยังไม่จ่ายแล้ว')}>ยังไม่ได้รับ</button>
          <button className="btn pr" onClick={() => rpc('hm_confirm_share', { p_share: s.id, p_accept: true }, 'ยืนยันรับเงินแล้ว')}>ยืนยันได้รับเงิน</button>
        </section>); })}
      <section className="grid-auto">
        <div className="card"><p className="m" style={{ fontSize: 13 }}>ฉันต้องจ่ายคนอื่น</p><b style={{ fontSize: 26, color: '#C2392F' }}>{money(sum(iOwe))}</b><p className="sub">{iOwe.length} รายการ</p></div>
        <div className="card"><p className="m" style={{ fontSize: 13 }}>คนอื่นค้างฉัน</p><b style={{ fontSize: 26, color: '#237A47' }}>{money(sum(owedToMe))}</b><p className="sub">รอฉันยืนยัน {toConfirm.length} รายการ</p></div>
        <div className="card"><p className="m" style={{ fontSize: 13 }}>รายจ่ายประจำ</p><b style={{ fontSize: 26 }}>{expenses.filter((e) => e.kind === 'recurring').length} รายการ</b><p className="sub">กด "สร้างรอบถัดไป" เมื่อถึงรอบ</p></div>
      </section>
      <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="tabs" role="tablist" style={{ padding: '16px 20px 0' }}>
          {([['all', 'ทั้งหมด'], ['general', 'รายจ่ายทั่วไป'], ['recurring', 'รายจ่ายประจำ']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l} ({expenses.filter((e) => k === 'all' || e.kind === k).length})</button>)}
        </div>
        {list.length === 0 ? <div style={{ padding: 20 }}><Empty>ยังไม่มีรายจ่าย กด "เพิ่มรายจ่าย" เพื่อเริ่ม</Empty></div> : list.map((e) => {
          const sh = byExp[e.id] ?? []; const mine = sh.find((s) => s.user_id === userId);
          return (
            <div key={e.id} className="row wrap" style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', alignItems: 'flex-start' }}>
              <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                <div className="row" style={{ gap: 8 }}><b>{e.title}</b>{e.kind === 'recurring' && <span className="st" style={{ background: '#EAF0FC', color: '#2557B5' }}>ประจำ{e.recur_day ? ` · ทุกวันที่ ${e.recur_day}` : ''}</span>}</div>
                <p className="sub">{e.category} · ครบกำหนด {thShort(e.due_date)} · {nameOf(e.paid_by)} เป็นคนจ่ายไปก่อน{e.note ? ` · ${e.note}` : ''}</p>
                <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
                  {sh.map((s) => <span key={s.id} className="row" title={s.status} style={{ gap: 6, padding: '2px 10px 2px 2px', borderRadius: 999, background: s.status === 'paid' ? '#DDF3E5' : s.status === 'waiting' ? '#FDEFD9' : '#FDE3E1', fontSize: 12 }}><Avatar id={s.user_id} name={nameOf(s.user_id)} size={22} />{nameOf(s.user_id)} {money(s.amount)}</span>)}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}><b style={{ fontSize: 17 }}>{money(e.amount)}</b><div style={{ marginTop: 4 }}><PriBadge p={e.priority} /></div></div>
              <div className="row wrap" style={{ gap: 6, justifyContent: 'flex-end', flex: '0 1 auto' }}>
                {mine && e.paid_by !== userId && <StatusBadge s={mine.status} />}
                {mine && mine.status === 'unpaid' && e.paid_by !== userId && <button className="btn sm pr" onClick={() => { const note = prompt('หมายเหตุ/เลขที่สลิป (ไม่บังคับ)') ?? ''; void rpc('hm_mark_share_paid', { p_share: mine.id, p_note: note || null }, 'แจ้งแล้ว รอผู้รับเงินยืนยัน'); }}>แจ้งว่าจ่ายแล้ว</button>}
                {e.kind === 'recurring' && <button className="btn sm" onClick={() => nextRound(e).catch((x) => toast(errMsg(x)))}>สร้างรอบถัดไป</button>}
                <button className="btn sm ghost" aria-label="แก้ไข" onClick={() => setEditing(e)}><Icon name="edit" size={16} /></button>
              </div>
            </div>);
        })}
        <div className="row wrap sub" style={{ padding: '14px 20px', gap: 8 }}><b>ขั้นตอน:</b><StatusBadge s="unpaid" />ผู้จ่ายกด "แจ้งว่าจ่ายแล้ว" →<StatusBadge s="waiting" />ผู้รับเงินกด "ยืนยันได้รับเงิน" →<StatusBadge s="paid" /></div>
      </section>
      {adding && <AddExpense onClose={() => setAdding(false)} onSaved={reload} />}
      {editing && <EntityForm title="แก้ไขรายจ่าย" initial={editing} onClose={() => setEditing(null)}
        fields={[{ key: 'title', label: 'ชื่อรายการ', full: true, required: true }, { key: 'category', label: 'หมวด', type: 'select', options: EXP_CATS.map((c) => ({ value: c, label: c })) }, { key: 'priority', label: 'ความสำคัญ', type: 'select', options: PRIORITY_OPTIONS }, { key: 'due_date', label: 'ครบกำหนด', type: 'date', required: true }, { key: 'recur_day', label: 'วันที่ของรอบประจำ', type: 'number' }, { key: 'note', label: 'หมายเหตุ', type: 'textarea' }]}
        onSubmit={async (v) => { must(await supabase.from('hm_expenses').update(v).eq('id', editing.id)); await reload(); }}
        onDelete={async () => { must(await supabase.from('hm_expenses').delete().eq('id', editing.id)); await reload(); }} />}
    </Page>
  );
}

function AddExpense({ onClose, onSaved }: { onClose: () => void; onSaved: () => Promise<unknown> }) {
  const { house, active, userId, toast } = useHouse();
  const [f, setF] = useState({ title: '', amount: '', kind: 'general', category: EXP_CATS[0], due_date: todayISO(), recur_day: String(new Date().getDate()), priority: 'P2' as Priority, paid_by: userId, note: '' });
  const [who, setWho] = useState<Record<string, boolean>>(() => Object.fromEntries(active.map((m) => [m.user_id, true])));
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const sel = active.filter((m) => who[m.user_id]);
  const amt = Number(f.amount || 0); const each = sel.length ? Math.round((amt / sel.length) * 100) / 100 : 0;
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!sel.length) { setErr('เลือกผู้รับผิดชอบอย่างน้อย 1 คน'); return; }
    setBusy(true); setErr('');
    try {
      const ex = must(await supabase.from('hm_expenses').insert({ house_id: house.id, title: f.title, amount: amt, kind: f.kind, category: f.category, due_date: f.due_date, recur_day: f.kind === 'recurring' ? Number(f.recur_day) : null, priority: f.priority, paid_by: f.paid_by, note: f.note || null }).select().single()) as Expense;
      must(await supabase.from('hm_expense_shares').insert(sel.map((m) => ({ expense_id: ex.id, house_id: house.id, user_id: m.user_id, amount: each, status: m.user_id === f.paid_by ? 'paid' : 'unpaid' }))));
      toast('บันทึกรายจ่ายแล้ว'); await onSaved(); onClose();
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  return (
    <Modal title="เพิ่มรายจ่าย" onClose={onClose}>
      <form onSubmit={save} className="stack" style={{ gap: 14 }}>
        <div className="seg" role="group" aria-label="ประเภท" style={{ alignSelf: 'flex-start' }}>
          <button type="button" aria-pressed={f.kind === 'general'} onClick={() => set('kind', 'general')}>รายจ่ายทั่วไป</button>
          <button type="button" aria-pressed={f.kind === 'recurring'} onClick={() => set('kind', 'recurring')}>รายจ่ายประจำ</button>
        </div>
        <div className="form-grid">
          <label className="field full">ชื่อรายการ<input required value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="เช่น ค่าไฟฟ้า ธ.ค." /></label>
          <label className="field">จำนวนเงิน (บาท)<input required type="number" min="0" step="any" inputMode="decimal" value={f.amount} onChange={(e) => set('amount', e.target.value)} /></label>
          <label className="field">ครบกำหนด<input required type="date" value={f.due_date} onChange={(e) => set('due_date', e.target.value)} /></label>
          {f.kind === 'recurring' && <label className="field">ทุกวันที่<input type="number" min="1" max="31" value={f.recur_day} onChange={(e) => set('recur_day', e.target.value)} /></label>}
          <label className="field">หมวด<select value={f.category} onChange={(e) => set('category', e.target.value)}>{EXP_CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="field">ความสำคัญ<select value={f.priority} onChange={(e) => set('priority', e.target.value)}>{PRIORITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          <label className="field">ใครจ่ายไปก่อน<select value={f.paid_by} onChange={(e) => set('paid_by', e.target.value)}>{active.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label>
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>ผู้รับผิดชอบ (แตะเพื่อเลือกคนที่หาร)</legend>
          <div className="row wrap" style={{ gap: 8 }}>
            {active.map((m) => <button type="button" key={m.user_id} aria-pressed={!!who[m.user_id]} onClick={() => setWho({ ...who, [m.user_id]: !who[m.user_id] })} className="btn sm" style={{ borderRadius: 999, background: who[m.user_id] ? 'var(--primary-soft)' : '#fff', borderColor: who[m.user_id] ? 'var(--primary)' : 'var(--border)' }}><Avatar id={m.user_id} name={m.display_name} size={22} />{m.display_name}</button>)}
          </div>
          <p style={{ marginTop: 10, background: 'var(--primary-soft)', color: 'var(--primary)', borderRadius: 10, padding: '10px 12px', fontWeight: 600, fontSize: 14 }}>
            {sel.length === 0 ? 'เลือกอย่างน้อย 1 คน' : sel.length === 1 ? `${sel[0].display_name} รับผิดชอบคนเดียว · ${money(amt)}` : `หาร ${sel.length} คน · คนละ ${money(each)}`}
          </p>
        </fieldset>
        <label className="field">หมายเหตุ<input value={f.note} onChange={(e) => set('note', e.target.value)} /></label>
        {err && <p className="err">{err}</p>}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={onClose}>ยกเลิก</button><button className="btn pr" disabled={busy}>บันทึกรายจ่าย</button></div>
      </form>
    </Modal>
  );
}
