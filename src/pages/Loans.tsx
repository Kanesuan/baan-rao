import { useMemo, useState } from 'react';
import { CountUp } from '../components/CountUp';
import { celebrate } from '../lib/celebrate';
import { useHouse, useRows } from '../lib/house';
import { supabase, errMsg } from '../lib/supabase';
import { dueLabel, money, thShort, todayISO } from '../lib/format';
import type { Loan, LoanPayment } from '../lib/types';
import { Avatar, Choices, Empty, Icon, IconBox, Modal, Page, must } from '../components/ui';
import { useDialog } from '../components/dialog';

type Who = { id: string | null; name: string | null };
const keyOf = (w: Who) => (w.id ? w.id : `name:${(w.name ?? '').trim().toLowerCase()}`);
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Shared helpers: names, balances, and who still owes what. */
export function useLoans() {
  const { userId, nameOf } = useHouse();
  const [loans, reloadL] = useRows<Loan>('hm_loans', { order: 'lent_on', asc: false });
  const [pays, reloadP] = useRows<LoanPayment>('hm_loan_payments', { order: 'paid_on', asc: false });
  const reload = () => Promise.all([reloadL(), reloadP()]);
  const paysOf = useMemo(() => { const m: Record<string, LoanPayment[]> = {}; pays.forEach((p) => (m[p.loan_id] ||= []).push(p)); return m; }, [pays]);
  const paid = (l: Loan) => (paysOf[l.id] ?? []).filter((p) => p.status === 'confirmed').reduce((t, p) => t + Number(p.amount), 0);
  const left = (l: Loan) => (l.closed ? 0 : Math.max(0, r2(Number(l.amount) - paid(l))));
  const label = (id: string | null, name: string | null) => (id ? (id === userId ? 'คุณ' : nameOf(id)) : `${name} (นอกบ้าน)`);
  const lenderOf = (l: Loan) => label(l.lender_id, l.lender_name);
  const borrowerOf = (l: Loan) => label(l.borrower_id, l.borrower_name);
  return { loans, pays, paysOf, reload, paid, left, lenderOf, borrowerOf, label };
}

/** Money to-dos from loans, for the home page and the top of the loans page. */
export function LoanCards({ limit }: { limit?: number }) {
  const { userId, toast } = useHouse();
  const dialog = useDialog();
  const { loans, pays, reload, left, lenderOf, borrowerOf } = useLoans();
  const byId = Object.fromEntries(loans.map((l) => [l.id, l]));
  const toConfirm = pays.filter((p) => p.status === 'waiting' && byId[p.loan_id]?.lender_id === userId);
  const iOwe = loans.filter((l) => l.borrower_id === userId && left(l) > 0 && !pays.some((p) => p.loan_id === l.id && p.status === 'waiting'));
  async function confirm(p: LoanPayment, ok: boolean) {
    if (!ok && !(await dialog.confirm({ title: 'ยังไม่ได้รับเงินใช่ไหม?', message: 'รายการคืนเงินนี้จะถูกลบ ยอดค้างกลับเป็นเหมือนเดิม', ok: 'ใช่ ยังไม่ได้รับ' }))) return;
    const { error } = await supabase.rpc('hm_confirm_loan_payment', { p_payment: p.id, p_accept: ok });
    if (error) toast(errMsg(error)); else { if (ok) celebrate(); toast(ok ? 'บันทึกว่าได้รับเงินคืนแล้ว' : 'ยกเลิกรายการคืนเงินแล้ว'); await reload(); }
  }
  const cards = [
    ...toConfirm.map((p) => { const l = byId[p.loan_id]; return (
      <div key={p.id} className="task" style={{ background: '#FFF8EC', borderColor: '#F2D9A0', flexWrap: 'wrap' }}>
        <Avatar id={l.borrower_id ?? l.id} name={borrowerOf(l)} size={52} />
        <div style={{ flex: '1 1 220px' }}><b style={{ fontSize: 17 }}>{borrowerOf(l)} บอกว่าคืนเงินคุณแล้ว {money(p.amount)}</b><div className="sub" style={{ fontSize: 14 }}>{l.title}{p.note ? ` · "${p.note}"` : ' · เช็กในบัญชีก่อน แล้วกดปุ่ม'}</div></div>
        <div className="row" style={{ gap: 8, flex: '1 1 260px', justifyContent: 'flex-end' }}>
          <button className="btn" onClick={() => confirm(p, false)}>ยังไม่ได้รับ</button>
          <button className="btn pr" onClick={() => confirm(p, true)}><Icon name="check" size={20} sw={2.6} />ได้รับเงินแล้ว</button>
        </div>
      </div>); }),
    ...iOwe.map((l) => { const d = l.due_on ? dueLabel(l.due_on) : null; return (
      <div key={l.id} className="task" style={{ flexWrap: 'wrap' }}>
        <Avatar id={l.lender_id ?? l.id} name={lenderOf(l)} size={52} />
        <div style={{ flex: '1 1 220px' }}><b style={{ fontSize: 17 }}>คุณติดเงิน{lenderOf(l)} {money(left(l))}</b><div className="sub" style={{ fontSize: 14 }}>{l.title}{d ? <> · <span style={{ color: d.color, fontWeight: 600 }}>คืนภายใน {thShort(l.due_on!)} ({d.text})</span></> : ''}</div></div>
        <RepayButton loan={l} remaining={left(l)} onDone={reload} />
      </div>); }),
  ];
  if (!cards.length) return null;
  return <div className="stack" style={{ gap: 10 }}>{limit ? cards.slice(0, limit) : cards}</div>;
}

