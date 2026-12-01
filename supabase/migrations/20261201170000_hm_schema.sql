-- บ้านเรา (House Management) schema. All objects use the hm_ prefix so they
-- live alongside the existing baan-ledger tables without touching them.

-- ---------- core: profiles, houses, members ----------
create table public.hm_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  phone text,
  created_at timestamptz not null default now()
);

create table public.hm_houses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  join_code_hash text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  require_approval boolean not null default true,
  sms_rules jsonb not null default '{"due":true,"paid_notice":true,"overdue":true,"maint":true,"pet":true,"clean":false,"plan":false}'::jsonb,
  created_at timestamptz not null default now()
);
create index hm_houses_name_idx on public.hm_houses (lower(name));

create table public.hm_members (
  house_id uuid not null references public.hm_houses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  status text not null default 'pending' check (status in ('active','pending')),
  display_name text not null default '',
  sms_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (house_id, user_id)
);
create index hm_members_user_idx on public.hm_members (user_id);

-- helper predicates (security definer so RLS on hm_members does not recurse)
create or replace function public.hm_is_member(h uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.hm_members m
                 where m.house_id = h and m.user_id = auth.uid() and m.status = 'active');
$$;
create or replace function public.hm_is_owner(h uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.hm_members m
                 where m.house_id = h and m.user_id = auth.uid() and m.role = 'owner' and m.status = 'active');
$$;
revoke execute on function public.hm_is_member(uuid) from public, anon;
revoke execute on function public.hm_is_owner(uuid) from public, anon;
grant execute on function public.hm_is_member(uuid) to authenticated;
grant execute on function public.hm_is_owner(uuid) to authenticated;

-- ---------- money ----------
create table public.hm_expenses (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.hm_houses(id) on delete cascade,
  title text not null,
  note text,
  kind text not null default 'general' check (kind in ('general','recurring')),
  category text not null default 'อื่นๆ',
  amount numeric(12,2) not null check (amount >= 0),
  due_date date not null default current_date,
  recur_day int check (recur_day between 1 and 31),
  priority text not null default 'P2' check (priority in ('P1','P2','P3','P4')),
  paid_by uuid not null references auth.users(id),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create index hm_expenses_house_idx on public.hm_expenses (house_id, due_date);

create table public.hm_expense_shares (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.hm_expenses(id) on delete cascade,
  house_id uuid not null references public.hm_houses(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  amount numeric(12,2) not null check (amount >= 0),
  status text not null default 'unpaid' check (status in ('unpaid','waiting','paid')),
  slip_note text,
  notified_at timestamptz,
  confirmed_at timestamptz,
  unique (expense_id, user_id)
);
create index hm_shares_house_idx on public.hm_expense_shares (house_id);

create table public.hm_installments (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.hm_houses(id) on delete cascade,
  title text not null,
  store text,
  total numeric(12,2) not null check (total >= 0),
  monthly numeric(12,2) not null check (monthly >= 0),
  months int not null check (months > 0),
  paid_months int not null default 0 check (paid_months >= 0),
  pay_day int not null default 1 check (pay_day between 1 and 31),
  priority text not null default 'P2' check (priority in ('P1','P2','P3','P4')),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create table public.hm_installment_shares (
  installment_id uuid not null references public.hm_installments(id) on delete cascade,
  house_id uuid not null references public.hm_houses(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  amount numeric(12,2) not null check (amount >= 0),
  primary key (installment_id, user_id)
);

-- ---------- house care: maintenance / cleaning / plans share one table ----------
create table public.hm_items (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.hm_houses(id) on delete cascade,
  module text not null check (module in ('maint','clean','plan')),
  title text not null,
  location text,
  task text,
  frequency_days int check (frequency_days > 0),
  last_done date,
  next_due date,
  cost numeric(12,2),
  contact_name text,
  contact_phone text,
  assignee uuid references auth.users(id),
  priority text not null default 'P2' check (priority in ('P1','P2','P3','P4')),
  budget numeric(12,2),
  saved numeric(12,2),
  stage text,
  notes text,
  created_at timestamptz not null default now()
);
create index hm_items_house_idx on public.hm_items (house_id, module);

create table public.hm_item_logs (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.hm_items(id) on delete cascade,
  house_id uuid not null references public.hm_houses(id) on delete cascade,
  done_on date not null default current_date,
  note text,
  cost numeric(12,2),
  created_by uuid not null default auth.uid() references auth.users(id)
);

create table public.hm_shopping (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.hm_houses(id) on delete cascade,
  name text not null,
  room text,
  price numeric(12,2),
  done boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- pets & assets ----------
create table public.hm_pets (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.hm_houses(id) on delete cascade,
  name text not null,
  species text,
  breed text,
  birth_year int,
  weight_kg numeric(6,2),
  vet text,
  vet_phone text,
  notes text,
  created_at timestamptz not null default now()
);
create table public.hm_pet_records (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.hm_pets(id) on delete cascade,
  house_id uuid not null references public.hm_houses(id) on delete cascade,
  visit_date date not null default current_date,
  symptom text not null,
  treatment text,
  place text,
  doctor text,
  cost numeric(12,2),
  follow_up text,
  follow_up_date date,
  status text not null default 'done' check (status in ('following','done')),
  created_at timestamptz not null default now()
);
create table public.hm_assets (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.hm_houses(id) on delete cascade,
  name text not null,
  category text,
  brand text,
  model text,
  price numeric(12,2),
  bought_on date,
  warranty_until date,
  room text,
  created_at timestamptz not null default now()
);

-- ---------- personal cash flow (private to each user) ----------
create table public.hm_cf_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('income','fixed','oneoff')),
  name text not null,
  amount numeric(12,2) not null,
  month date,           -- for oneoff: the month it lands
  note text,
  created_at timestamptz not null default now()
);
create table public.hm_cf_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  savings numeric(12,2) not null default 0
);
create table public.hm_cf_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  limit_amount numeric(12,2) not null,
  spent numeric(12,2) not null default 0
);
create table public.hm_cf_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  target numeric(12,2) not null,
  have numeric(12,2) not null default 0,
  by_text text
);

