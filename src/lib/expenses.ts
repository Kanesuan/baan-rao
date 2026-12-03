import type { Expense, Share } from './types';
import { addMonths, parseISO } from './format';

export const KIND_LABEL: Record<Expense['kind'], string> = { general: 'จ่ายครั้งเดียว', recurring: 'จ่ายทุกเดือน', installment: 'ผ่อนเป็นงวด' };

/** Recurring and installment items are a series of rounds (one row per round). Latest round per series. */
export function latestRounds(expenses: Expense[]): Expense[] {
  const best: Record<string, Expense> = {};
  for (const e of expenses) {
    if (e.kind === 'general') continue;
    const cur = best[e.series_id];
    if (!cur || cur.due_date < e.due_date || (cur.due_date === e.due_date && (cur.round_no ?? 0) < (e.round_no ?? 0))) best[e.series_id] = e;
  }
  return Object.values(best);
}

/** Installment rounds still to pay, counting the latest round itself. */
export const roundsLeft = (e: Expense) => (e.kind === 'installment' && e.months ? Math.max(0, e.months - (e.round_no ?? 1) + 1) : 0);

/** Month (as Date) of the final installment payment. */
export function lastPaymentMonth(e: Expense) { return parseISO(addMonths(e.due_date, Math.max(0, roundsLeft(e) - 1))); }

export function myShareOf(e: Expense, shares: Share[], userId: string) {
  if (e.scope === 'personal') return e.created_by === userId ? Number(e.amount) : 0;
  return Number(shares.find((s) => s.expense_id === e.id && s.user_id === userId)?.amount ?? 0);
}
