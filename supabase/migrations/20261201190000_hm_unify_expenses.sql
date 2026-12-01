-- Merge installments into expenses, and let any expense be shared (house) or private (personal).
alter table public.hm_expenses
  add column scope text not null default 'house' check (scope in ('house','personal')),
  add column series_id uuid not null default gen_random_uuid(),
  add column months int check (months > 0),
  add column round_no int check (round_no > 0),
  add column store text;
alter table public.hm_expenses drop constraint hm_expenses_kind_check;
alter table public.hm_expenses add constraint hm_expenses_kind_check check (kind in ('general','recurring','installment'));
create index hm_expenses_series_idx on public.hm_expenses (series_id, due_date);

-- personal expenses are visible to their creator only
drop policy hm_expenses_select on public.hm_expenses;
drop policy hm_expenses_insert on public.hm_expenses;
drop policy hm_expenses_update on public.hm_expenses;
drop policy hm_expenses_delete on public.hm_expenses;
create policy hm_expenses_select on public.hm_expenses for select to authenticated
  using (public.hm_is_member(house_id) and (scope = 'house' or created_by = auth.uid()));
create policy hm_expenses_insert on public.hm_expenses for insert to authenticated
  with check (public.hm_is_member(house_id) and (scope = 'house' or (created_by = auth.uid() and paid_by = auth.uid())));
create policy hm_expenses_update on public.hm_expenses for update to authenticated
  using (public.hm_is_member(house_id) and (scope = 'house' or created_by = auth.uid()))
  with check (public.hm_is_member(house_id) and (scope = 'house' or (created_by = auth.uid() and paid_by = auth.uid())));
create policy hm_expenses_delete on public.hm_expenses for delete to authenticated
  using (public.hm_is_member(house_id) and (scope = 'house' or created_by = auth.uid()));

-- shares only exist for house expenses
drop policy hm_shares_insert on public.hm_expense_shares;
create policy hm_shares_insert on public.hm_expense_shares for insert to authenticated
  with check (public.hm_is_member(house_id) and exists (
    select 1 from public.hm_expenses e where e.id = expense_id and e.house_id = hm_expense_shares.house_id and e.scope = 'house'));

-- move existing installments: one expense row = the round that is due next
with moved as (
  insert into public.hm_expenses (house_id, title, store, kind, category, amount, due_date, recur_day, priority, paid_by, created_by, created_at, months, round_no)
  select i.house_id, i.title, i.store, 'installment', 'ผ่อนชำระ', i.monthly,
         (date_trunc('month', current_date) + make_interval(days => least(i.pay_day, 28) - 1))::date,
         i.pay_day, i.priority, i.created_by, i.created_by, i.created_at, i.months, least(i.paid_months + 1, i.months)
  from public.hm_installments i
  returning id, house_id, title, created_at, paid_by
)
insert into public.hm_expense_shares (expense_id, house_id, user_id, amount, status)
select m.id, m.house_id, s.user_id, s.amount, case when s.user_id = m.paid_by then 'paid' else 'unpaid' end
from moved m
join public.hm_installments i on i.house_id = m.house_id and i.title = m.title and i.created_at = m.created_at
join public.hm_installment_shares s on s.installment_id = i.id;

-- personal fixed costs from cash flow become personal recurring expenses in the user's first active house
insert into public.hm_expenses (house_id, title, note, kind, category, amount, due_date, recur_day, priority, paid_by, created_by, scope)
select h.house_id, c.name, c.note, 'recurring', 'อื่นๆ', c.amount, date_trunc('month', current_date)::date, 1, 'P2', c.user_id, c.user_id, 'personal'
from public.hm_cf_items c
join lateral (select m.house_id from public.hm_members m where m.user_id = c.user_id and m.status = 'active' order by m.created_at limit 1) h on true
where c.kind = 'fixed';
delete from public.hm_cf_items c where c.kind = 'fixed'
  and exists (select 1 from public.hm_members m where m.user_id = c.user_id and m.status = 'active');

-- the old installment tables stay (read-only legacy) until this migration is confirmed in production
comment on table public.hm_installments is 'legacy: merged into hm_expenses (kind=installment) on 2026-12-02';