-- ---------- RLS ----------
alter table public.hm_profiles enable row level security;
alter table public.hm_houses enable row level security;
alter table public.hm_members enable row level security;
alter table public.hm_expenses enable row level security;
alter table public.hm_expense_shares enable row level security;
alter table public.hm_installments enable row level security;
alter table public.hm_installment_shares enable row level security;
alter table public.hm_items enable row level security;
alter table public.hm_item_logs enable row level security;
alter table public.hm_shopping enable row level security;
alter table public.hm_pets enable row level security;
alter table public.hm_pet_records enable row level security;
alter table public.hm_assets enable row level security;
alter table public.hm_cf_items enable row level security;
alter table public.hm_cf_settings enable row level security;
alter table public.hm_cf_budgets enable row level security;
alter table public.hm_cf_goals enable row level security;

create policy hm_profiles_select on public.hm_profiles for select to authenticated
  using (id = auth.uid() or exists (
    select 1 from public.hm_members a join public.hm_members b on a.house_id = b.house_id
    where a.user_id = auth.uid() and a.status = 'active' and b.user_id = hm_profiles.id));
create policy hm_profiles_upsert on public.hm_profiles for insert to authenticated with check (id = auth.uid());
create policy hm_profiles_update on public.hm_profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy hm_houses_select on public.hm_houses for select to authenticated
  using (public.hm_is_member(hm_houses.id) or exists (select 1 from public.hm_members m where m.house_id = hm_houses.id and m.user_id = auth.uid()));
create policy hm_houses_update on public.hm_houses for update to authenticated
  using (public.hm_is_owner(id)) with check (public.hm_is_owner(id));
-- houses are created only through hm_create_house(); the join code column is never exposed (see view grants below)
revoke select, insert, update, delete on public.hm_houses from authenticated, anon;
grant select (id, name, owner_id, require_approval, sms_rules, created_at) on public.hm_houses to authenticated;
grant update (name, require_approval, sms_rules) on public.hm_houses to authenticated;

create policy hm_members_select on public.hm_members for select to authenticated
  using (user_id = auth.uid() or public.hm_is_member(house_id));
create policy hm_members_update_self on public.hm_members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy hm_members_owner_delete on public.hm_members for delete to authenticated
  using (public.hm_is_owner(house_id) and user_id <> auth.uid());
-- role/status changes go through hm_set_member_status(); block them in direct updates
revoke update on public.hm_members from authenticated;
grant update (display_name, sms_enabled) on public.hm_members to authenticated;

-- generic "any active member of the house can read and write" tables
do $$
declare t text;
begin
  foreach t in array array['hm_expenses','hm_installments','hm_installment_shares','hm_items','hm_item_logs','hm_shopping','hm_pets','hm_pet_records','hm_assets']
  loop
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (public.hm_is_member(house_id))', t);
    execute format('create policy %1$s_insert on public.%1$s for insert to authenticated with check (public.hm_is_member(house_id))', t);
    execute format('create policy %1$s_update on public.%1$s for update to authenticated using (public.hm_is_member(house_id)) with check (public.hm_is_member(house_id))', t);
    execute format('create policy %1$s_delete on public.%1$s for delete to authenticated using (public.hm_is_member(house_id))', t);
  end loop;
end $$;

