import { supabase } from './supabase';
import { addMonths, toISO, type CatKey, type Priority } from './format';
import type { Expense, Item, PetRecord, Prop, PropLease, PropLoan } from './types';

export interface CalEvent { date: string; cat: CatKey; priority: Priority; title: string; sub?: string; link: string }

/** Everything that shows up on the house calendar, between two ISO dates (inclusive). */
export async function loadEvents(houseId: string, from: string, to: string): Promise<CalEvent[]> {
  const [ex, items, recs, loans, props, leases, ploans] = await Promise.all([
    supabase.from('hm_expenses').select('*').eq('house_id', houseId).eq('scope', 'house'),
    supabase.from('hm_items').select('*').eq('house_id', houseId),
    supabase.from('hm_pet_records').select('*').eq('house_id', houseId).not('follow_up_date', 'is', null),
    supabase.from('hm_loans').select('*').eq('house_id', houseId).eq('closed', false).not('due_on', 'is', null),
    // personal condo portfolio (RLS returns only the signed-in person's own rows)
    supabase.from('hm_props').select('id,name,unit_no,status').neq('status', 'sold'),
    supabase.from('hm_prop_leases').select('*').eq('active', true),
    supabase.from('hm_prop_loans').select('*').eq('active', true),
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
  const unit = new Map(((props.data ?? []) as Prop[]).map((p) => [p.id, [p.name, p.unit_no].filter(Boolean).join(' ')]));
  // every month in range, on a given day of month (clamped to the month's length)
  const monthly = (day: number, cb: (d: string) => void) => {
    for (let m = from.slice(0, 7) + '-01'; m <= to; m = addMonths(m, 1)) {
      const dt = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1); const last = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
      const d = toISO(new Date(dt.getFullYear(), dt.getMonth(), Math.min(day, last))); if (inRange(d)) cb(d);
    }
  };
  for (const l of (leases.data ?? []) as PropLease[]) {
    if (!unit.has(l.prop_id)) continue;
    if (l.pay_day) monthly(l.pay_day, (d) => { if (d >= l.start_date && (!l.end_date || d <= l.end_date)) out.push({ date: d, cat: 'inv', priority: 'P2', title: `รับค่าเช่า ${unit.get(l.prop_id)}`, sub: `฿${Number(l.rent).toLocaleString('en-US')} · ${l.tenant_name}`, link: `/props/${l.prop_id}?tab=lease` }); });
    if (l.end_date && inRange(l.end_date)) out.push({ date: l.end_date, cat: 'inv', priority: 'P1', title: `สัญญาเช่าหมด ${unit.get(l.prop_id)}`, sub: l.tenant_name, link: `/props/${l.prop_id}?tab=lease` });
  }
  for (const l of (ploans.data ?? []) as PropLoan[]) {
    if (!unit.has(l.prop_id)) continue;
    if (l.pay_day) monthly(l.pay_day, (d) => out.push({ date: d, cat: 'inv', priority: 'P2', title: `ผ่อนธนาคาร ${unit.get(l.prop_id)}`, sub: l.bank, link: `/props/${l.prop_id}?tab=loan` }));
    if (l.fixed_until && inRange(l.fixed_until)) out.push({ date: l.fixed_until, cat: 'inv', priority: 'P1', title: `ดอกเบี้ยพิเศษหมด ดูรีไฟแนนซ์ ${unit.get(l.prop_id)}`, sub: l.bank, link: `/props/${l.prop_id}?tab=loan` });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.priority.localeCompare(b.priority));
}
export const monthRange = (d: Date) => [toISO(new Date(d.getFullYear(), d.getMonth(), 1)), toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0))] as const;
export { addMonths };