/** Record a repayment. Borrower → waits for the lender to confirm; lender/outsider side → counts straight away. */
function RepayButton({ loan, remaining, onDone, asLender }: { loan: Loan; remaining: number; onDone: () => unknown; asLender?: boolean }) {
  const { userId, toast, nameOf } = useHouse();
  const dialog = useDialog();
  const needsConfirm = !asLender && !!loan.lender_id && loan.lender_id !== userId;
  async function go() {
    const v = await dialog.prompt({
      title: asLender ? 'ได้รับเงินคืนเท่าไร?' : `คืนเงิน${loan.lender_id ? nameOf(loan.lender_id) : loan.lender_name}เท่าไร?`,
      message: `ยอดค้าง ${money(remaining)} · คืนบางส่วนก็ได้`, ok: 'บันทึก', mood: 'happy',
      input: { label: 'จำนวนเงิน (บาท)', value: String(remaining), type: 'number', inputMode: 'decimal' },
    });
    if (v == null) return; const amt = r2(Number(v));
    if (!(amt > 0)) return toast('ใส่จำนวนเงินให้ถูกต้อง');
    try {
      must(await supabase.from('hm_loan_payments').insert({ loan_id: loan.id, house_id: loan.house_id, amount: amt, status: needsConfirm ? 'waiting' : 'confirmed' }));
      if (!needsConfirm && amt >= remaining) must(await supabase.from('hm_loans').update({ closed: true }).eq('id', loan.id));
      celebrate();
      toast(needsConfirm ? `แจ้ง${nameOf(loan.lender_id)}แล้ว รอยืนยันว่าได้รับเงิน` : amt >= remaining ? 'ครบแล้ว! ปิดยอดเรียบร้อย' : 'บันทึกแล้ว');
      await onDone();
    } catch (x) { toast(errMsg(x)); }
  }
  return <button className="btn pr" style={{ marginLeft: 'auto' }} onClick={go}><Icon name={asLender ? 'check' : 'send'} size={20} />{asLender ? 'ได้รับเงินคืน' : 'คืนเงิน'}</button>;
}

