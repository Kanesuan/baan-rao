import { useEffect, useMemo, useState } from 'react';
import { celebrate } from '../lib/celebrate';
import { useSearchParams } from 'react-router-dom';
import { useHouse, useRows } from '../lib/house';
import { supabase, errMsg } from '../lib/supabase';
import { addMonths, money, parseISO, thMonthShort, thShort, todayISO, type Priority } from '../lib/format';
import { KIND_LABEL, lastPaymentMonth, roundsLeft } from '../lib/expenses';
import type { Expense, Share } from '../lib/types';
import { Avatar, Choices, Empty, EntityForm, Icon, IconBox, Modal, Page, PriBadge, PRIORITY_CHOICES, must } from '../components/ui';
import { useDialog } from '../components/dialog';
import { PayCards, usePayLists } from '../components/PayCards';

export const EXP_CATS = ['ค่าน้ำ-ไฟ-เน็ต', 'อาหาร & ของใช้', 'ที่อยู่อาศัย', 'ผ่อนชำระ', 'ส่วนกลาง', 'เดินทาง', 'ประกัน', 'บำรุงรักษา', 'สัตว์เลี้ยง', 'อื่นๆ'];
const CAT_ICON: Record<string, [string, string]> = {
  'ค่าน้ำ-ไฟ-เน็ต': ['bolt', '#D58A12'], 'อาหาร & ของใช้': ['cart', '#237A47'], 'ที่อยู่อาศัย': ['home', '#1E5B4F'], 'ผ่อนชำระ': ['card', '#7A4FD6'],
  'ส่วนกลาง': ['users', '#2F6FDE'], 'เดินทาง': ['send', '#14998B'], 'ประกัน': ['lock', '#5E5A53'], 'บำรุงรักษา': ['wrench', '#E07A1F'], 'สัตว์เลี้ยง': ['paw', '#D9487A'], 'อื่นๆ': ['dots', '#8A8276'],
};
type Kind = Expense['kind']; type Scope = Expense['scope'];
const KIND_STYLE: Record<Kind, [string, string]> = { general: ['#F0EEE8', '#4F4C46'], recurring: ['#E6EEFC', '#1F4FA8'], installment: ['#EDE6FB', '#5B33A8'] };
const KIND_CHOICES = [
  { value: 'general' as Kind, label: 'จ่ายครั้งเดียว', desc: 'เช่น ซื้อของ ค่าซ่อม', icon: 'check', color: '#4F4C46' },
  { value: 'recurring' as Kind, label: 'จ่ายทุกเดือน', desc: 'เช่น ค่าไฟ ค่าเน็ต', icon: 'calendar', color: '#2F6FDE' },
  { value: 'installment' as Kind, label: 'ผ่อนเป็นงวด', desc: 'เช่น ผ่อนทีวี 10 เดือน', icon: 'card', color: '#7A4FD6' },
];

