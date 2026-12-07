import { useHouse } from '../lib/house';
import { celebrate } from '../lib/celebrate';
import { supabase, errMsg } from '../lib/supabase';
import { money, thShort } from '../lib/format';
import type { Expense, Share } from '../lib/types';
import { Avatar, Icon } from './ui';
import { useDialog } from './dialog';

/** Money to-dos written as plain sentences, each with one obvious button.
 *  - I owe someone → "ฉันโอนแล้ว"
 *  - someone says they paid me → "ได้รับแล้ว" / "ยังไม่ได้รับ" */
export function usePayLists(expenses: Expense[], shares: Share[]) {
  const { userId } = useHouse();
  const exMap: Record<string, Expense> = Object.fromEntries(expenses.map((e) => [e.id, e]));
  const fronted = (s: Share) => !!exMap[s.expense_id]?.paid_by;
  const iOwe = shares.filter((s) => s.user_id === userId && s.status === 'unpaid' && fronted(s) && exMap[s.expense_id].paid_by !== userId);
  const iWait = shares.filter((s) => s.user_id === userId && s.status === 'waiting' && fronted(s) && exMap[s.expense_id].paid_by !== userId);
  // "ต่างคนต่างจ่าย": nobody fronted it, each person pays their own share directly
  const myDue = shares.filter((s) => s.user_id === userId && s.status !== 'paid' && exMap[s.expense_id] && !exMap[s.expense_id].paid_by);
  const toConfirm = shares.filter((s) => s.status === 'waiting' && s.user_id !== userId && exMap[s.expense_id]?.paid_by === userId);
  const owedToMe = shares.filter((s) => s.status !== 'paid' && s.user_id !== userId && exMap[s.expense_id]?.paid_by === userId);
  return { exMap, iOwe, iWait, toConfirm, owedToMe, myDue };
}

