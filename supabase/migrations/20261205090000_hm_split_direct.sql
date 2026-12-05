-- "ต่างคนต่างจ่าย": paid_by NULL means nobody fronted the money; each member pays
-- their own share directly (e.g. into a shared account) and ticks it off themselves.
alter table public.hm_expenses alter column paid_by drop not null;

create or replace function public.hm_set_own_share(p_share uuid, p_paid boolean default true)
returns void language plpgsql security definer set search_path to '' as $$
begin
  update public.hm_expense_shares s
     set status = case when p_paid then 'paid' else 'unpaid' end,
         confirmed_at = case when p_paid then now() else null end
    from public.hm_expenses e
   where s.id = p_share and e.id = s.expense_id and e.paid_by is null
     and s.user_id = auth.uid() and public.hm_is_member(s.house_id);
  if not found then raise exception 'ทำรายการไม่ได้'; end if;
end $$;
revoke all on function public.hm_set_own_share(uuid, boolean) from public, anon;
grant execute on function public.hm_set_own_share(uuid, boolean) to authenticated;