export function LoansPage() {
  const { userId, active, toast } = useHouse();
  const dialog = useDialog();
  const { loans, paysOf, reload, paid, left, lenderOf, borrowerOf, label } = useLoans();
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const [form, setForm] = useState<null | 'loan' | 'split'>(null);
  const [editing, setEditing] = useState<Loan | null>(null);

  // per-person balance from my point of view (+ they owe me, − I owe them)
  const people = useMemo(() => {
    const m = new Map<string, { who: Who; net: number }>();
    for (const l of loans) {
      const rem = left(l); if (!rem) continue;
      let other: Who | null = null; let sign = 0;
      if (l.lender_id === userId) { other = { id: l.borrower_id, name: l.borrower_name }; sign = 1; }
      else if (l.borrower_id === userId) { other = { id: l.lender_id, name: l.lender_name }; sign = -1; }
      if (!other) continue;
      const k = keyOf(other); const cur = m.get(k) ?? { who: other, net: 0 }; cur.net = r2(cur.net + sign * rem); m.set(k, cur);
    }
    return [...m.values()].filter((p) => Math.abs(p.net) >= 0.01).sort((a, b) => b.net - a.net);
  }, [loans, left, userId]);
  const owedToMe = people.filter((p) => p.net > 0).reduce((t, p) => t + p.net, 0);
  const iOwe = people.filter((p) => p.net < 0).reduce((t, p) => t - p.net, 0);
  const list = loans.filter((l) => (tab === 'open' ? left(l) > 0 : left(l) === 0));

  async function closeLoan(l: Loan) {
    if (!(await dialog.confirm({ title: 'ปิดยอดรายการนี้?', message: `ยอดที่เหลือ ${money(left(l))} จะถือว่าจบแล้ว (เช่น ยกหนี้ให้ หรือคืนกันนอกระบบ)`, ok: 'ปิดยอด' }))) return;
    const { error } = await supabase.from('hm_loans').update({ closed: true }).eq('id', l.id);
    if (error) toast(errMsg(error)); else { toast('ปิดยอดแล้ว'); await reload(); }
  }

  return (
    <Page title="ยืม-คืน & หารกัน" sub="ใครยืมเงินใคร ซื้อของแล้วใครต้องคืนเท่าไร จดไว้ไม่ลืม"
      help={<>กด <b>"ยืมเงิน / ให้ยืม"</b> เมื่อมีการยืมเงินกัน หรือ <b>"ซื้อของแล้วหารกัน"</b> เช่น ไปกินข้าวแล้วคุณจ่ายก่อน<br />ใส่ได้ทั้งคนในบ้านและ <b>คนนอกบ้าน</b> (เพื่อน ญาติ) · เห็นเฉพาะคนที่เกี่ยวข้อง คนอื่นในบ้านไม่เห็น<br />ค่าใช้จ่ายของบ้าน เช่น ค่าไฟ ค่าผ่อนบ้าน ให้จดที่หน้า "ค่าใช้จ่าย" เหมือนเดิม</>}>
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
        <button className="tile" onClick={() => setForm('loan')} style={{ minHeight: 120 }}><IconBox name="swap" color="#2F6FDE" size={56} />ยืมเงิน / ให้ยืม</button>
        <button className="tile" onClick={() => setForm('split')} style={{ minHeight: 120 }}><IconBox name="cart" color="#D9653B" size={56} />ซื้อของแล้วหารกัน</button>
      </section>

      <LoanCards />

      <section className="grid-auto">
        <div className="card"><p className="m">คนอื่นติดเงินคุณ</p><b style={{ fontSize: 28, color: owedToMe ? 'var(--ok)' : undefined }}>{owedToMe ? <CountUp value={owedToMe} format={money} /> : 'ไม่มี'}</b></div>
        <div className="card"><p className="m">คุณติดเงินคนอื่น</p><b style={{ fontSize: 28, color: iOwe ? 'var(--danger)' : undefined }}>{iOwe ? <CountUp value={iOwe} format={money} /> : 'ไม่มี'}</b></div>
      </section>

      {people.length > 0 && (
        <section className="card stack" style={{ gap: 8 }}>
          <h2 className="ttl">สรุปรายคน (หักลบกันแล้ว)</h2>
          {people.map(({ who, net }) => (
            <div key={keyOf(who)} className="row" style={{ padding: '10px 12px', borderRadius: 12, background: 'var(--bg)', gap: 12 }}>
              <Avatar id={who.id ?? keyOf(who)} name={label(who.id, who.name)} size={40} />
              <b className="grow" style={{ fontSize: 17 }}>{net > 0 ? `${label(who.id, who.name)} ติดเงินคุณ` : `คุณติดเงิน ${label(who.id, who.name)}`}</b>
              <b style={{ fontSize: 19, color: net > 0 ? 'var(--ok)' : 'var(--danger)' }}>{money(Math.abs(net))}</b>
            </div>))}
        </section>
      )}

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'open'} onClick={() => setTab('open')}>ยังค้างอยู่ ({loans.filter((l) => left(l) > 0).length})</button>
        <button role="tab" aria-selected={tab === 'done'} onClick={() => setTab('done')}>จบแล้ว ({loans.filter((l) => left(l) === 0).length})</button>
      </div>
      {list.length === 0 ? <Empty mood={tab === 'open' ? 'cheer' : 'think'}>{tab === 'open' ? 'ไม่มีใครติดเงินใคร เยี่ยมมาก!' : 'ยังไม่มีรายการที่จบแล้ว'}</Empty> : (
        <section className="stack" style={{ gap: 12 }}>
          {list.map((l) => {
            const rem = left(l); const p = paid(l); const iLend = l.lender_id === userId || (!l.lender_id && l.created_by === userId && l.borrower_id !== userId);
            const iBorrow = l.borrower_id === userId; const canEdit = l.created_by === userId || l.lender_id === userId;
            const d = l.due_on && rem ? dueLabel(l.due_on) : null; const ps = paysOf[l.id] ?? [];
            return (
              <article key={l.id} className="card" style={{ padding: 16, opacity: rem ? 1 : 0.7 }}>
                <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
                  <IconBox name={l.kind === 'split' ? 'cart' : 'swap'} color={l.kind === 'split' ? '#D9653B' : '#2F6FDE'} size={48} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <b style={{ fontSize: 18 }}>{borrowerOf(l)} {l.kind === 'split' ? 'ติดเงิน' : 'ยืมเงิน'}{lenderOf(l)} {money(l.amount)}</b>
                    <p className="m" style={{ fontSize: 15 }}>{l.title} · {thShort(l.lent_on)}{l.note ? ` · ${l.note}` : ''}</p>
                    {d && <p style={{ fontSize: 15, fontWeight: 600, color: d.color }}>คืนภายใน {thShort(l.due_on!)} ({d.text})</p>}
                    <div className="row" style={{ gap: 10, marginTop: 8, maxWidth: 460 }}>
                      <div className="bar grow"><span style={{ width: `${Math.min(100, (p / Number(l.amount)) * 100)}%`, background: 'var(--ok)' }} /></div>
                      <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', color: rem ? 'var(--danger)' : 'var(--ok)' }}>{rem ? `เหลือ ${money(rem)}` : l.closed && p < Number(l.amount) ? 'ปิดยอดแล้ว' : 'คืนครบแล้ว'}</span>
                    </div>
                    {ps.length > 0 && <div className="stack" style={{ gap: 4, marginTop: 8 }}>{ps.map((x) => <span key={x.id} className="sub" style={{ fontSize: 14 }}>• คืน {money(x.amount)} เมื่อ {thShort(x.paid_on)}{x.status === 'waiting' ? ' (รอยืนยัน)' : ''}</span>)}</div>}
                  </div>
                </div>
                {rem > 0 && (
                  <div className="row wrap" style={{ gap: 8, marginTop: 12, justifyContent: 'flex-end' }}>
                    {canEdit && <button className="btn sm ghost" onClick={() => setEditing(l)}><Icon name="edit" size={18} />แก้ไข</button>}
                    {(l.lender_id === userId || (!l.lender_id && l.created_by === userId)) && <button className="btn sm" onClick={() => closeLoan(l)}>ปิดยอด / ยกหนี้</button>}
                    {iLend && <RepayButton loan={l} remaining={rem} onDone={reload} asLender />}
                    {iBorrow && !iLend && <RepayButton loan={l} remaining={rem} onDone={reload} />}
                  </div>
                )}
                {rem === 0 && canEdit && <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}><button className="btn sm ghost" onClick={() => setEditing(l)}><Icon name="edit" size={18} />แก้ไข / ลบ</button></div>}
              </article>);
          })}
        </section>
      )}
      {form === 'loan' && <LoanForm onClose={() => setForm(null)} onSaved={reload} />}
      {form === 'split' && <SplitForm onClose={() => setForm(null)} onSaved={reload} />}
      {editing && <LoanForm loan={editing} onClose={() => setEditing(null)} onSaved={reload} />}
      {active.length === 1 && <p className="sub" style={{ fontSize: 14 }}>ตอนนี้มีคุณคนเดียวในบ้าน ใส่ชื่อคนนอกบ้านได้ หรือชวนคนในบ้านเข้ามาที่หน้า "คนในบ้าน & ตั้งค่า"</p>}
    </Page>
  );
}

