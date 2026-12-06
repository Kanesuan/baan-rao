-- Private calendar subscription links (iPhone / Google Calendar).
-- Each member gets a long random token per house; the hm-calendar edge function serves an .ics feed for it.
create table if not exists public.hm_cal_tokens (
  house_id uuid not null references public.hm_houses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now(),
  primary key (house_id, user_id)
);
alter table public.hm_cal_tokens enable row level security;
-- no policies: only the RPCs below (security definer) and the service role touch it

create or replace function public.hm_cal_token(p_house uuid, p_reset boolean default false)
returns text language plpgsql security definer set search_path to '' as $$
declare t text;
begin
  if not public.hm_is_member(p_house) then raise exception 'ไม่ใช่สมาชิกบ้านนี้'; end if;
  if p_reset then delete from public.hm_cal_tokens where house_id = p_house and user_id = auth.uid(); end if;
  select token into t from public.hm_cal_tokens where house_id = p_house and user_id = auth.uid();
  if t is null then
    t := encode(extensions.gen_random_bytes(24), 'hex');
    insert into public.hm_cal_tokens(house_id, user_id, token) values (p_house, auth.uid(), t);
  end if;
  return t;
end $$;
revoke all on function public.hm_cal_token(uuid, boolean) from public, anon;
grant execute on function public.hm_cal_token(uuid, boolean) to authenticated;
