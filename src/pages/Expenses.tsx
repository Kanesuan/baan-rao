import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useHouse, useRows } from '../lib/house';
import { supabase, errMsg } from '../lib/supabase';
import { PRIORITY_OPTIONS, addMonths, money, thMonthShort, thShort, todayISO, type Priority } from '../lib/format';
import { KIND_LABEL, lastPaymentMonth, roundsLeft } from '../lib/expenses';
import type { Expense, Share } from '../lib/types';
import { Avatar, Empty, EntityForm, Icon, Modal, Page, PriBadge, StatusBadge, must } from '../components/ui';

export const EXP_CATS = ['ค่าน้ำ-ไฟ-เน็ต', 'อาหาร & ของใช้', 'ที่อยู่อาศัย', 'ผ่อนชำระ', 'ส่วนกลาง', 'เดินทาง', 'ประกัน', 'บำรุงรักษา', 'สัตว์เลี้ยง', 'อื่นๆ'];
type Kind = Expense['kind']; type Scope = Expense['scope'];
const KIND_STYLE: Record<Kind, [string, string]> = { general: ['#F0EEE8', '#5F5D58'], recurring: ['#EAF0FC', '#2557B5'], installment: ['#EDE6FB', '#5B33A8'] };

export function ExpensesPage() {
  const { userId, nameOf, toast } = useHouse();
  const [expenses, reloadEx] = useRows<Expense>('hm_expenses', { order: 'due_date', asc: false });
  const [shares, reloadSh] = useRows<Share>('hm_expense_shares');
  const [params, setParams] = useSearchParams();
  const [scope, setScope] = useState<Scope>(params.get('scope') === 'personal' ? 'personal' : 'house');
  const [tab, setTab] = useState<'all' | Kind>((params.get('tab') as Kind) || 'all');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [openSeries, setOpenSeries] = useState<string | null>(null);
  useEffect(() => { if (params.get('add')) { setAdding(true); setParams({}, { replace: true }); } }, [params, setParams]);
  const reload = () => Promise.all([reloadEx(), reloadSh()]);

  const byExp = useMemo(() => { const m: Record<string, Share[]> = {}; shares.forEach((s) => (m[s.expense_id] ||= []).push(s)); return m; }, [shares]);
  const exMap = useMemo(() => Object.fromEntries(expenses.map((e) => [e.id, e])), [expenses]);
  const house = expenses.filter((e) => e.scope === 'house');
  const mine = expenses.filter((e) => e.scope === 'personal' && e.created_by === userId);
  const pool = scope === 'house' ? house : mine;

  // one card per item: general rows as-is, recurring/installment = latest round of the series
  const cards = useMemo(() => {
    const seen = new Set<string>(); const out: { head: Expense; older: Expense[] }[] = [];
    for (const e of pool) { // already newest first
      if (e.kind === 'general') { out.push({ head: e, older: [] }); continue; }
      if (seen.has(e.series_id)) continue; seen.add(e.series_id);
      out.push({ head: e, older: pool.filter((x) => x.series_id === e.series_id && x.id !== e.id) });
    }
    return out;
  }, [pool]);
  const list = cards.filter((c) => tab === 'all' || c.head.kind === tab);

  const iOwe = shares.filter((s) => s.user_id === userId && s.status !== 'paid' && exMap[s.expense_id]?.paid_by !== userId);
  const owedToMe = shares.filter((s) => s.user_id !== userId && s.status !== 'paid' && exMap[s.expense_id]?.paid_by === userId);
  const toConfirm = owedToMe.filter((s) => s.status === 'waiting');
  const sum = (a: Share[]) => a.reduce((t, s) => t + Number(s.amount), 0);
  const monthly = (arr: Expense[]) => cards.filter((c) => c.head.kind !== 'general' && arr.includes(c.head) && (c.head.kind === 'recurring' || roundsLeft(c.head) > 0)).reduce((t, c) => t + Number(c.head.amount), 0);

  async function rpc(fn: string, args: Record<string, unknown>, ok: string) {
    const { error } = await supabase.rpc(fn, args);
    if (error) toast(errMsg(error)); else { toast(ok); await reloadSh(); }
  }
  async function nextRound(e: Expense) {
    if (e.kind === 'installment' && (e.round_no ?? 1) >= (e.months ?? 1)) { toast('ผ่อนครบทุกงวดแล้ว'); return; }
    const due = addMonths(e.due_date, 1);
    const { id: _i, created_at: _c, created_by: _cb, ...rest } = e;
    const ne = must(await supabase.from('hm_expenses').insert({ ...rest, due_date: due, round_no: e.kind === 'installment' ? (e.round_no ?? 1) + 1 : null }).select().single()) as Expense;
    const old = byExp[e.id] ?? [];
    if (old.length) must(await supabase.from('hm_expense_shares').insert(old.map((s) => ({ expense_id: ne.id, house_id: ne.house_id, user_id: s.user_id, amount: s.amount, status: s.user_id === ne.paid_by ? 'paid' : 'unpaid' }))));
    toast(e.kind === 'installment' ? `ขึ้นงวดที่ ${ne.round_no}/${e.months} แล้ว` : `สร้างรอบ ${thShort(due)} แล้ว`); await reload();
  }

  const shareChips = (e: Expense) => (byExp[e.id] ?? []).map((s) => (
    <span key={s.id} className="row" title={s.status} style={{ gap: 6, padding: '2px 10px 2px 2px', borderRadius: 999, background: s.status === 'paid' ? '#DDF3E5' : s.status === 'waiting' ? '#FDEFD9' : '#FDE3E1', fontSize: 12 }}><Avatar id={s.user_id} name={nameOf(s.user_id)} size={22} />{nameOf(s.user_id)} {money(s.amount)}</span>));
  const myActions = (e: Expense) => { const my = (byExp[e.id] ?? []).find((s) => s.user_id === userId); if (!my || e.paid_by === userId) return null; return (<>
    <StatusBadge s={my.status} />
    {my.status === 'unpaid' && <button className="btn sm pr" onClick={() => { const note = prompt('หมายเหตุ/เลขที่สลิป (ไม่บังคับ)') ?? ''; void rpc('hm_mark_share_paid', { p_share: my.id, p_note: note || null }, 'แจ้งแล้ว รอผู้รับเงินยืนยัน'); }}>แจ้งว่าจ่ายแล้ว</button>}
  </>); };

  return (
    <Page title="ค่าใช้จ่าย" sub="รายจ่ายทั่วไป ประจำ และผ่อนชำระ · ของส่วนรวมหรือส่วนตัว · แท็กผู้รับผิดชอบได้" action={<button className="btn pr" onClick={() => setAdding(true)}><Icon name="plus" size={18} color="#fff" sw={2} />เพิ่มรายจ่าย</button>}>
      {toConfirm.map((s) => { const e = exMap[s.expense_id]; return (
        <section key={s.id} className="row wrap" style={{ padding: '14px 16px', borderRadius: 14, background: '#FFF8EC', border: '1px solid #F5DFB5' }}>
          <Avatar id={s.user_id} name={nameOf(s.user_id)} size={40} />
          <div style={{ flex: '1 1 260px' }}><b>{nameOf(s.user_id)} แจ้งว่าโอน{e?.title} {money(s.amount)} ให้คุณแล้ว</b><p className="sub">{s.slip_note ? `หมายเหตุ: ${s.slip_note}` : 'ตรวจสอบยอดในบัญชีแล้วกดยืนยันเพื่อปิดยอด'}</p></div>
          <button className="btn" onClick={() => rpc('hm_confirm_share', { p_share: s.id, p_accept: false }, 'ส่งกลับเป็นยังไม่จ่ายแล้ว')}>ยังไม่ได้รับ</button>
          <button className="btn pr" onClick={() => rpc('hm_confirm_share', { p_share: s.id, p_accept: true }, 'ยืนยันรับเงินแล้ว')}>ยืนยันได้รับเงิน</button>
        </section>); })}

      <div className="seg" role="group" aria-label="ขอบเขต" style={{ alignSelf: 'flex-start' }}>
        <button aria-pressed={scope === 'house'} onClick={() => setScope('house')}>ส่วนรวม (ทุกคนในบ้านเห็น)</button>
        <button aria-pressed={scope === 'personal'} onClick={() => setScope('personal')}><Icon name="lock" size={13} sw={2} /> ส่วนตัว (เห็นคนเดียว)</button>
      </div>

      {scope === 'house' ? (
        <section className="grid-auto">
          <div className="card"><p className="m" style={{ fontSize: 13 }}>ฉันต้องจ่ายคนอื่น</p><b style={{ fontSize: 26, color: '#C2392F' }}>{money(sum(iOwe))}</b><p className="sub">{iOwe.length} รายการ</p></div>
          <div className="card"><p className="m" style={{ fontSize: 13 }}>คนอื่นค้างฉัน</p><b style={{ fontSize: 26, color: '#237A47' }}>{money(sum(owedToMe))}</b><p className="sub">รอฉันยืนยัน {toConfirm.length} รายการ</p></div>
          <div className="card"><p className="m" style={{ fontSize: 13 }}>ประจำ + ผ่อน ของบ้าน / เดือน</p><b style={{ fontSize: 26 }}>{money(monthly(house))}</b><p className="sub">ทั้งบ้านรวมกัน</p></div>
        </section>
      ) : (
        <section className="grid-auto">
          <div className="card"><p className="m" style={{ fontSize: 13 }}>ประจำ + ผ่อน ส่วนตัว / เดือน</p><b style={{ fontSize: 26 }}>{money(monthly(mine))}</b><p className="sub">ไปรวมในหน้า Cash flow ของฉันอัตโนมัติ</p></div>
          <div className="card"><p className="m" style={{ fontSize: 13 }}>รายการส่วนตัว</p><b style={{ fontSize: 26 }}>{cards.length} รายการ</b><p className="sub">สมาชิกคนอื่นมองไม่เห็น</p></div>
        </section>
      )}

      <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="tabs" role="tablist" style={{ padding: '16px 20px 0' }}>
          {([['all', 'ทั้งหมด'], ['general', 'ทั่วไป'], ['recurring', 'ประจำ'], ['installment', 'ผ่อนชำระ']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l} ({cards.filter((c) => k === 'all' || c.head.kind === k).length})</button>)}
        </div>
        {list.length === 0 ? <div style={{ padding: 20 }}><Empty>ยังไม่มีรายการ{scope === 'personal' ? 'ส่วนตัว' : ''} กด "เพิ่มรายจ่าย"</Empty></div> : list.map(({ head: e, older }) => {
          const left = roundsLeft(e); const done = e.kind === 'installment' && left === 0;
          const openOld = older.filter((o) => (byExp[o.id] ?? []).some((s) => s.status !== 'paid'));
          return (
            <div key={e.id} style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', opacity: done ? 0.6 : 1 }}>
              <div className="row wrap" style={{ alignItems: 'flex-start' }}>
                <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                  <div className="row wrap" style={{ gap: 8 }}><b>{e.title}</b><span className="st" style={{ background: KIND_STYLE[e.kind][0], color: KIND_STYLE[e.kind][1] }}>{KIND_LABEL[e.kind]}{e.kind === 'installment' ? ` งวด ${e.round_no}/${e.months}` : e.kind === 'recurring' && e.recur_day ? ` · ทุกวันที่ ${e.recur_day}` : ''}</span></div>
                  <p className="sub">{e.category}{e.store ? ` · ${e.store}` : ''} · ครบกำหนด {thShort(e.due_date)}{e.scope === 'house' ? ` · ${nameOf(e.paid_by)} จ่ายไปก่อน` : ''}{e.note ? ` · ${e.note}` : ''}</p>
                  {e.kind === 'installment' && e.months && (
                    <div className="row" style={{ gap: 10, marginTop: 8, maxWidth: 420 }}>
                      <div className="bar grow"><span style={{ width: `${((e.round_no ?? 1) - 1) / e.months * 100}%`, background: '#7A4FD6' }} /></div>
                      <span className="sub" style={{ whiteSpace: 'nowrap' }}>{done ? 'ผ่อนครบแล้ว' : `อีก ${left} งวด · จบ ${thMonthShort(lastPaymentMonth(e))}`}</span>
                    </div>
                  )}
                  {e.scope === 'house' && <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>{shareChips(e)}</div>}
                </div>
                <div style={{ textAlign: 'right' }}><b style={{ fontSize: 17 }}>{money(e.amount)}</b><div className="sub">{e.kind === 'general' ? '' : e.kind === 'installment' ? 'ต่องวด' : 'ต่อเดือน'}</div><div style={{ marginTop: 4 }}><PriBadge p={e.priority} /></div></div>
                <div className="row wrap" style={{ gap: 6, justifyContent: 'flex-end' }}>
                  {myActions(e)}
                  {e.kind !== 'general' && !done && <button className="btn sm" onClick={() => nextRound(e).catch((x) => toast(errMsg(x)))}>{e.kind === 'installment' ? 'ขึ้นงวดถัดไป' : 'สร้างรอบถัดไป'}</button>}
                  {older.length > 0 && <button className="btn sm ghost" onClick={() => setOpenSeries(openSeries === e.series_id ? null : e.series_id)}>ประวัติ {older.length} รอบ{openOld.length ? ` · ค้าง ${openOld.length}` : ''}</button>}
                  <button className="btn sm ghost" aria-label="แก้ไข" onClick={() => setEditing(e)}><Icon name="edit" size={16} /></button>
                </div>
              </div>
              {(openSeries === e.series_id ? older : openOld).map((o) => (
                <div key={o.id} className="row wrap" style={{ marginTop: 10, marginLeft: 16, padding: '8px 12px', borderRadius: 10, background: 'var(--bg)', gap: 8, fontSize: 13 }}>
                  <span style={{ minWidth: 120 }}>{o.kind === 'installment' ? `งวด ${o.round_no}` : 'รอบ'} · {thShort(o.due_date)}</span>
                  <span className="row wrap grow" style={{ gap: 6 }}>{shareChips(o)}</span>
                  {myActions(o)}
                  <button className="btn sm ghost" aria-label="แก้ไขรอบนี้" onClick={() => setEditing(o)}><Icon name="edit" size={14} /></button>
                </div>
              ))}
            </div>);
        })}
        {scope === 'house' && <div className="row wrap sub" style={{ padding: '14px 20px', gap: 8 }}><b>ขั้นตอน:</b><StatusBadge s="unpaid" />ผู้จ่ายกด "แจ้งว่าจ่ายแล้ว" →<StatusBadge s="waiting" />ผู้รับเงินกด "ยืนยันได้รับเงิน" →<StatusBadge s="paid" /></div>}
      </section>
      {adding && <AddExpense initialScope={scope} onClose={() => setAdding(false)} onSaved={reload} />}
      {editing && <EntityForm title="แก้ไขรายจ่าย" initial={editing} onClose={() => setEditing(null)}
        fields={[{ key: 'title', label: 'ชื่อรายการ', full: true, required: true }, { key: 'category', label: 'หมวด', type: 'select', options: EXP_CATS.map((c) => ({ value: c, label: c })) }, { key: 'priority', label: 'ความสำคัญ', type: 'select', options: PRIORITY_OPTIONS }, { key: 'kind', label: 'ประเภท', type: 'select', options: [{ value: 'general', label: 'ทั่วไป' }, { value: 'recurring', label: 'ประจำ' }, { value: 'installment', label: 'ผ่อน' }] }, { key: 'amount', label: 'จำนวนเงิน (ต่อรอบ/งวด)', type: 'number', required: true }, { key: 'due_date', label: 'ครบกำหนด', type: 'date', required: true }, { key: 'recur_day', label: 'จ่ายทุกวันที่', type: 'number' }, { key: 'months', label: 'ผ่อนทั้งหมดกี่งวด', type: 'number' }, { key: 'round_no', label: 'รอบนี้คืองวดที่', type: 'number' }, { key: 'store', label: 'ร้าน / ช่องทาง' }, { key: 'note', label: 'หมายเหตุ', type: 'textarea' }]}
        onSubmit={async (v) => { must(await supabase.from('hm_expenses').update(v).eq('id', editing.id)); await reload(); }}
        onDelete={async () => { must(await supabase.from('hm_expenses').delete().eq('id', editing.id)); await reload(); }} />}
    </Page>
  );
}