export function PayCards({ expenses, shares, onDone, limit }: { expenses: Expense[]; shares: Share[]; onDone: () => unknown; limit?: number }) {
  const { nameOf, toast } = useHouse();
  const dialog = useDialog();
  const { exMap, iOwe, iWait, toConfirm, myDue } = usePayLists(expenses, shares);
  async function rpc(fn: string, args: Record<string, unknown>, ok: string) {
    const { error } = await supabase.rpc(fn, args);
    if (error) toast(errMsg(error)); else { celebrate(); toast(ok); await onDone(); }
  }
  async function paid(s: Share) {
    const e = exMap[s.expense_id];
    const note = await dialog.prompt({ title: `โอน ${money(s.amount)} ให้${nameOf(e.paid_by)}แล้วใช่ไหม?`, message: `ระบบจะแจ้ง${nameOf(e.paid_by)}ให้กดยืนยันว่าได้รับเงิน`, mood: 'happy', ok: 'ใช่ ฉันโอนแล้ว', cancel: 'ยังไม่ได้โอน', input: { label: 'บันทึกเพิ่มเติม (ไม่ต้องกรอกก็ได้)', placeholder: 'เช่น โอนผ่านพร้อมเพย์ 14:30' } });
    if (note === null) return;
    await rpc('hm_mark_share_paid', { p_share: s.id, p_note: note.trim() || null }, `แจ้ง${nameOf(e.paid_by)}แล้ว รอยืนยัน`);
  }
  async function reject(s: Share) {
    if (await dialog.confirm({ title: 'ยังไม่ได้รับเงินใช่ไหม?', message: `รายการจะกลับไปเป็น "ยังไม่จ่าย" ให้${nameOf(s.user_id)}โอนใหม่`, ok: 'ใช่ ยังไม่ได้รับ', cancel: 'กลับ' }))
      await rpc('hm_confirm_share', { p_share: s.id, p_accept: false }, 'ส่งกลับเป็น "ยังไม่จ่าย" แล้ว');
  }
  const cards = [
    ...toConfirm.map((s) => { const e = exMap[s.expense_id]; return (
      <div key={s.id} className="task" style={{ background: '#FFF8EC', borderColor: '#F2D9A0', flexWrap: 'wrap' }}>
        <Avatar id={s.user_id} name={nameOf(s.user_id)} size={52} />
        <div style={{ flex: '1 1 220px' }}>
          <b style={{ fontSize: 17 }}>{nameOf(s.user_id)} บอกว่าโอนให้คุณแล้ว {money(s.amount)}</b>
          <div className="sub" style={{ fontSize: 14 }}>{e.title} · {s.slip_note ? `"${s.slip_note}"` : 'เช็กในบัญชีก่อน แล้วกดปุ่ม'}</div>
        </div>
        <div className="row" style={{ gap: 8, flex: '1 1 260px', justifyContent: 'flex-end' }}>
          <button className="btn" onClick={() => reject(s)}>ยังไม่ได้รับ</button>
          <button className="btn pr" onClick={() => rpc('hm_confirm_share', { p_share: s.id, p_accept: true }, 'เรียบร้อย! ปิดยอดแล้ว')}><Icon name="check" size={20} sw={2.6} />ได้รับเงินแล้ว</button>
        </div>
      </div>); }),
    ...iOwe.map((s) => { const e = exMap[s.expense_id]; return (
      <div key={s.id} className="task" style={{ flexWrap: 'wrap' }}>
        <Avatar id={e.paid_by!} name={nameOf(e.paid_by)} size={52} />
        <div style={{ flex: '1 1 220px' }}>
          <b style={{ fontSize: 17 }}>คุณต้องโอนให้{nameOf(e.paid_by)} {money(s.amount)}</b>
          <div className="sub" style={{ fontSize: 14 }}>{e.title} · {nameOf(e.paid_by)}จ่ายไปก่อนเมื่อ {thShort(e.due_date)}</div>
        </div>
        <button className="btn pr" style={{ flex: '0 0 auto', marginLeft: 'auto' }} onClick={() => paid(s)}><Icon name="send" size={20} />ฉันโอนแล้ว</button>
      </div>); }),
    ...myDue.map((s) => { const e = exMap[s.expense_id]; return (
      <div key={s.id} className="task" style={{ flexWrap: 'wrap' }}>
        <span className="ic" style={{ width: 52, height: 52, background: 'var(--primary-soft)', color: 'var(--primary)' }}><Icon name="wallet" size={26} /></span>
        <div style={{ flex: '1 1 220px' }}>
          <b style={{ fontSize: 17 }}>ส่วนของคุณ {money(s.amount)} · {e.title}{e.kind === 'installment' && e.round_no ? ` งวด ${e.round_no}` : ''}</b>
          <div className="sub" style={{ fontSize: 14 }}>ครบกำหนด {thShort(e.due_date)} · ต่างคนต่างจ่ายส่วนของตัวเอง</div>
        </div>
        <button className="btn pr" style={{ flex: '0 0 auto', marginLeft: 'auto' }} onClick={async () => {
          if (await dialog.confirm({ title: `จ่ายส่วนของคุณ ${money(s.amount)} แล้วใช่ไหม?`, message: e.title, ok: 'ใช่ จ่ายแล้ว', cancel: 'ยังไม่ได้จ่าย', mood: 'happy' }))
            await rpc('hm_set_own_share', { p_share: s.id, p_paid: true }, 'บันทึกว่าจ่ายแล้ว');
        }}><Icon name="check" size={20} sw={2.6} />ฉันจ่ายแล้ว</button>
      </div>); }),
    ...iWait.map((s) => { const e = exMap[s.expense_id]; return (
      <div key={s.id} className="task" style={{ background: '#FBF8F2' }}>
        <span className="ic" style={{ background: 'var(--sun-soft)', color: 'var(--warn)' }}><Icon name="hourglass" size={26} /></span>
        <div className="grow"><b style={{ fontSize: 16 }}>รอ{nameOf(e.paid_by)}ยืนยันว่าได้รับ {money(s.amount)}</b><div className="sub">{e.title} · คุณแจ้งว่าโอนแล้ว</div></div>
      </div>); }),
  ];
  if (!cards.length) return null;
  return <div className="stack" style={{ gap: 10 }}>{limit ? cards.slice(0, limit) : cards}</div>;
}
