-- Maintenance tasks belong to an asset (one thing = one record), and income gets a pay day.
alter table public.hm_items add column asset_id uuid references public.hm_assets(id) on delete cascade;
create index hm_items_asset_idx on public.hm_items (asset_id);
alter table public.hm_assets add column notes text;

-- every existing maintenance item becomes (or is attached to) an asset
do $$
declare r record; a uuid;
begin
  for r in select * from public.hm_items where module = 'maint' and asset_id is null loop
    select id into a from public.hm_assets where house_id = r.house_id and lower(trim(name)) = lower(trim(r.title)) limit 1;
    if a is null then
      insert into public.hm_assets (house_id, name, category, room)
        values (r.house_id, r.title, 'ระบบในบ้าน', r.location) returning id into a;
    end if;
    update public.hm_items set asset_id = a where id = r.id;
  end loop;
end $$;

alter table public.hm_cf_items add column pay_day int check (pay_day between 1 and 31);
