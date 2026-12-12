import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useHouse, useRows } from '../lib/house';
import { supabase, errMsg } from '../lib/supabase';
import { money, thShort } from '../lib/format';
import type { Expense, Share } from '../lib/types';
import { collectDebts, isOutsider, minimalTransfers, pairsFor, pairwiseTransfers, type Debt, type PairSummary, type PKey } from '../lib/settle';
import { useLoans } from './Loans';
import { Avatar, Empty, Icon, Page } from '../components/ui';
import { CountUp } from '../components/CountUp';
import { useDialog } from '../components/dialog';
import { celebrate } from '../lib/celebrate';

/** All debts the signed-in person can see, plus helpers to name people. */
export function useSettleData() {
  const { userId, nameOf } = useHouse();
  const [expenses, rE] = useRows<Expense>('hm_expenses', { filter: (q) => q.eq('scope', 'house') });
  const [shares, rS] = useRows<Share>('hm_expense_shares');
  const lo = useLoans();
  const debts = useMemo(() => collectDebts(expenses, shares, lo.loans, lo.pays), [expenses, shares, lo.loans, lo.pays]);
  const outsiderNames = useMemo(() => {
    const m = new Map<PKey, string>();
    for (const l of lo.loans) { if (l.borrower_name) m.set(`name:${l.borrower_name.trim().toLowerCase()}`, l.borrower_name); if (l.lender_name) m.set(`name:${l.lender_name.trim().toLowerCase()}`, l.lender_name); }
    return m;
  }, [lo.loans]);
  const label = (k: PKey) => (k === userId ? 'คุณ' : isOutsider(k) ? `${outsiderNames.get(k) ?? k.slice(5)} (นอกบ้าน)` : nameOf(k));
  const reload = () => Promise.all([rE(), rS(), lo.reload()]);
  return { debts, pairs: pairsFor(userId, debts), label, reload };
}

/** Small card for the home page: who owes me, whom I owe. */
export function SettleSummaryCard() {
  const { pairs } = useSettleData();
  const owedToMe = pairs.filter((p) => p.net > 0).reduce((t, p) => t + p.net, 0);
  const iOwe = pairs.filter((p) => p.net < 0).reduce((t, p) => t - p.net, 0);
  if (!owedToMe && !iOwe) return null;
  return (
    <Link to="/settle" className="task" style={{ textDecoration: 'none', color: 'inherit', background: 'linear-gradient(135deg, #E2F0EB, #FFF)', flexWrap: 'wrap' }}>
      <span className="ic" style={{ width: 52, height: 52, background: 'var(--primary-soft)', color: 'var(--primary)' }}><Icon name="swap" size={26} /></span>
      <div style={{ flex: '1 1 200px' }}><b style={{ fontSize: 17 }}>สรุปหนี้ทั้งหมด (หักลบกันแล้ว)</b>
        <div style={{ fontSize: 15 }}>{owedToMe > 0 && <span style={{ color: 'var(--ok)', fontWeight: 700 }}>คนอื่นติดคุณ {money(owedToMe)}</span>}{owedToMe > 0 && iOwe > 0 && ' · '}{iOwe > 0 && <span style={{ color: 'var(--danger)', fontWeight: 700 }}>คุณติดคนอื่น {money(iOwe)}</span>}</div></div>
      <span className="btn sm">ดูว่าใครติดใคร<Icon name="right" size={18} /></span>
    </Link>
  );
}

