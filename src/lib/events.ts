import { supabase } from './supabase';
import { addMonths, toISO, type CatKey, type Priority } from './format';
import type { Expense, Item, PetRecord } from './types';

export interface CalEvent { date: string; cat: CatKey; priority: Priority; title: string; sub?: string; link: string }

/** Everything that shows up on the house calendar, between two ISO dates (inclusive). */
export async function loadEvents(houseId: string, from: string, to: string): Promise<CalEvent[]> {
  const [ex, items, recs, loans] = await Promise.all([
    supabase.from('hm_expenses').select('*').eq('house_id', houseId).eq('scope', 'house'),
    supabase.from('hm_items').select('*').eq('house_id', houseId),
    supabase.from('hm_pet_records').select('*').eq('house_id', houseId).not('follow_up_date', 'is', null),
    supabase.from('hm_loans').select('*').eq('house_id', houseId).eq('closed', false).not('due_on', 'is', null),
  ]);
  const out: CalEvent[] = [];
  const inRange = (d: string) => d >= from && d <= to;
  for (const e of (ex.data ?? []) as Expense[]) {
    if (inRange(e.due_date)) out.push({ date: e.due_date, cat: 'exp', priority: e.priority, title: e.kind === 'installment' ? `ผ่อน ${e.title} ${e.round_no}/${e.months}` : e.title, sub: `฿${Number(e.amount).toLocaleString('en-US')}`, link: '/expenses' });
  }
  const map: Record<string, CatKey> = { maint: 'mnt', clean: 'cln', plan: 'pln' };
  for (const it of (items.data ?? []) as Item[]) {
    if (it.next_due && inRange(it.next_due)) out.push({ date: it.next_due, cat: map[it.module], priority: it.priority, title: it.title, sub: it.task ?? undefined, link: it.module === 'plan' ? '/plans' : it.module === 'maint' ? '/assets' : '/clean' });
  }
  for (const r of (recs.data ?? []) as PetRecord[]) {
    if (r.follow_up_date && inRange(r.follow_up_date)) out.push({ date: r.follow_up_date, cat: 'pet', priority: 'P1', title: r.follow_up || `ติดตามผล: ${r.symptom}`, link: '/pets' });
  }
  for (const l of (loans.data ?? []) as { due_on: string; title: string; amount: number; lender_name: string | null; borrower_name: string | null }[]) {
    if (inRange(l.due_on)) out.push({ date: l.due_on, cat: 'exp', priority: 'P1', title: `ครบกำหนดคืนเงิน: ${l.title}`, sub: `฿${Number(l.amount).toLocaleString('en-US')}`, link: '/loans' });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.priority.localeCompare(b.priority));
}
export const monthRange = (d: Date) => [toISO(new Date(d.getFullYear(), d.getMonth(), 1)), toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0))] as const;
export { addMonths };