export function ExpensesPage() {
  const { userId, nameOf, toast, active } = useHouse();
  const dialog = useDialog();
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
  const house = expenses.filter((e) => e.scope === 'house');
  const mine = expenses.filter((e) => e.scope === 'personal' && e.created_by === userId);
  const pool = scope === 'house' ? house : mine;

  // one card per item: one-off rows as-is, monthly/installment = latest round of the series
  const cards = useMemo(() => {
    const seen = new Set<string>(); const out: { head: Expense; older: Expense[] }[] = [];
    for (const e of pool) {
      if (e.kind === 'general') { out.push({ head: e, older: [] }); continue; }
      if (seen.has(e.series_id)) continue; seen.add(e.series_id);
      out.push({ head: e, older: pool.filter((x) => x.series_id === e.series_id && x.id !== e.id) });
    }
    return out;
  }, [pool]);
  const list = cards.filter((c) => tab === 'all' || c.head.kind === tab);
  const { iOwe, owedToMe } = usePayLists(house, shares);
  const sum = (a: Share[]) => a.reduce((t, s) => t + Number(s.amount), 0);
  const monthly = (arr: Expense[]) => cards.filter((c) => c.head.kind !== 'general' && arr.includes(c.head) && (c.head.kind === 'recurring' || roundsLeft(c.head) > 0)).reduce((t, c) => t + Number(c.head.amount), 0);

  async function nextRound(e: Expense) {
    if (e.kind === 'installment' && (e.round_no ?? 1) >= (e.months ?? 1)) { toast('ผ่อนครบทุกงวดแล้ว'); return; }
    const due = addMonths(e.due_date, 1);
    const label = e.kind === 'installment' ? `งวดที่ ${(e.round_no ?? 1) + 1} (${thShort(due)})` : `รอบเดือน${thMonthShort(parseISO(due))}`;
    if (!(await dialog.confirm({ title: `เพิ่ม${label}ของ "${e.title}"?`, message: `ยอด ${money(e.amount)} คนรับผิดชอบเหมือนรอบนี้`, ok: 'เพิ่มเลย', mood: 'happy' }))) return;
    const { id: _i, created_at: _c, created_by: _cb, ...rest } = e;
    const ne = must(await supabase.from('hm_expenses').insert({ ...rest, due_date: due, round_no: e.kind === 'installment' ? (e.round_no ?? 1) + 1 : null }).select().single()) as Expense;
    const old = byExp[e.id] ?? [];
    if (old.length) must(await supabase.from('hm_expense_shares').insert(old.map((s) => ({ expense_id: ne.id, house_id: ne.house_id, user_id: s.user_id, amount: s.amount, status: s.user_id === ne.paid_by ? 'paid' : 'unpaid' }))));
    toast(`เพิ่ม${label}แล้ว`); await reload();
  }

  const STATUS_WORD = { paid: ['#DDF3E5', '#1F6B3D', 'จ่ายแล้ว'], waiting: ['#FDEFD9', '#7E4D06', 'รอยืนยัน'], unpaid: ['#FDE3E1', '#A62E25', 'ยังไม่จ่าย'] } as const;
  async function undoOwn(s: Share) {
    if (!(await dialog.confirm({ title: 'เปลี่ยนเป็น "ยังไม่จ่าย"?', message: 'ใช้เมื่อกด "จ่ายแล้ว" ผิด', ok: 'ใช่ ยังไม่ได้จ่าย' }))) return;
    const { error } = await supabase.rpc('hm_set_own_share', { p_share: s.id, p_paid: false });
    if (error) toast(errMsg(error)); else { toast('เปลี่ยนเป็น "ยังไม่จ่าย" แล้ว'); await reloadSh(); }
  }
  const shareChips = (e: Expense) => (byExp[e.id] ?? []).map((s) => { const w = STATUS_WORD[s.status]; const style = { gap: 6, padding: '3px 12px 3px 3px', borderRadius: 999, background: w[0], color: w[1], fontSize: 14, fontWeight: 600, border: 0, font: 'inherit', cursor: 'pointer' } as const;
    const inner = <><Avatar id={s.user_id} name={nameOf(s.user_id)} size={26} />{s.user_id === userId ? 'คุณ' : nameOf(s.user_id)} {money(s.amount)} · {e.paid_by && s.user_id === e.paid_by ? 'จ่ายไปก่อน' : w[2]}</>;
    return !e.paid_by && s.user_id === userId && s.status === 'paid'
      ? <button key={s.id} className="row" style={style} onClick={() => undoOwn(s)} title="แตะถ้ากดผิด">{inner}</button>
      : <span key={s.id} className="row" style={{ ...style, cursor: 'default' }}>{inner}</span>; });

  return (
    <Page title="ค่าใช้จ่าย" sub="จดทุกอย่างที่ต้องจ่าย ทั้งของบ้านและของตัวเอง"
      help={<>กดปุ่ม <b>"จดรายจ่ายใหม่"</b> แล้วตอบคำถามทีละข้อ ระบบจะหารเงินให้เอง<br />ถ้ามีคนต้องโอนเงินให้กัน จะขึ้นเป็นการ์ดด้านบน กดปุ่มเดียวก็เสร็จ<br />เลือก <b>"ของส่วนตัว"</b> ถ้าไม่อยากให้คนอื่นในบ้านเห็น</>}
      action={<button className="btn warm lg" onClick={() => setAdding(true)}><Icon name="plus" size={22} color="#fff" sw={2.4} />จดรายจ่ายใหม่</button>}>
      <PayCards expenses={house} shares={shares} onDone={reloadSh} />

      <Choices value={scope} onChange={setScope} label="ดูรายจ่ายของ" columns={2} options={[
        { value: 'house', label: 'ของส่วนรวม', desc: 'ทุกคนในบ้านเห็น', icon: 'users', color: '#1E5B4F' },
        { value: 'personal', label: 'ของส่วนตัว', desc: 'เห็นแค่คุณคนเดียว', icon: 'lock', color: '#7A4FD6' },
      ]} />

      <section className="grid-auto">
        {scope === 'house' ? (<>
          <div className="card"><p className="m">คุณต้องโอนให้คนอื่น</p><b style={{ fontSize: 28, color: sum(iOwe) ? 'var(--danger)' : 'var(--ok)' }}>{sum(iOwe) ? money(sum(iOwe)) : 'ไม่มี'}</b></div>
          <div className="card"><p className="m">คนอื่นยังค้างคุณ</p><b style={{ fontSize: 28 }}>{sum(owedToMe) ? money(sum(owedToMe)) : 'ไม่มี'}</b></div>
          <div className="card"><p className="m">บ้านจ่ายประจำทุกเดือน</p><b style={{ fontSize: 28 }}>{money(monthly(house))}</b><p className="sub">รวมค่าผ่อนที่ยังไม่หมด</p></div>
        </>) : (<>
          <div className="card"><p className="m">คุณจ่ายประจำทุกเดือน</p><b style={{ fontSize: 28 }}>{money(monthly(mine))}</b><p className="sub">ตัวเลขนี้ไปรวมในหน้า "เงินของฉัน" ให้เอง</p></div>
          <div className="card"><p className="m">รายการส่วนตัว</p><b style={{ fontSize: 28 }}>{cards.length} รายการ</b><p className="sub">คนอื่นในบ้านมองไม่เห็น</p></div>
        </>)}
      </section>

      <div className="tabs" role="tablist">
        {([['all', 'ทั้งหมด'], ['general', 'จ่ายครั้งเดียว'], ['recurring', 'จ่ายทุกเดือน'], ['installment', 'ผ่อนเป็นงวด']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l} ({cards.filter((c) => k === 'all' || c.head.kind === k).length})</button>)}
      </div>

      {list.length === 0 ? <Empty action={<button className="btn pr" onClick={() => setAdding(true)}><Icon name="plus" size={20} />จดรายจ่ายใหม่</button>}>ยังไม่มีรายการ{scope === 'personal' ? 'ส่วนตัว' : ''}ในหมวดนี้</Empty> : (
        <section className="stack" style={{ gap: 12 }}>
          {list.map(({ head: e, older }) => {
            const left = roundsLeft(e); const done = e.kind === 'installment' && left === 0;
            const openOld = older.filter((o) => (byExp[o.id] ?? []).some((s) => s.status !== 'paid'));
            const [ic, col] = CAT_ICON[e.category] ?? CAT_ICON['อื่นๆ'];
            return (
              <article key={e.id} className="card" style={{ padding: 16, opacity: done ? 0.65 : 1 }}>
                <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
                  <IconBox name={ic} color={col} size={48} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row wrap" style={{ gap: 8, justifyContent: 'space-between' }}>
                      <b style={{ fontSize: 18 }}>{e.title}</b>
                      <b style={{ fontSize: 20 }}>{money(e.amount)}<span className="sub" style={{ fontWeight: 400 }}>{e.kind === 'installment' ? ' /งวด' : e.kind === 'recurring' ? ' /เดือน' : ''}</span></b>
                    </div>
                    <div className="row wrap" style={{ gap: 8, marginTop: 4 }}>
                      <span className="st" style={{ background: KIND_STYLE[e.kind][0], color: KIND_STYLE[e.kind][1] }}>{KIND_LABEL[e.kind]}{e.kind === 'installment' ? ` · งวด ${e.round_no}/${e.months}` : ''}</span>
                      {e.priority !== 'P2' && <PriBadge p={e.priority} />}
                    </div>
                    <p className="m" style={{ fontSize: 15, marginTop: 6 }}>
                      ครบกำหนด {thShort(e.due_date)}{e.kind === 'recurring' && e.recur_day ? ` (ทุกวันที่ ${e.recur_day})` : ''}{e.scope === 'house' ? (e.paid_by ? ` · ${e.paid_by === userId ? 'คุณ' : nameOf(e.paid_by)}จ่ายไปก่อน` : ' · ต่างคนต่างจ่ายส่วนของตัวเอง') : ''}{e.store ? ` · ${e.store}` : ''}{e.note ? ` · ${e.note}` : ''}
                    </p>
                    {e.kind === 'installment' && e.months && (
                      <div className="row" style={{ gap: 10, marginTop: 8, maxWidth: 460 }}>
                        <div className="bar grow"><span style={{ width: `${((e.round_no ?? 1) - 1) / e.months * 100}%`, background: '#7A4FD6' }} /></div>
                        <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', color: '#5B33A8' }}>{done ? 'ผ่อนครบแล้ว' : `เหลืออีก ${left} งวด · หมด ${thMonthShort(lastPaymentMonth(e))}`}</span>
                      </div>
                    )}
                    {e.scope === 'house' && <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>{shareChips(e)}</div>}
                  </div>
                </div>
                <div className="row wrap" style={{ gap: 8, marginTop: 12, justifyContent: 'flex-end' }}>
                  {older.length > 0 && <button className="btn sm ghost" onClick={() => setOpenSeries(openSeries === e.series_id ? null : e.series_id)}>{openSeries === e.series_id ? 'ซ่อนรอบก่อนๆ' : `ดูรอบก่อนๆ (${older.length})`}{openOld.length ? ` · ค้าง ${openOld.length}` : ''}</button>}
                  <button className="btn sm" onClick={() => setEditing(e)}><Icon name="edit" size={18} />แก้ไข</button>
                  {e.kind !== 'general' && !done && <button className="btn sm pr" onClick={() => nextRound(e).catch((x) => toast(errMsg(x)))}><Icon name="plus" size={18} />{e.kind === 'installment' ? 'เพิ่มงวดถัดไป' : 'เพิ่มรอบเดือนหน้า'}</button>}
                </div>
                {(openSeries === e.series_id ? older : openOld).map((o) => (
                  <div key={o.id} className="row wrap" style={{ marginTop: 10, padding: '10px 12px', borderRadius: 12, background: 'var(--bg)', gap: 8 }}>
                    <b style={{ minWidth: 130, fontSize: 15 }}>{o.kind === 'installment' ? `งวด ${o.round_no}` : 'รอบ'} · {thShort(o.due_date)}</b>
                    <span className="row wrap grow" style={{ gap: 6 }}>{o.scope === 'house' ? shareChips(o) : <span className="sub">{money(o.amount)}</span>}</span>
                    <button className="btn sm ghost" onClick={() => setEditing(o)}><Icon name="edit" size={16} />แก้ไข</button>
                  </div>
                ))}
              </article>);
          })}
        </section>
      )}
      {scope === 'house' && <p className="sub" style={{ fontSize: 14 }}>เวลามีคนจ่ายไปก่อน: คนที่ต้องโอนกด <b>"ฉันโอนแล้ว"</b> → คนรับเงินกด <b>"ได้รับเงินแล้ว"</b> → เรียบร้อย · ถ้าต่างคนต่างจ่าย แต่ละคนกด <b>"ฉันจ่ายแล้ว"</b> เอง</p>}
      {adding && <AddExpense initialScope={scope} onClose={() => setAdding(false)} onSaved={reload} />}
      {editing && <EntityForm title="แก้ไขรายจ่าย" initial={{ ...editing, paid_by: editing.paid_by ?? '' }} onClose={() => setEditing(null)}
        fields={[
          { key: 'title', label: 'ชื่อรายการ', full: true, required: true },
          { key: 'amount', label: editing.kind === 'general' ? 'จำนวนเงิน (บาท)' : 'จำนวนเงินต่อรอบ/งวด (บาท)', type: 'number', required: true },
          { key: 'due_date', label: 'ครบกำหนดวันที่', type: 'date', required: true },
          { key: 'category', label: 'หมวด', type: 'select', options: EXP_CATS.map((c) => ({ value: c, label: c })) },
          { key: 'kind', label: 'แบบการจ่าย', type: 'select', options: KIND_CHOICES.map((k) => ({ value: k.value, label: k.label })) },
          ...(editing.scope === 'house' ? [{ key: 'paid_by', label: 'จ่ายเงินกันแบบไหน', type: 'select' as const, full: true, options: [{ value: '', label: 'ต่างคนต่างจ่ายส่วนของตัวเอง' }, ...active.map((m) => ({ value: m.user_id, label: `${m.display_name} จ่ายไปก่อน แล้วคนอื่นโอนคืน` }))] }] : []),
          ...(editing.kind !== 'general' ? [{ key: 'recur_day', label: 'จ่ายทุกวันที่', type: 'number' as const, hint: 'ตัวเลข 1–31' }] : []),
          ...(editing.kind === 'installment' ? [{ key: 'months', label: 'ผ่อนทั้งหมดกี่งวด', type: 'number' as const }, { key: 'round_no', label: 'รอบนี้คืองวดที่', type: 'number' as const }] : []),
          { key: 'priority', label: 'ความสำคัญ', type: 'priority', more: true },
          { key: 'store', label: 'ร้าน / ช่องทางจ่าย', more: true },
          { key: 'note', label: 'บันทึกเพิ่มเติม', type: 'textarea', more: true },
        ]}
        onSubmit={async (v) => {
          if (editing.scope !== 'house') delete v.paid_by;
          must(await supabase.from('hm_expenses').update(v).eq('id', editing.id));
          if (editing.scope === 'house' && v.paid_by && v.paid_by !== editing.paid_by) must(await supabase.from('hm_expense_shares').update({ status: 'paid' }).eq('expense_id', editing.id).eq('user_id', v.paid_by));
          await reload();
        }}
        onDelete={async () => { must(await supabase.from('hm_expenses').delete().eq('id', editing.id)); await reload(); }} deleteLabel="ลบรายจ่ายนี้" />}
    </Page>
  );
}

