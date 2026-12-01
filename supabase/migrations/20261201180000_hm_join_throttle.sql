-- Throttle wrong join codes: at most 5 failed attempts per user per 15 minutes.
create table public.hm_join_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);
create index hm_join_attempts_idx on public.hm_join_attempts (user_id, at);
alter table public.hm_join_attempts enable row level security;
revoke all on public.hm_join_attempts from anon, authenticated;

create or replace function public.hm_join_house(p_name text, p_code text, p_display_name text default '')
returns table (house_id uuid, status text) language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if (select count(*) from public.hm_join_attempts a where a.user_id = auth.uid() and a.at > now() - interval '15 minutes') >= 5 then
    raise exception 'ใส่รหัสผิดหลายครั้งเกินไป ลองใหม่ในอีก 15 นาที';
  end if;
  select h.id, h.require_approval into r from public.hm_houses h
    where lower(h.name) = lower(trim(p_name)) and h.join_code_hash = extensions.crypt(p_code, h.join_code_hash)
    limit 1;
  if r.id is null then
    insert into public.hm_join_attempts (user_id) values (auth.uid());
    return;  -- empty result = wrong name or code (no exception, so the attempt is kept)
  end if;
  insert into public.hm_members (house_id, user_id, role, status, display_name)
    values (r.id, auth.uid(), 'member', case when r.require_approval then 'pending' else 'active' end,
            coalesce(nullif(trim(p_display_name), ''), 'สมาชิก'))
    on conflict on constraint hm_members_pkey do nothing;
  return query select m.house_id, m.status from public.hm_members m where m.house_id = r.id and m.user_id = auth.uid();
end $$;
revoke execute on function public.hm_join_house(text,text,text) from public, anon;
grant execute on function public.hm_join_house(text,text,text) to authenticated;