/** Pick a house member or type the name of someone outside the house. */
function PersonPicker({ value, onChange, exclude, label }: { value: Who; onChange: (w: Who) => void; exclude?: string; label: string }) {
  const { active, userId } = useHouse();
  const [outside, setOutside] = useState(!value.id && !!value.name);
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
      <legend style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>{label}</legend>
      <div className="row wrap" style={{ gap: 8 }} role="radiogroup">
        {active.filter((m) => m.user_id !== exclude).map((m) => (
          <button type="button" key={m.user_id} role="radio" aria-checked={!outside && value.id === m.user_id} className="choice" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, padding: '8px 14px' }}
            onClick={() => { setOutside(false); onChange({ id: m.user_id, name: null }); }}><Avatar id={m.user_id} name={m.display_name} size={32} />{m.user_id === userId ? `${m.display_name} (คุณ)` : m.display_name}</button>))}
        <button type="button" role="radio" aria-checked={outside} className="choice" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, padding: '8px 14px' }}
          onClick={() => { setOutside(true); onChange({ id: null, name: value.id ? '' : value.name }); }}><Icon name="users" size={22} />คนนอกบ้าน</button>
      </div>
      {outside && <label className="field" style={{ marginTop: 8 }}>ชื่อ<input autoFocus value={value.name ?? ''} onChange={(e) => onChange({ id: null, name: e.target.value })} placeholder="เช่น พี่ต้อม, ป้าแดง" /></label>}
    </fieldset>
  );
}