export function AddExpense({ onClose, onSaved, initialScope = 'house', initialKind = 'general' }: { onClose: () => void; onSaved: () => Promise<unknown>; initialScope?: Scope; initialKind?: Kind }) {
  const { house, active, userId, toast } = useHouse();
  const [scope, setScope] = useState<Scope>(initialScope);
  const [f, setF] = useState({ title: '', amount: '', total: '', months: '10', round_no: '1', store: '', kind: initialKind as Kind, category: EXP_CATS[0], due_date: todayISO(), recur_day: String(new Date().getDate()), priority: 'P2' as Priority, paid_by: userId, note: '' });
  const [who, setWho] = useState<Record<string, boolean>>(() => Object.fromEntries(active.map((m) => [m.user_id, true])));
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  const inst = f.kind === 'installment';
  const amt = inst ? Math.round((Number(f.total || 0) / Math.max(1, Number(f.months || 1))) * 100) / 100 : Number(f.amount || 0);
  const sel = scope === 'personal' ? active.filter((m) => m.user_id === userId) : active.filter((m) => who[m.user_id]);
  const each = sel.length ? Math.round((amt / sel.length) * 100) / 100 : 0;
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!sel.length) { setErr('เลือกผู้รับผิดชอบอย่างน้อย 1 คน'); return; }
    setBusy(true); setErr('');
    try {
      const payer = scope === 'personal' ? userId : f.paid_by;
      const ex = must(await supabase.from('hm_expenses').insert({
        house_id: house.id, scope, title: f.title, amount: amt, kind: f.kind, category: inst ? 'ผ่อนชำระ' : f.category, due_date: f.due_date,
        recur_day: f.kind === 'general' ? null : Number(f.recur_day), months: inst ? Number(f.months) : null, round_no: inst ? Number(f.round_no) : null,
        store: f.store || null, priority: f.priority, paid_by: payer, note: f.note || null,
      }).select().single()) as Expense;
      if (scope === 'house') must(await supabase.from('hm_expense_shares').insert(sel.map((m) => ({ expense_id: ex.id, house_id: house.id, user_id: m.user_id, amount: each, status: m.user_id === payer ? 'paid' : 'unpaid' }))));
      toast('บันทึกแล้ว'); await onSaved(); onClose();
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  return (
    <Modal title="เพิ่มรายจ่าย" onClose={onClose}>
      <form onSubmit={save} className="stack" style={{ gap: 14 }}>
        <div className="seg" role="group" aria-label="ขอบเขต" style={{ alignSelf: 'flex-start' }}>
          <button type="button" aria-pressed={scope === 'house'} onClick={() => setScope('house')}>ส่วนรวม</button>
          <button type="button" aria-pressed={scope === 'personal'} onClick={() => setScope('personal')}>ส่วนตัว</button>
        </div>
        <p className="sub" style={{ marginTop: -6 }}>{scope === 'house' ? 'สมาชิกทุกคนในบ้านเห็น แท็กคนที่ต้องรับผิดชอบเพื่อหารกันได้' : 'เห็นเฉพาะคุณ และนำไปคำนวณใน Cash flow ของฉัน'}</p>
        <div className="seg" role="group" aria-label="ประเภท" style={{ alignSelf: 'flex-start' }}>
          {(['general', 'recurring', 'installment'] as Kind[]).map((k) => <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => set('kind', k)}>{k === 'general' ? 'ทั่วไป (ครั้งเดียว)' : k === 'recurring' ? 'ประจำทุกเดือน' : 'ผ่อนชำระ'}</button>)}
        </div>
        <div className="form-grid">
          <label className="field full">{inst ? 'ของที่ผ่อน' : 'ชื่อรายการ'}<input required value={f.title} onChange={(e) => set('title', e.target.value)} placeholder={inst ? 'เช่น ทีวี Samsung 65"' : 'เช่น ค่าไฟฟ้า ธ.ค.'} /></label>
          {inst ? (<>
            <label className="field">ราคารวม<input required type="number" min="0" step="any" inputMode="decimal" value={f.total} onChange={(e) => set('total', e.target.value)} /></label>
            <label className="field">ผ่อนทั้งหมดกี่งวด<input required type="number" min="1" value={f.months} onChange={(e) => set('months', e.target.value)} /></label>
            <label className="field">งวดที่จะจ่ายครั้งนี้<input required type="number" min="1" value={f.round_no} onChange={(e) => set('round_no', e.target.value)} /></label>
            <label className="field">ร้าน / ช่องทาง<input value={f.store} onChange={(e) => set('store', e.target.value)} placeholder="บัตรเครดิต 0%" /></label>
          </>) : (
            <label className="field">จำนวนเงิน{f.kind === 'recurring' ? ' / เดือน' : ''}<input required type="number" min="0" step="any" inputMode="decimal" value={f.amount} onChange={(e) => set('amount', e.target.value)} /></label>
          )}
          <label className="field">{f.kind === 'general' ? 'ครบกำหนด' : 'ครบกำหนดรอบนี้'}<input required type="date" value={f.due_date} onChange={(e) => set('due_date', e.target.value)} /></label>
          {f.kind !== 'general' && <label className="field">จ่ายทุกวันที่<input type="number" min="1" max="31" value={f.recur_day} onChange={(e) => set('recur_day', e.target.value)} /></label>}
          {!inst && <label className="field">หมวด<select value={f.category} onChange={(e) => set('category', e.target.value)}>{EXP_CATS.map((c) => <option key={c}>{c}</option>)}</select></label>}
          <label className="field">ความสำคัญ<select value={f.priority} onChange={(e) => set('priority', e.target.value)}>{PRIORITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          {scope === 'house' && <label className="field">ใครจ่ายไปก่อน<select value={f.paid_by} onChange={(e) => set('paid_by', e.target.value)}>{active.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label>}
        </div>
        {scope === 'house' && (
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>ผู้รับผิดชอบ (แตะเพื่อแท็กชื่อ)</legend>
            <div className="row wrap" style={{ gap: 8 }}>
              {active.map((m) => <button type="button" key={m.user_id} aria-pressed={!!who[m.user_id]} onClick={() => setWho({ ...who, [m.user_id]: !who[m.user_id] })} className="btn sm" style={{ borderRadius: 999, background: who[m.user_id] ? 'var(--primary-soft)' : '#fff', borderColor: who[m.user_id] ? 'var(--primary)' : 'var(--border)' }}><Avatar id={m.user_id} name={m.display_name} size={22} />{m.display_name}</button>)}
            </div>
          </fieldset>
        )}
        <p style={{ background: 'var(--primary-soft)', color: 'var(--primary)', borderRadius: 10, padding: '10px 12px', fontWeight: 600, fontSize: 14 }}>
          {inst ? `ผ่อน${f.months} งวด · งวดละ ${money(amt)} · ` : ''}
          {scope === 'personal' ? 'คุณรับผิดชอบคนเดียว' : sel.length === 0 ? 'เลือกอย่างน้อย 1 คน' : sel.length === 1 ? `${sel[0].display_name} รับผิดชอบคนเดียว` : `หาร ${sel.length} คน · คนละ ${money(each)}`}
        </p>
        <label className="field">หมายเหตุ<input value={f.note} onChange={(e) => set('note', e.target.value)} /></label>
        {err && <p className="err">{err}</p>}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={onClose}>ยกเลิก</button><button className="btn pr" disabled={busy}>บันทึก</button></div>
      </form>
    </Modal>
  );
}