/** Step-by-step add: 1) what  2) how much & when  3) who pays. One question per screen. */
export function AddExpense({ onClose, onSaved, initialScope = 'house', initialKind = 'general' }: { onClose: () => void; onSaved: () => Promise<unknown>; initialScope?: Scope; initialKind?: Kind }) {
  const { house, active, userId, toast } = useHouse();
  const [step, setStepRaw] = useState(1);
  const [dir, setDir] = useState<'next' | 'back'>('next');
  const setStep = (n: number) => { setDir(n > step ? 'next' : 'back'); setStepRaw(n); };
  const [scope, setScope] = useState<Scope>(initialScope);
  const [payMode, setPayMode] = useState<'front' | 'split'>(initialKind === 'general' ? 'front' : 'split');
  const [f, setF] = useState({ title: '', amount: '', total: '', months: '10', round_no: '1', store: '', kind: initialKind as Kind, category: '', due_date: todayISO(), recur_day: String(new Date().getDate()), priority: 'P2' as Priority, paid_by: userId, note: '' });
  const [who, setWho] = useState<Record<string, boolean>>(() => Object.fromEntries(active.map((m) => [m.user_id, true])));
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));
  const inst = f.kind === 'installment';
  const amt = inst ? Math.round((Number(f.total || 0) / Math.max(1, Number(f.months || 1))) * 100) / 100 : Number(f.amount || 0);
  const sel = scope === 'personal' ? active.filter((m) => m.user_id === userId) : active.filter((m) => who[m.user_id]);
  const each = sel.length ? Math.round((amt / sel.length) * 100) / 100 : 0;
  const nm = (id: string) => (id === userId ? 'คุณ' : active.find((m) => m.user_id === id)?.display_name ?? 'สมาชิก');

  function next(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (step === 1) { if (!f.category) return setErr('แตะเลือกหมวดก่อน'); if (!f.title.trim()) return setErr('พิมพ์ชื่อรายการ'); return setStep(2); }
    if (step === 2) { if (!(amt > 0)) return setErr('ใส่จำนวนเงิน'); return setStep(3); }
    void save();
  }
  async function save() {
    if (!sel.length) { setErr('เลือกคนรับผิดชอบอย่างน้อย 1 คน'); return; }
    setBusy(true); setErr('');
    try {
      const payer = scope === 'personal' ? userId : payMode === 'split' ? null : f.paid_by;
      const ex = must(await supabase.from('hm_expenses').insert({
        house_id: house.id, scope, title: f.title.trim(), amount: amt, kind: f.kind, category: inst ? 'ผ่อนชำระ' : f.category, due_date: f.due_date,
        recur_day: f.kind === 'general' ? null : Number(f.recur_day), months: inst ? Number(f.months) : null, round_no: inst ? Number(f.round_no) : null,
        store: f.store || null, priority: f.priority, paid_by: payer, note: f.note || null,
      }).select().single()) as Expense;
      if (scope === 'house') must(await supabase.from('hm_expense_shares').insert(sel.map((m) => ({ expense_id: ex.id, house_id: house.id, user_id: m.user_id, amount: each, status: m.user_id === payer ? 'paid' : 'unpaid' }))));
      celebrate(); toast('บันทึกเรียบร้อย'); await onSaved(); onClose();
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  }

  const summary = scope === 'personal' ? `${f.title || 'รายการนี้'} ${money(amt)} · คุณจ่ายเองคนเดียว · เห็นแค่คุณ`
    : sel.length === 0 ? 'ยังไม่ได้เลือกคนรับผิดชอบ'
      : sel.length === 1 ? `${nm(sel[0].user_id)}รับผิดชอบคนเดียว ${money(amt)}`
        : payMode === 'split' ? `ต่างคนต่างจ่าย คนละ ${money(each)} (รวม ${money(amt)}) · ถึงกำหนดแล้วแต่ละคนกด "ฉันจ่ายแล้ว" เอง ไม่ต้องโอนให้กัน`
        : `${nm(f.paid_by)}จ่ายไปก่อน ${money(amt)} แล้วหาร ${sel.length} คน คนละ ${money(each)}${sel.some((m) => m.user_id !== f.paid_by) ? ` · คนอื่นโอนคืนให้${nm(f.paid_by)}` : ''}`;

  return (
    <Modal title="จดรายจ่ายใหม่" onClose={onClose} wide>
      <div className="steps" aria-label={`ขั้นที่ ${step} จาก 3`}>{[1, 2, 3].map((n) => <span key={n} className={n <= step ? 'on' : ''} />)}</div>
      <form onSubmit={next} className="stack" style={{ gap: 18 }}>
        <div key={step} className={dir === 'next' ? 'step-next' : 'step-back'} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {step === 1 && (<>
          <h3 style={{ fontSize: 20 }}>1. จ่ายค่าอะไร?</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))', gap: 8 }} role="radiogroup" aria-label="หมวด">
            {EXP_CATS.map((c) => { const [ic, col] = CAT_ICON[c]; return (
              <button type="button" key={c} role="radio" aria-checked={f.category === c} className="choice" style={{ alignItems: 'center', textAlign: 'center', fontSize: 15, padding: 10 }}
                onClick={() => { const k: Kind = c === 'ผ่อนชำระ' ? 'installment' : f.kind === 'installment' ? 'general' : f.kind; setF((p) => ({ ...p, category: c, kind: k })); setPayMode(k === 'general' ? 'front' : 'split'); setErr(''); }}>
                <IconBox name={ic} color={col} size={40} />{c}
              </button>); })}
          </div>
          <label className="field">ชื่อรายการ
            <input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder={inst ? 'เช่น ทีวี Samsung 65 นิ้ว' : f.category === 'ค่าน้ำ-ไฟ-เน็ต' ? 'เช่น ค่าไฟเดือนธันวา' : 'เช่น ซื้อกับข้าว'} />
            <span className="hint">พิมพ์สั้นๆ ให้คนในบ้านเข้าใจว่าคืออะไร</span>
          </label>
          <div className="stack" style={{ gap: 8 }}>
            <b style={{ fontSize: 15 }}>จ่ายแบบไหน?</b>
            <Choices value={f.kind} onChange={(k) => { set('kind', k); setPayMode(k === 'general' ? 'front' : 'split'); }} options={KIND_CHOICES} label="แบบการจ่าย" />
          </div>
        </>)}

        {step === 2 && (<>
          <h3 style={{ fontSize: 20 }}>2. เท่าไร เมื่อไร?</h3>
          {inst ? (
            <div className="form-grid">
              <label className="field">ราคาเต็มของสินค้า (บาท)<input autoFocus type="number" min="0" step="any" inputMode="decimal" value={f.total} onChange={(e) => set('total', e.target.value)} placeholder="เช่น 24900" style={{ fontSize: 22, fontWeight: 700 }} /></label>
              <label className="field">ผ่อนทั้งหมดกี่เดือน<input type="number" min="1" inputMode="numeric" value={f.months} onChange={(e) => set('months', e.target.value)} style={{ fontSize: 22, fontWeight: 700 }} /></label>
              <label className="field">ตอนนี้จะจ่ายงวดที่<input type="number" min="1" inputMode="numeric" value={f.round_no} onChange={(e) => set('round_no', e.target.value)} /><span className="hint">เพิ่งเริ่มผ่อนให้ใส่ 1</span></label>
              <label className="field">จ่ายทุกวันที่<input type="number" min="1" max="31" inputMode="numeric" value={f.recur_day} onChange={(e) => set('recur_day', e.target.value)} /></label>
            </div>
          ) : (
            <label className="field">จำนวนเงิน (บาท){f.kind === 'recurring' ? ' ต่อเดือน' : ''}
              <input autoFocus type="number" min="0" step="any" inputMode="decimal" value={f.amount} onChange={(e) => set('amount', e.target.value)} placeholder="0" style={{ fontSize: 30, fontWeight: 700, minHeight: 64 }} />
            </label>
          )}
          <div className="form-grid">
            <label className="field">{f.kind === 'general' ? 'วันที่จ่าย / ต้องจ่าย' : 'ครบกำหนดรอบนี้'}<input type="date" value={f.due_date} onChange={(e) => set('due_date', e.target.value)} /></label>
            {f.kind === 'recurring' && <label className="field">จ่ายทุกวันที่<input type="number" min="1" max="31" inputMode="numeric" value={f.recur_day} onChange={(e) => set('recur_day', e.target.value)} /><span className="hint">ไว้เตือนทุกเดือน</span></label>}
          </div>
          {inst && amt > 0 && <div className="help" style={{ background: '#F1ECFB', borderColor: '#D8CCF3' }}><Icon name="card" size={24} color="#5B33A8" /><p>ผ่อน <b>{f.months} งวด</b> งวดละ <b>{money(amt)}</b></p></div>}
        </>)}

        {step === 3 && (<>
          <h3 style={{ fontSize: 20 }}>3. เป็นรายจ่ายของใคร?</h3>
          <Choices value={scope} onChange={setScope} columns={2} label="ของใคร" options={[
            { value: 'house', label: 'ของส่วนรวม', desc: 'คนในบ้านเห็น หารกันได้', icon: 'users', color: '#1E5B4F' },
            { value: 'personal', label: 'ของฉันคนเดียว', desc: 'เห็นแค่คุณ', icon: 'lock', color: '#7A4FD6' },
          ]} />
          {scope === 'house' && (<>
            <div className="stack" style={{ gap: 8 }}>
              <b style={{ fontSize: 15 }}>จ่ายเงินกันแบบไหน?</b>
              <Choices value={payMode} onChange={setPayMode} columns={2} label="จ่ายเงินกันแบบไหน" options={[
                { value: 'split', label: 'ต่างคนต่างจ่าย', desc: 'แต่ละคนจ่ายส่วนของตัวเอง เช่น โอนเข้าบัญชีกลาง', icon: 'users', color: '#1E5B4F' },
                { value: 'front', label: 'มีคนจ่ายไปก่อน', desc: 'แล้วคนอื่นโอนคืนให้คนนั้น', icon: 'send', color: '#D9653B' },
              ]} />
            </div>
            {payMode === 'front' && <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
              <legend style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>ใครเป็นคนจ่ายเงินไปก่อน?</legend>
              <div className="row wrap" style={{ gap: 8 }} role="radiogroup">
                {active.map((m) => <button type="button" key={m.user_id} role="radio" aria-checked={f.paid_by === m.user_id} className="choice" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, padding: '8px 14px' }} onClick={() => set('paid_by', m.user_id)}><Avatar id={m.user_id} name={m.display_name} size={34} />{m.user_id === userId ? `${m.display_name} (คุณ)` : m.display_name}</button>)}
              </div>
            </fieldset>}
            <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
              <legend style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>{payMode === 'split' ? 'ใครต้องจ่ายบ้าง?' : 'หารกับใครบ้าง?'}</legend>
              <p className="sub" style={{ marginBottom: 8 }}>แตะชื่อเพื่อเลือก/ไม่เลือก (มีเครื่องหมายถูก = ร่วมจ่าย)</p>
              <div className="row wrap" style={{ gap: 8 }}>
                {active.map((m) => <button type="button" key={m.user_id} role="checkbox" aria-checked={!!who[m.user_id]} className="choice" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, padding: '8px 14px' }} onClick={() => setWho({ ...who, [m.user_id]: !who[m.user_id] })}>
                  <span style={{ width: 26, height: 26, borderRadius: 8, border: '2px solid', borderColor: who[m.user_id] ? 'var(--primary)' : '#CFC6B6', background: who[m.user_id] ? 'var(--primary)' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{who[m.user_id] && <Icon name="check" size={16} color="#fff" sw={3} />}</span>
                  {m.user_id === userId ? `${m.display_name} (คุณ)` : m.display_name}
                </button>)}
              </div>
            </fieldset>
          </>)}
          <details className="more">
            <summary><Icon name="plus" size={18} />ตัวเลือกเพิ่มเติม: ความสำคัญ ร้านค้า บันทึก (ไม่บังคับ)</summary>
            <div className="stack" style={{ marginTop: 8 }}>
              <div className="stack" style={{ gap: 8 }}><b style={{ fontSize: 15 }}>สำคัญแค่ไหน?</b><Choices value={f.priority} onChange={(p) => set('priority', p)} options={PRIORITY_CHOICES} label="ความสำคัญ" /></div>
              <div className="form-grid">
                <label className="field">ร้าน / ช่องทางจ่าย<input value={f.store} onChange={(e) => set('store', e.target.value)} placeholder={inst ? 'เช่น บัตรเครดิต 0%' : 'เช่น 7-Eleven'} /></label>
                <label className="field">บันทึกเพิ่มเติม<input value={f.note} onChange={(e) => set('note', e.target.value)} /></label>
              </div>
            </div>
          </details>
          <div className="help" style={{ background: 'var(--primary-soft)', borderColor: '#BBD9CF' }}><Icon name="check" size={24} color="#1E5B4F" /><p style={{ fontSize: 16, fontWeight: 600, color: 'var(--primary-dark)' }}>{summary}</p></div>
        </>)}

        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row" style={{ gap: 10 }}>
          {step > 1 ? <button type="button" className="btn lg" onClick={() => { setStep(step - 1); setErr(''); }}><Icon name="left" size={20} />ย้อนกลับ</button> : <button type="button" className="btn lg" onClick={onClose}>ยกเลิก</button>}
          <button className="btn pr lg grow" disabled={busy}>{step < 3 ? <>ถัดไป<Icon name="right" size={20} /></> : busy ? 'กำลังบันทึก…' : <><Icon name="check" size={22} sw={2.6} />บันทึก</>}</button>
        </div>
      </form>
    </Modal>
  );
}
