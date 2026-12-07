-- พอร์ตอสังหาฯ ส่วนตัว: condos for rent — unit info, bank loans, leases, income/costs, documents.
-- Personal to each user (not shared with the house). Files live in the private 'hm-docs' bucket.
create table public.hm_props (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,                 -- project name
  unit_no text, building text, floor text,
  size_sqm numeric(8,2), room_type text,
  location text, developer text,
  status text not null default 'owned' check (status in ('booked','down','transfer','owned','rented','vacant','sold')),
  purchase_price numeric(14,2), est_value numeric(14,2),
  booking_date date, contract_date date, transfer_date date,
  common_fee_year numeric(12,2), sinking_fund numeric(12,2),
  notes text,
  created_at timestamptz not null default now()
);
create table public.hm_prop_loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  prop_id uuid not null references public.hm_props(id) on delete cascade,
  bank text not null, amount numeric(14,2) not null, rate numeric(6,3), term_years int,
  monthly_payment numeric(12,2), start_date date, pay_day int check (pay_day between 1 and 31),
  fixed_until date,                   -- end of fixed/promo rate → refinance reminder
  balance numeric(14,2), balance_as_of date,
  account_no text, insurance text, notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.hm_prop_leases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  prop_id uuid not null references public.hm_props(id) on delete cascade,
  tenant_name text not null, tenant_phone text, tenant_line text,
  rent numeric(12,2) not null, deposit numeric(12,2), advance numeric(12,2),
  start_date date not null, end_date date, pay_day int check (pay_day between 1 and 31),
  agent text, agent_fee numeric(12,2),
  active boolean not null default true, notes text,
  created_at timestamptz not null default now()
);
create table public.hm_prop_tx (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  prop_id uuid not null references public.hm_props(id) on delete cascade,
  lease_id uuid references public.hm_prop_leases(id) on delete set null,
  kind text not null check (kind in ('in','out')),
  category text not null, amount numeric(12,2) not null check (amount > 0),
  tx_date date not null default current_date,
  for_month date,                     -- rent: which month it pays for (first day)
  note text,
  created_at timestamptz not null default now()
);
create table public.hm_prop_docs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  prop_id uuid not null references public.hm_props(id) on delete cascade,
  category text not null, title text not null,
  file_path text not null unique, file_name text, mime text, size_bytes bigint,
  doc_date date, created_at timestamptz not null default now()
);
create index on public.hm_props (user_id);
create index on public.hm_prop_loans (prop_id);
create index on public.hm_prop_leases (prop_id);
create index on public.hm_prop_tx (prop_id, tx_date);
create index on public.hm_prop_docs (prop_id);

do $$ declare t text; begin
  foreach t in array array['hm_props','hm_prop_loans','hm_prop_leases','hm_prop_tx','hm_prop_docs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_owner', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
-- child rows must point at the user's own property
create or replace function public.hm_prop_owned(p_prop uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.hm_props p where p.id = p_prop and p.user_id = auth.uid())
$$;
do $$ declare t text; begin
  foreach t in array array['hm_prop_loans','hm_prop_leases','hm_prop_tx','hm_prop_docs'] loop
    execute format('create policy %I on public.%I as restrictive for all using (public.hm_prop_owned(prop_id)) with check (public.hm_prop_owned(prop_id))', t || '_prop', t);
  end loop;
end $$;

-- private document storage: <user id>/<property id>/<file>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hm-docs', 'hm-docs', false, 20971520, array['application/pdf','image/jpeg','image/png','image/webp','image/heic','image/heif','image/gif'])
on conflict (id) do nothing;
create policy hm_docs_owner_select on storage.objects for select to authenticated using (bucket_id = 'hm-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy hm_docs_owner_insert on storage.objects for insert to authenticated with check (bucket_id = 'hm-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy hm_docs_owner_update on storage.objects for update to authenticated using (bucket_id = 'hm-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy hm_docs_owner_delete on storage.objects for delete to authenticated using (bucket_id = 'hm-docs' and (storage.foldername(name))[1] = auth.uid()::text);
