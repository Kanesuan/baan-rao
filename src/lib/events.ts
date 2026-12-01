import { supabase } from './supabase';
import { addMonths, parseISO, toISO, type CatKey, type Priority } from './format';
import type { Expense, Installment, Item, PetRecord } from './types';

export interface CalEvent { date: string; cat: CatKey; priority: Priority; title: string; sub?: string; link: string }

/** Everything that shows up on the house calendar, between two ISO dates (inclusive). */
export async function loadEvents(houseId: string, from: string, to: string): Promise<CalEvent[]> {
  const [ex, ins, items, recs] = await Promise.all([
    supabase.from('hm_expenses').select('*').eq('house_id', houseId),
    supabase.from('hm_installments').select('*').eq('house_id', houseId),
    supabase.from('hm_items').select('*').eq('house_id', houseId),
    supabase.from('hm_pet_records').select('*').eq('house_id', houseId).not('follow_up_date', 'is', null),
  ]);
  const out: CalEvent[] = [];
  const inRange = (d: string) => d >= from && d <= to;
  for (const e of (ex.data ?? []) as Expense[]) {
    if (inRange(e.due_date)) out.push({ date: e.due_date, cat: 'exp', priority: e.priority, title: e.title, sub: `฿${Number(e.amount).toLocaleString('en-US')}`, link: '/expenses' });
  }
  for (const i of (ins.data ?? []) as Installment[]) {
    const left = i.months - i.paid_months;
    const start = parseISO(from); start.setDate(1);
    for (let k = 0; k < left && k < 24; k++) {
      const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + k);
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(i.pay_day, last));
      const iso = toISO(d);
      if (inRange(iso)) out.push({ date: iso, cat: 'exp', priority: i.priority, title: `ผ่อน ${i.title} ${i.paid_months + k + 1}/${i.months}`, sub: `฿${Number(i.monthly).toLocaleString('en-US')}`, link: '/installments' });
    }
    void start;
  }
  const map: Record<string, CatKey> = { maint: 'mnt', clean: 'cln', plan: 'pln' };
  for (const it of (items.data ?? []) as Item[]) {
    if (it.next_due && inRange(it.next_due)) out.push({ date: it.next_due, cat: map[it.module], priority: it.priority, title: it.title, sub: it.task ?? undefined, link: it.module === 'plan' ? '/plans' : `/${it.module}` });
  }
  for (const r of (recs.data ?? []) as PetRecord[]) {
    if (r.follow_up_date && inRange(r.follow_up_date)) out.push({ date: r.follow_up_date, cat: 'pet', priority: 'P1', title: r.follow_up || `ติดตามผล: ${r.symptom}`, link: '/pets' });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.priority.localeCompare(b.priority));
}
export const monthRange = (d: Date) => [toISO(new Date(d.getFullYear(), d.getMonth(), 1)), toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0))] as const;
export { addMonths };