-- shares: members read and create; status only changes via RPCs below
create policy hm_shares_select on public.hm_expense_shares for select to authenticated using (public.hm_is_member(house_id));
create policy hm_shares_insert on public.hm_expense_shares for insert to authenticated
  with check (public.hm_is_member(house_id) and exists (
    select 1 from public.hm_expenses e where e.id = expense_id and e.house_id = hm_expense_shares.house_id));
create policy hm_shares_delete on public.hm_expense_shares for delete to authenticated using (public.hm_is_member(house_id));

-- personal cash flow: owner only
do $$
declare t text;
begin
  foreach t in array array['hm_cf_items','hm_cf_settings','hm_cf_budgets','hm_cf_goals']
  loop
    execute format('create policy %1$s_own on public.%1$s for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- ---------- RPCs ----------
create or replace function public.hm_create_house(p_name text, p_code text, p_display_name text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_code !~ '^[0-9A-Za-z]{4,12}$' then raise exception 'รหัสเข้าบ้านต้องมี 4–12 ตัว (ตัวเลข/ตัวอักษร)'; end if;
  insert into public.hm_houses (name, join_code_hash, owner_id)
    values (trim(p_name), extensions.crypt(p_code, extensions.gen_salt('bf')), auth.uid())
    returning id into h;
  insert into public.hm_members (house_id, user_id, role, status, display_name)
    values (h, auth.uid(), 'owner', 'active', coalesce(nullif(trim(p_display_name), ''), 'เจ้าของบ้าน'));
  return h;
end $$;

create or replace function public.hm_join_house(p_name text, p_code text, p_display_name text default '')
returns table (house_id uuid, status text) language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select h.id, h.require_approval into r from public.hm_houses h
    where lower(h.name) = lower(trim(p_name)) and h.join_code_hash = extensions.crypt(p_code, h.join_code_hash)
    limit 1;
  if r.id is null then raise exception 'ชื่อบ้านหรือรหัสไม่ถูกต้อง'; end if;
  insert into public.hm_members (house_id, user_id, role, status, display_name)
    values (r.id, auth.uid(), 'member', case when r.require_approval then 'pending' else 'active' end,
            coalesce(nullif(trim(p_display_name), ''), 'สมาชิก'))
    on conflict on constraint hm_members_pkey do nothing;
  return query select m.house_id, m.status from public.hm_members m where m.house_id = r.id and m.user_id = auth.uid();
end $$;

create or replace function public.hm_set_member_status(p_house uuid, p_user uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.hm_is_owner(p_house) then raise exception 'เฉพาะเจ้าของบ้าน'; end if;
  if p_status = 'remove' then
    delete from public.hm_members where house_id = p_house and user_id = p_user and role <> 'owner';
  elsif p_status in ('active','pending') then
    update public.hm_members set status = p_status where house_id = p_house and user_id = p_user and role <> 'owner';
  else raise exception 'bad status'; end if;
end $$;

create or replace function public.hm_change_code(p_house uuid, p_code text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.hm_is_owner(p_house) then raise exception 'เฉพาะเจ้าของบ้าน'; end if;
  if p_code !~ '^[0-9A-Za-z]{4,12}$' then raise exception 'รหัสเข้าบ้านต้องมี 4–12 ตัว'; end if;
  update public.hm_houses set join_code_hash = extensions.crypt(p_code, extensions.gen_salt('bf')) where id = p_house;
end $$;

-- the person who owes marks their share as paid -> waiting for the payer to confirm
create or replace function public.hm_mark_share_paid(p_share uuid, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.hm_expense_shares s set status = 'waiting', slip_note = p_note, notified_at = now()
   where s.id = p_share and s.user_id = auth.uid() and s.status = 'unpaid' and public.hm_is_member(s.house_id);
  if not found then raise exception 'ทำรายการไม่ได้'; end if;
end $$;

-- the payer (who fronted the money) confirms receipt, or sends it back to unpaid
create or replace function public.hm_confirm_share(p_share uuid, p_accept boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.hm_expense_shares s
     set status = case when p_accept then 'paid' else 'unpaid' end,
         confirmed_at = case when p_accept then now() else null end
    from public.hm_expenses e
   where s.id = p_share and e.id = s.expense_id and e.paid_by = auth.uid()
     and s.status in ('waiting','unpaid') and public.hm_is_member(s.house_id);
  if not found then raise exception 'เฉพาะผู้รับเงินเท่านั้นที่ยืนยันได้'; end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array['hm_create_house(text,text,text)','hm_join_house(text,text,text)','hm_set_member_status(uuid,uuid,text)','hm_change_code(uuid,text)','hm_mark_share_paid(uuid,text)','hm_confirm_share(uuid,boolean)']
  loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
