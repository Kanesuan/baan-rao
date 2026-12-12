/** เคลียร์หนี้: gather every debt between people — house expenses that someone paid first,
 *  loans and split bills — then net them per pair and (optionally) find the fewest transfers. */
import type { Expense, Loan, LoanPayment, Share } from './types';

export type PKey = string; // house member id, or "name:<outsider name>"
export const outsiderKey = (name: string) => `name:${name.trim().toLowerCase()}`;
export const isOutsider = (k: PKey) => k.startsWith('name:');

export interface Debt {
  from: PKey; to: PKey;          // from owes to
  owed: number;                  // not yet reported as paid
  pending: number;               // reported paid, waiting for the receiver to confirm
  title: string; date: string;
  source: 'share' | 'loan';
  share?: Share; expense?: Expense; loan?: Loan; waitingPayments?: LoanPayment[];
}
const r2 = (n: number) => Math.round(n * 100) / 100;

export function collectDebts(expenses: Expense[], shares: Share[], loans: Loan[], pays: LoanPayment[]): Debt[] {
  const out: Debt[] = [];
  const ex = new Map(expenses.map((e) => [e.id, e]));
  for (const s of shares) {
    const e = ex.get(s.expense_id);
    // only house expenses where one person paid first; "ต่างคนต่างจ่าย" has no one to pay back
    if (!e || e.scope !== 'house' || !e.paid_by || s.user_id === e.paid_by || s.status === 'paid') continue;
    const amt = Number(s.amount);
    out.push({ from: s.user_id, to: e.paid_by, owed: s.status === 'unpaid' ? amt : 0, pending: s.status === 'waiting' ? amt : 0,
      title: e.kind === 'installment' && e.round_no ? `${e.title} งวด ${e.round_no}` : e.title, date: e.due_date, source: 'share', share: s, expense: e });
  }
  const byLoan = new Map<string, LoanPayment[]>(); pays.forEach((p) => byLoan.set(p.loan_id, [...(byLoan.get(p.loan_id) ?? []), p]));
  for (const l of loans) {
    if (l.closed) continue;
    const ps = byLoan.get(l.id) ?? [];
    const confirmed = ps.filter((p) => p.status === 'confirmed').reduce((t, p) => t + Number(p.amount), 0);
    const waiting = ps.filter((p) => p.status === 'waiting');
    const waitingSum = waiting.reduce((t, p) => t + Number(p.amount), 0);
    const remaining = Math.max(0, r2(Number(l.amount) - confirmed));
    if (remaining <= 0) continue;
    const from = l.borrower_id ?? outsiderKey(l.borrower_name ?? '?'); const to = l.lender_id ?? outsiderKey(l.lender_name ?? '?');
    out.push({ from, to, owed: Math.max(0, r2(remaining - waitingSum)), pending: Math.min(remaining, waitingSum), title: l.title, date: l.lent_on, source: 'loan', loan: l, waitingPayments: waiting });
  }
  return out;
}

export interface PairSummary {
  other: PKey;
  net: number;            // + they owe me, − I owe them (owed only, after netting)
  theyOwe: number; iOwe: number;
  pendingToMe: number;    // they said they paid me — waiting for me to confirm
  pendingFromMe: number;  // I said I paid — waiting for them
  items: Debt[];
}
/** My balance with each person, netting all debts in both directions. */
export function pairsFor(me: PKey, debts: Debt[]): PairSummary[] {
  const m = new Map<PKey, PairSummary>();
  const get = (k: PKey) => { let p = m.get(k); if (!p) { p = { other: k, net: 0, theyOwe: 0, iOwe: 0, pendingToMe: 0, pendingFromMe: 0, items: [] }; m.set(k, p); } return p; };
  for (const d of debts) {
    if (d.from === me) { const p = get(d.to); p.iOwe += d.owed; p.pendingFromMe += d.pending; p.items.push(d); }
    else if (d.to === me) { const p = get(d.from); p.theyOwe += d.owed; p.pendingToMe += d.pending; p.items.push(d); }
  }
  return [...m.values()].map((p) => ({ ...p, theyOwe: r2(p.theyOwe), iOwe: r2(p.iOwe), net: r2(p.theyOwe - p.iOwe), pendingToMe: r2(p.pendingToMe), pendingFromMe: r2(p.pendingFromMe) }))
    .filter((p) => Math.abs(p.net) >= 0.01 || p.pendingToMe || p.pendingFromMe || p.theyOwe || p.iOwe)
    .sort((a, b) => b.net - a.net);
}

export interface Transfer { from: PKey; to: PKey; amount: number }
/** Netting per pair only: one transfer between each two people who owe each other. */
export function pairwiseTransfers(debts: Debt[]): Transfer[] {
  const m = new Map<string, number>();
  for (const d of debts) {
    if (!d.owed) continue;
    const [a, b] = d.from < d.to ? [d.from, d.to] : [d.to, d.from];
    const k = `${a}|${b}`; m.set(k, (m.get(k) ?? 0) + (d.from === a ? d.owed : -d.owed));
  }
  return [...m.entries()].map(([k, v]) => { const [a, b] = k.split('|'); return v > 0 ? { from: a, to: b, amount: r2(v) } : { from: b, to: a, amount: r2(-v) }; })
    .filter((t) => t.amount >= 0.5).sort((x, y) => y.amount - x.amount);
}
/** Fewest transfers: each person's overall balance, then biggest debtor pays biggest creditor. */
export function minimalTransfers(debts: Debt[]): Transfer[] {
  const bal = new Map<PKey, number>();
  for (const d of debts) { if (!d.owed) continue; bal.set(d.from, (bal.get(d.from) ?? 0) - d.owed); bal.set(d.to, (bal.get(d.to) ?? 0) + d.owed); }
  const cred = [...bal].filter(([, v]) => v > 0.5).map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v);
  const debt = [...bal].filter(([, v]) => v < -0.5).map(([k, v]) => ({ k, v: -v })).sort((a, b) => b.v - a.v);
  const out: Transfer[] = []; let i = 0, j = 0;
  while (i < debt.length && j < cred.length) {
    const x = Math.min(debt[i].v, cred[j].v);
    if (x >= 0.5) out.push({ from: debt[i].k, to: cred[j].k, amount: r2(x) });
    debt[i].v -= x; cred[j].v -= x;
    if (debt[i].v < 0.5) i++; if (cred[j].v < 0.5) j++;
  }
  return out;
}
