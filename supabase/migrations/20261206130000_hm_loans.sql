-- ยืม-คืน & หารกัน: person-to-person IOUs (lending, or a bill one person paid and others owe).
-- A side is either a house member (…_id) or someone outside the house (…_name, private to the creator).
create table public.hm_loans (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.hm_houses(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null default 'loan' check (kind in ('loan','split')),
  group_id uuid,                          -- rows created together from one split bill
  title text not null,
  lender_id uuid references auth.users(id) on delete set null,
  lender_name text,
  borrower_id uuid references auth.users(id) on delete set null,
  borrower_name text,
  amount numeric(12,2) not null check (amount > 0),
  lent_on date not null default current_date,
  due_on date,
  note text,
  closed boolean not null default false,  -- settled in full or forgiven
  created_at timestamptz not null default now(),
  check ((lender_id is not null) or (lender_name is not null)),
  check ((borrower_id is not null) or (borrower_name is not null))
);
create index on public.hm_loans (house_id);
create table public.hm_loan_payments (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.hm_loans(id) on delete cascade,
  house_id uuid not null references public.hm_houses(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  paid_on date not null default current_date,
  note text,
  status text not null default 'confirmed' check (status in ('waiting','confirmed')),
  created_at timestamptz not null default now()
);
create index on public.hm_loan_payments (loan_id);

-- who may see a loan: its creator and the two people in it (other house members don't)
create or replace function public.hm_loan_party(l public.hm_loans) returns boolean
language sql stable security definer set search_path to '' as $$
  select public.hm_is_member(l.house_id) and auth.uid() in (l.created_by, l.lender_id, l.borrower_id)
$$;
create or replace function public.hm_loan_visible(p_loan uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.hm_loans l where l.id = p_loan and public.hm_is_member(l.house_id) and auth.uid() in (l.created_by, l.lender_id, l.borrower_id))
$$;
create or replace function public.hm_is_house_user(p_house uuid, p_user uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select p_user is null or exists (select 1 from public.hm_members m where m.house_id = p_house and m.user_id = p_user and m.status = 'active')
$$;

alter table public.hm_loans enable row level security;
alter table public.hm_loan_payments enable row level security;
create policy hm_loans_select on public.hm_loans for select using (public.hm_loan_party(hm_loans));
create policy hm_loans_insert on public.hm_loans for insert with check (
  created_by = auth.uid() and public.hm_is_member(house_id)
  and public.hm_is_house_user(house_id, lender_id) and public.hm_is_house_user(house_id, borrower_id));
-- creator or lender can edit / close / delete (the borrower can't wipe their own debt)
create policy hm_loans_update on public.hm_loans for update using (public.hm_is_member(house_id) and auth.uid() in (created_by, lender_id))
  with check (public.hm_is_house_user(house_id, lender_id) and public.hm_is_house_user(house_id, borrower_id));
create policy hm_loans_delete on public.hm_loans for delete using (public.hm_is_member(house_id) and auth.uid() in (created_by, lender_id));

create policy hm_lp_select on public.hm_loan_payments for select using (public.hm_loan_visible(loan_id));
-- anyone in the loan may record a repayment; it is 'confirmed' only when the lender (or the creator, for outsiders) records it
create policy hm_lp_insert on public.hm_loan_payments for insert with check (
  created_by = auth.uid() and public.hm_loan_visible(loan_id)
  and exists (select 1 from public.hm_loans l where l.id = loan_id and l.house_id = hm_loan_payments.house_id
              and (hm_loan_payments.status = 'waiting' or auth.uid() = l.lender_id or (l.lender_id is null and auth.uid() = l.created_by)
                   or (l.borrower_id is null and auth.uid() = l.created_by))));
create policy hm_lp_delete on public.hm_loan_payments for delete using (
  public.hm_loan_visible(loan_id) and (created_by = auth.uid() or exists (select 1 from public.hm_loans l where l.id = loan_id and l.lender_id = auth.uid())));

-- lender confirms (or rejects) a repayment the borrower reported
create or replace function public.hm_confirm_loan_payment(p_payment uuid, p_accept boolean default true)
returns void language plpgsql security definer set search_path to '' as $$
declare v_loan uuid;
begin
  select p.loan_id into v_loan from public.hm_loan_payments p join public.hm_loans l on l.id = p.loan_id
   where p.id = p_payment and l.lender_id = auth.uid() and p.status = 'waiting';
  if v_loan is null then raise exception 'เฉพาะคนให้ยืมเท่านั้นที่ยืนยันได้'; end if;
  if p_accept then update public.hm_loan_payments set status = 'confirmed' where id = p_payment;
  else delete from public.hm_loan_payments where id = p_payment; end if;
  -- close the loan automatically once fully repaid
  update public.hm_loans l set closed = true where l.id = v_loan
     and l.amount <= (select coalesce(sum(amount),0) from public.hm_loan_payments x where x.loan_id = l.id and x.status = 'confirmed');
end $$;
revoke all on function public.hm_confirm_loan_payment(uuid, boolean) from public, anon;
grant execute on function public.hm_confirm_loan_payment(uuid, boolean) to authenticated;