function LoanForm({ loan, onClose, onSaved }: { loan?: Loan; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const { house, userId, toast } = useHouse();
  const dialog = useDialog();
  const startDir: 'lend' | 'borrow' = loan ? (loan.borrower_id === userId ? 'borrow' : 'lend') : 'lend';
  const [dir, setDir] = useState<'lend' | 'borrow'>(startDir);
  const [other, setOther] = useState<Who>(() => loan ? (startDir === 'lend' ? { id: loan.borrower_id, name: loan.borrower_name } : { id: loan.lender_id, name: loan.lender_name }) : { id: null, name: null });
  const [amount, setAmount] = useState(loan ? String(loan.amount) : '');
  const [title, setTitle] = useState(loan?.title ?? '');
  const [lentOn, setLentOn] = useState(loan?.lent_on ?? todayISO());
  const [dueOn, setDueOn] = useState(loan?.due_on ?? '');
  const [note, setNote] = useState(loan?.note ?? '');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const { nameOf } = useHouse();
  const otherName = other.id ? nameOf(other.id) : other.name?.trim() || '…';
  async function save(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (!other.id && !other.name?.trim()) return setErr('เลือกคน หรือพิมพ์ชื่อคนนอกบ้าน');
    if (!(Number(amount) > 0)) return setErr('ใส่จำนวนเงิน');
    const me: Who = { id: userId, name: null }; const them: Who = { id: other.id, name: other.id ? null : other.name!.trim() };
    const [L, B] = dir === 'lend' ? [me, them] : [them, me];
    const row = { title: title.trim() || (dir === 'lend' ? 'ให้ยืมเงิน' : 'ยืมเงิน'), amount: r2(Number(amount)), lent_on: lentOn, due_on: dueOn || null, note: note.trim() || null,
      lender_id: L.id, lender_name: L.name, borrower_id: B.id, borrower_name: B.name };
    setBusy(true);
    try {
      if (loan) must(await supabase.from('hm_loans').update({ ...row, closed: false }).eq('id', loan.id));
      else must(await supabase.from('hm_loans').insert({ ...row, house_id: house.id, kind: 'loan' }));
      toast('บันทึกแล้ว'); await onSaved(); onClose();
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  async function del() {
    if (!loan || !(await dialog.confirm({ title: 'ลบรายการนี้?', message: 'ลบแล้วกู้คืนไม่ได้ รวมประวัติการคืนเงินด้วย', ok: 'ลบเลย', danger: true }))) return;
    try { must(await supabase.from('hm_loans').delete().eq('id', loan.id)); await onSaved(); onClose(); } catch (x) { setErr(errMsg(x)); }
  }
  return (
    <Modal title={loan ? 'แก้ไขรายการยืมเงิน' : 'จดการยืมเงิน'} onClose={onClose}>
      <form onSubmit={save} className="stack" style={{ gap: 16 }}>
        {(!loan || loan.kind === 'loan') && <Choices value={dir} onChange={setDir} columns={2} label="ใครยืมใคร" options={[
          { value: 'lend', label: 'ฉันให้คนอื่นยืม', desc: 'เขาต้องคืนเงินฉัน', icon: 'send', color: '#237A47' },
          { value: 'borrow', label: 'ฉันยืมคนอื่น', desc: 'ฉันต้องคืนเงินเขา', icon: 'wallet', color: '#C2392F' },
        ]} />}
        <PersonPicker value={other} onChange={setOther} exclude={userId} label={dir === 'lend' ? 'ให้ใครยืม?' : 'ยืมใคร?'} />
        <div className="form-grid">
          <label className="field">จำนวนเงิน (บาท)<input type="number" min="0" step="any" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" style={{ fontSize: 24, fontWeight: 700 }} /></label>
          <label className="field">ยืมเรื่องอะไร<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="เช่น ค่าเทอม, ซ่อมรถ" /></label>
          <label className="field">วันที่ยืม<input type="date" value={lentOn} onChange={(e) => setLentOn(e.target.value)} /></label>
          <label className="field">ต้องคืนภายใน (ไม่บังคับ)<input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} /><span className="hint">ใส่แล้วจะขึ้นในปฏิทินและเตือน</span></label>
          <label className="field full">บันทึกเพิ่มเติม<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น ผ่อนคืนเดือนละ 1,000" /></label>
        </div>
        {Number(amount) > 0 && <div className="help" style={{ background: 'var(--primary-soft)', borderColor: '#BBD9CF' }}><Icon name="check" size={24} color="#1E5B4F" /><p style={{ fontSize: 16, fontWeight: 600, color: 'var(--primary-dark)' }}>{dir === 'lend' ? `${otherName} ยืมเงินคุณ ${money(Number(amount))} · ${otherName}ต้องคืนคุณ` : `คุณยืมเงิน${otherName} ${money(Number(amount))} · คุณต้องคืน${otherName}`}</p></div>}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row wrap" style={{ gap: 10 }}>
          {loan && <button type="button" className="btn danger" onClick={del}><Icon name="trash" size={18} />ลบ</button>}
          <button type="button" className="btn lg" onClick={onClose}>ยกเลิก</button>
          <button className="btn pr lg grow" disabled={busy}><Icon name="check" size={22} sw={2.6} />{busy ? 'กำลังบันทึก…' : 'บันทึก'}</button>
        </div>
      </form>
    </Modal>
  );
}

/** One person paid; everyone else (members or outsiders) owes their share to that person. */
function SplitForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => Promise<unknown> }) {
  const { house, userId, active, nameOf, toast } = useHouse();
  const [title, setTitle] = useState(''); const [total, setTotal] = useState('');
  const [payer, setPayer] = useState(userId);
  const [members, setMembers] = useState<Record<string, boolean>>(() => Object.fromEntries(active.map((m) => [m.user_id, true])));
  const [outsiders, setOutsiders] = useState<string[]>([]); const [newName, setNewName] = useState('');
  const [custom, setCustom] = useState(false); const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [date, setDate] = useState(todayISO());
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const parts: Who[] = [...active.filter((m) => members[m.user_id]).map((m) => ({ id: m.user_id, name: null })), ...outsiders.map((n) => ({ id: null, name: n }))];
  const tot = Number(total || 0);
  const each = parts.length ? r2(tot / parts.length) : 0;
  const share = (w: Who) => (custom ? Number(amounts[keyOf(w)] || 0) : each);
  const nm = (w: Who) => (w.id ? (w.id === userId ? 'คุณ' : nameOf(w.id)) : w.name!);
  const debtors = parts.filter((w) => w.id !== payer);
  const customSum = r2(parts.reduce((t, w) => t + share(w), 0));
  function addOutsider() { const n = newName.trim(); if (n && !outsiders.includes(n)) setOutsiders([...outsiders, n]); setNewName(''); }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (!title.trim()) return setErr('พิมพ์ว่าซื้ออะไร / กินอะไร');
    if (!(tot > 0)) return setErr('ใส่ยอดรวม');
    if (!debtors.length) return setErr('เลือกคนที่ร่วมหารอย่างน้อย 1 คน (นอกจากคนจ่าย)');
    if (custom && Math.abs(customSum - tot) > 0.5) return setErr(`ยอดรายคนรวมกันได้ ${money(customSum)} ไม่เท่ากับยอดรวม ${money(tot)}`);
    setBusy(true);
    try {
      const group = crypto.randomUUID();
      must(await supabase.from('hm_loans').insert(debtors.filter((w) => share(w) > 0).map((w) => ({
        house_id: house.id, kind: 'split', group_id: group, title: title.trim(), lender_id: payer, borrower_id: w.id, borrower_name: w.id ? null : w.name,
        amount: r2(share(w)), lent_on: date, note: `หาร ${parts.length} คน · ยอดรวม ${money(tot)}`,
      }))));
      toast('บันทึกแล้ว'); await onSaved(); onClose();
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  const chip = (on: boolean, label: React.ReactNode, onClick: () => void, key: string) => (
    <button type="button" key={key} role="checkbox" aria-checked={on} className="choice" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, padding: '8px 14px' }} onClick={onClick}>
      <span style={{ width: 26, height: 26, borderRadius: 8, border: '2px solid', borderColor: on ? 'var(--primary)' : '#CFC6B6', background: on ? 'var(--primary)' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{on && <Icon name="check" size={16} color="#fff" sw={3} />}</span>{label}
    </button>);
  return (
    <Modal title="ซื้อของแล้วหารกัน" onClose={onClose} wide>
      <form onSubmit={save} className="stack" style={{ gap: 16 }}>
        <div className="form-grid">
          <label className="field">ซื้ออะไร / กินอะไร<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="เช่น หมูกระทะ, ของขวัญวันเกิดแม่" /></label>
          <label className="field">ยอดรวม (บาท)<input type="number" min="0" step="any" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="0" style={{ fontSize: 24, fontWeight: 700 }} /></label>
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
          <legend style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>ใครจ่ายเงินไป?</legend>
          <div className="row wrap" style={{ gap: 8 }} role="radiogroup">
            {active.map((m) => <button type="button" key={m.user_id} role="radio" aria-checked={payer === m.user_id} className="choice" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, padding: '8px 14px' }} onClick={() => setPayer(m.user_id)}><Avatar id={m.user_id} name={m.display_name} size={32} />{m.user_id === userId ? `${m.display_name} (คุณ)` : m.display_name}</button>)}
          </div>
        </fieldset>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
          <legend style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>หารกับใครบ้าง? (รวมคนจ่ายด้วย ถ้าเขามีส่วน)</legend>
          <div className="row wrap" style={{ gap: 8 }}>
            {active.map((m) => chip(!!members[m.user_id], m.user_id === userId ? `${m.display_name} (คุณ)` : m.display_name, () => setMembers({ ...members, [m.user_id]: !members[m.user_id] }), m.user_id))}
            {outsiders.map((n) => chip(true, <>{n} <small style={{ fontWeight: 400 }}>(นอกบ้าน)</small></>, () => setOutsiders(outsiders.filter((x) => x !== n)), 'o' + n))}
          </div>
          <div className="row" style={{ gap: 8, marginTop: 8 }}>
            <input aria-label="เพิ่มชื่อคนนอกบ้าน" placeholder="เพิ่มคนนอกบ้าน เช่น พี่ต้อม" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOutsider(); } }} style={{ flex: 1, width: 'auto' }} />
            <button type="button" className="btn" onClick={addOutsider}><Icon name="plus" size={20} />เพิ่ม</button>
          </div>
        </fieldset>
        <label className="row" style={{ gap: 10, cursor: 'pointer', fontSize: 16 }}><input type="checkbox" checked={custom} onChange={(e) => setCustom(e.target.checked)} style={{ width: 24, height: 24, minHeight: 24, accentColor: '#1E5B4F' }} />แต่ละคนจ่ายไม่เท่ากัน (ใส่จำนวนเอง)</label>
        {custom && <div className="stack" style={{ gap: 8 }}>{parts.map((w) => (
          <label key={keyOf(w)} className="row" style={{ gap: 10 }}><span className="grow" style={{ fontSize: 16 }}>{nm(w)}</span>
            <input type="number" min="0" step="any" inputMode="decimal" value={amounts[keyOf(w)] ?? ''} onChange={(e) => setAmounts({ ...amounts, [keyOf(w)]: e.target.value })} placeholder={String(each)} style={{ width: 140 }} /></label>))}
          <p className="sub" style={{ color: Math.abs(customSum - tot) > 0.5 ? 'var(--danger)' : undefined }}>รวม {money(customSum)} จาก {money(tot)}</p></div>}
        <details className="more"><summary><Icon name="plus" size={18} />วันที่ (ไม่บังคับ)</summary><label className="field" style={{ marginTop: 8 }}>วันที่ซื้อ<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label></details>
        {tot > 0 && parts.length > 0 && (
          <div className="help" style={{ background: 'var(--primary-soft)', borderColor: '#BBD9CF', alignItems: 'flex-start' }}><Icon name="check" size={24} color="#1E5B4F" />
            <div style={{ fontSize: 16, color: 'var(--primary-dark)' }}><b>{nm({ id: payer, name: null })}จ่ายไป {money(tot)}</b>{!custom && ` · หาร ${parts.length} คน คนละ ${money(each)}`}
              {debtors.map((w) => <div key={keyOf(w)}>• {nm(w)} ต้องคืน{nm({ id: payer, name: null })} {money(share(w))}</div>)}</div></div>)}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row" style={{ gap: 10 }}>
          <button type="button" className="btn lg" onClick={onClose}>ยกเลิก</button>
          <button className="btn pr lg grow" disabled={busy}><Icon name="check" size={22} sw={2.6} />{busy ? 'กำลังบันทึก…' : 'บันทึก'}</button>
        </div>
      </form>
    </Modal>
  );
}