export function SettlePage() {
  const { userId, active, house, toast } = useHouse();
  const dialog = useDialog();
  const { debts, pairs, label, reload } = useSettleData();
  const [mode, setMode] = useState<'pair' | 'min'>('pair');
  const owedToMe = pairs.filter((p) => p.net > 0).reduce((t, p) => t + p.net, 0);
  const iOwe = pairs.filter((p) => p.net < 0).reduce((t, p) => t - p.net, 0);
  // house-wide plan: only debts between house members (outsiders are settled one-to-one)
  const memberDebts = debts.filter((d) => !isOutsider(d.from) && !isOutsider(d.to));
  const plan = mode === 'pair' ? pairwiseTransfers(memberDebts) : minimalTransfers(memberDebts);
  const pairCount = pairwiseTransfers(memberDebts).length; const minCount = minimalTransfers(memberDebts).length;

  /** Clear everything between me and one person in one go. Debts I owe a member wait for them to confirm;
   *  debts owed to me (and anything with outsiders) are closed straight away. */
  async function clearWith(p: PairSummary) {
    const who = label(p.other); const outsider = isOutsider(p.other);
    const msg = p.net > 0 ? `${who} โอนให้คุณ ${money(p.net)} (ยอดหักลบแล้ว)` : p.net < 0 ? `คุณโอนให้${who} ${money(-p.net)} (ยอดหักลบแล้ว)` : 'ยอดหักลบกันพอดี ไม่ต้องโอน';
    const tail = !outsider && p.iOwe > 0 ? `\nรายการที่คุณติด${who} จะรอให้${who}กดยืนยัน` : '';
    if (!(await dialog.confirm({ title: `เคลียร์ยอดกับ${who}?`, message: `${msg}\nทุกรายการระหว่างคุณกับ${who} (${p.items.length} รายการ) จะถูกปิด${tail}`, ok: 'เคลียร์แล้ว', mood: 'cheer' }))) return;
    try {
      for (const d of p.items) {
        if (d.source === 'share' && d.share) {
          if (d.from === userId && d.owed) { const { error } = await supabase.rpc('hm_mark_share_paid', { p_share: d.share.id, p_note: 'เคลียร์ยอดรวม' }); if (error) throw error; }
          if (d.to === userId) { const { error } = await supabase.rpc('hm_confirm_share', { p_share: d.share.id, p_accept: true }); if (error) throw error; }
        } else if (d.loan) {
          const l = d.loan; const iAmLender = d.to === userId; const otherIsOutsider = outsider;
          if (iAmLender || otherIsOutsider) {
            for (const w of d.waitingPayments ?? []) if (iAmLender && l.lender_id === userId) { const { error } = await supabase.rpc('hm_confirm_loan_payment', { p_payment: w.id, p_accept: true }); if (error) throw error; }
            if (d.owed > 0) { const { error } = await supabase.from('hm_loan_payments').insert({ loan_id: l.id, house_id: l.house_id, amount: d.owed, status: 'confirmed', note: 'เคลียร์ยอดรวม' }); if (error) throw error; }
            const { error } = await supabase.from('hm_loans').update({ closed: true }).eq('id', l.id); if (error) throw error;
          } else if (d.owed > 0) {
            const { error } = await supabase.from('hm_loan_payments').insert({ loan_id: l.id, house_id: l.house_id, amount: d.owed, status: 'waiting', note: 'เคลียร์ยอดรวม' }); if (error) throw error;
          }
        }
      }
      celebrate(); toast(!outsider && p.iOwe > 0 ? `เคลียร์แล้ว · รอ${who}กดยืนยันรายการของคุณ` : 'เคลียร์ยอดเรียบร้อย');
    } catch (x) { toast(errMsg(x)); }
    await reload();
  }
  /** Confirm everything this person says they already paid me. */
  async function confirmAll(p: PairSummary) {
    const who = label(p.other);
    if (!(await dialog.confirm({ title: `ได้รับเงินจาก${who}ครบแล้ว?`, message: `${who}แจ้งว่าโอนให้คุณแล้ว ${money(p.pendingToMe)} เช็กในบัญชีก่อนกดยืนยัน`, ok: 'ได้รับครบแล้ว', mood: 'happy' }))) return;
    try {
      for (const d of p.items) {
        if (d.to !== userId || !d.pending) continue;
        if (d.share) { const { error } = await supabase.rpc('hm_confirm_share', { p_share: d.share.id, p_accept: true }); if (error) throw error; }
        for (const w of d.waitingPayments ?? []) { const { error } = await supabase.rpc('hm_confirm_loan_payment', { p_payment: w.id, p_accept: true }); if (error) throw error; }
      }
      celebrate(); toast('ยืนยันรับเงินแล้ว');
    } catch (x) { toast(errMsg(x)); }
    await reload();
  }
  async function shareSummary(p: PairSummary) {
    const who = label(p.other);
    const lines = p.items.filter((d) => d.owed).map((d) => `${d.from === userId ? '−' : '+'} ${d.title} ${money(d.owed)}`);
    const head = p.net > 0 ? `สรุปยอด: ${who.replace(' (นอกบ้าน)', '')} ติดเงินฉัน ${money(p.net)}` : `สรุปยอด: ฉันติดเงิน${who.replace(' (นอกบ้าน)', '')} ${money(-p.net)}`;
    const text = `${head} (หักลบกันแล้ว)\n${lines.join('\n')}\n— จากแอปบ้านเรา`;
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch { return; }
    try { await navigator.clipboard.writeText(text); toast('คัดลอกสรุปยอดแล้ว ไปวางในแชทได้เลย'); } catch { toast('คัดลอกไม่ได้'); }
  }

  return (
    <Page title="เคลียร์หนี้" sub="รวมทุกยอดที่ติดกัน ค่าใช้จ่ายบ้าน ยืมเงิน และซื้อของหารกัน แล้วหักลบให้"
      help={<>ระบบรวม <b>ทุกก้อน</b> ที่ติดกันอยู่ ทั้งค่าใช้จ่ายบ้านที่มีคนจ่ายไปก่อน การยืมเงิน และซื้อของหารกัน แล้ว <b>หักลบ</b> ให้เหลือยอดเดียวต่อคน<br />โอนกันตามยอดนั้นแล้วกด <b>"เคลียร์แล้ว"</b> ทุกรายการจะถูกปิดพร้อมกัน<br />กด <b>"ส่งสรุปยอด"</b> เพื่อส่งรายละเอียดให้อีกฝ่ายทาง LINE</>}>
      <section className="grid-auto">
        <div className="card"><p className="m">คนอื่นติดเงินคุณ</p><b style={{ fontSize: 30, color: owedToMe ? 'var(--ok)' : undefined }}>{owedToMe ? <CountUp value={owedToMe} format={money} /> : 'ไม่มี'}</b></div>
        <div className="card"><p className="m">คุณติดเงินคนอื่น</p><b style={{ fontSize: 30, color: iOwe ? 'var(--danger)' : undefined }}>{iOwe ? <CountUp value={iOwe} format={money} /> : 'ไม่มี'}</b></div>
        <div className="card"><p className="m">สุทธิ</p><b style={{ fontSize: 30, color: owedToMe - iOwe >= 0 ? 'var(--ok)' : 'var(--danger)' }}>{owedToMe - iOwe >= 0 ? '+' : '−'}{money(Math.abs(owedToMe - iOwe))}</b><p className="sub">{owedToMe - iOwe >= 0 ? 'รวมแล้วคุณได้รับคืน' : 'รวมแล้วคุณต้องจ่าย'}</p></div>
      </section>

      <h2 className="ttl" style={{ fontSize: 21 }}>ยอดกับแต่ละคน</h2>
      {pairs.length === 0 ? <Empty mood="cheer">ไม่มีใครติดเงินใครเลย เคลียร์หมดแล้ว!</Empty> : (
        <section className="stack" style={{ gap: 12 }}>
          {pairs.map((p) => {
            const who = label(p.other);
            return (
              <article key={p.other} className="card stack" style={{ gap: 12, borderLeft: `6px solid ${p.net > 0 ? 'var(--ok)' : p.net < 0 ? 'var(--danger)' : 'var(--border)'}` }}>
                <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
                  <Avatar id={p.other} name={who} size={52} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <b style={{ fontSize: 19 }}>{p.net > 0 ? `${who} ติดเงินคุณ` : p.net < 0 ? `คุณติดเงิน${who}` : `คุณกับ${who} หักลบกันพอดี`}</b>
                    {p.net !== 0 && <div style={{ fontSize: 30, fontWeight: 800, color: p.net > 0 ? 'var(--ok)' : 'var(--danger)', lineHeight: 1.2 }}><CountUp value={Math.abs(p.net)} format={money} /></div>}
                    {p.theyOwe > 0 && p.iOwe > 0 && <p className="sub" style={{ fontSize: 14 }}>{who}ติดคุณ {money(p.theyOwe)} − คุณติด{who} {money(p.iOwe)} = {money(Math.abs(p.net))}</p>}
                  </div>
                </div>
                {p.pendingToMe > 0 && <div className="help" style={{ background: '#FFF8EC', borderColor: '#F2D9A0', flexDirection: 'column', alignItems: 'stretch', gap: 10 }}><p style={{ fontSize: 15 }}>⏳ {who}แจ้งว่าโอนให้คุณแล้ว <b>{money(p.pendingToMe)}</b> รอคุณยืนยัน</p><button className="btn pr" onClick={() => confirmAll(p)}><Icon name="check" size={18} />ได้รับครบแล้ว</button></div>}
                {p.pendingFromMe > 0 && <p className="sub" style={{ fontSize: 14 }}>⏳ คุณแจ้งว่าโอนแล้ว {money(p.pendingFromMe)} รอ{who}ยืนยัน</p>}
                <details className="more">
                  <summary><Icon name="plus" size={18} />ดูทุกรายการ ({p.items.filter((d) => d.owed).length})</summary>
                  <div className="stack" style={{ gap: 0, marginTop: 6 }}>
                    {p.items.filter((d) => d.owed).map((d, i) => (
                      <div key={i} className="row" style={{ padding: '10px 0', borderTop: i ? '1px solid var(--border)' : undefined, gap: 10 }}>
                        <span style={{ width: 28, height: 28, borderRadius: '50%', flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, background: d.to === userId ? 'var(--ok-soft)' : 'var(--danger-soft)', color: d.to === userId ? 'var(--ok)' : 'var(--danger)' }}>{d.to === userId ? '+' : '−'}</span>
                        <span className="grow" style={{ minWidth: 0 }}><b style={{ fontWeight: 600 }}>{d.title}</b><span className="sub" style={{ display: 'block' }}>{d.source === 'share' ? 'ค่าใช้จ่ายบ้าน' : d.loan?.kind === 'split' ? 'ซื้อของหารกัน' : 'ยืมเงิน'} · {thShort(d.date)} · {d.to === userId ? `${who}ติดคุณ` : `คุณติด${who}`}</span></span>
                        <b style={{ color: d.to === userId ? 'var(--ok)' : 'var(--danger)', whiteSpace: 'nowrap' }}>{money(d.owed)}</b>
                      </div>))}
                  </div>
                </details>
                {(p.theyOwe > 0 || p.iOwe > 0) && (
                  <div className="row wrap" style={{ gap: 8, justifyContent: 'flex-end' }}>
                    <button className="btn" onClick={() => shareSummary(p)}><Icon name="send" size={18} />ส่งสรุปยอด</button>
                    <button className="btn pr" onClick={() => clearWith(p)}><Icon name="check" size={20} sw={2.6} />{p.net > 0 ? `${who.replace(' (นอกบ้าน)', '')}โอนให้ฉันแล้ว · เคลียร์` : p.net < 0 ? `ฉันโอนให้${who.replace(' (นอกบ้าน)', '')}แล้ว · เคลียร์` : 'หักลบกันแล้ว · เคลียร์'}</button>
                  </div>)}
              </article>);
          })}
        </section>
      )}

      {active.length > 2 && plan.length > 0 && (
        <section className="card stack" style={{ gap: 12 }}>
          <div className="row wrap" style={{ gap: 8 }}><h2 className="ttl grow">ทั้งบ้าน: ใครต้องโอนให้ใคร</h2></div>
          <div className="seg" role="group" aria-label="แบบการคำนวณ">
            <button aria-pressed={mode === 'pair'} onClick={() => setMode('pair')}>โอนตรงตัว ({pairCount} ครั้ง)</button>
            <button aria-pressed={mode === 'min'} onClick={() => setMode('min')}>โอนน้อยครั้งที่สุด ({minCount} ครั้ง)</button>
          </div>
          <p className="sub" style={{ fontSize: 14 }}>{mode === 'pair' ? 'แต่ละคู่หักลบกันเอง โอนให้คนที่ติดจริง' : 'รวมยอดทั้งบ้านแล้วจับคู่ใหม่ให้โอนน้อยครั้งที่สุด (บางคนอาจโอนให้คนที่ไม่ได้ติดกันตรงๆ) เมื่อโอนครบแล้ว ให้แต่ละคนกด "เคลียร์" กับคนที่ติดเงินตัวเองด้านบน'}</p>
          {plan.map((t, i) => (
            <div key={i} className="row" style={{ padding: '10px 12px', borderRadius: 12, background: t.from === userId || t.to === userId ? 'var(--primary-soft)' : 'var(--bg)', gap: 10 }}>
              <Avatar id={t.from} name={label(t.from)} size={36} /><Icon name="right" size={20} /><Avatar id={t.to} name={label(t.to)} size={36} />
              <span className="grow" style={{ fontSize: 16 }}><b>{label(t.from)}</b> โอนให้ <b>{label(t.to)}</b></span>
              <b style={{ fontSize: 18 }}>{money(t.amount)}</b>
            </div>))}
          <p className="sub" style={{ fontSize: 13 }}>คำนวณจากรายการที่คุณเห็นใน{house.name} (การยืมกันส่วนตัวระหว่างคนอื่นจะไม่รวม)</p>
        </section>
      )}
    </Page>
  );
}
