alter table public.hm_pets add column if not exists photo_path text;
-- pet profile photos, shared with the house: <house id>/<pet id>/<file>  (images are compressed in the browser, ≤2MB here)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hm-pets', 'hm-pets', false, 2097152, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;
create or replace function public.hm_member_of_path(p_name text) returns boolean
language sql stable security definer set search_path to '' as $$
  select case when (storage.foldername(p_name))[1] ~ '^[0-9a-f-]{36}$'
    then public.hm_is_member(((storage.foldername(p_name))[1])::uuid) else false end
$$;
create policy hm_pets_photo_select on storage.objects for select to authenticated using (bucket_id = 'hm-pets' and public.hm_member_of_path(name));
create policy hm_pets_photo_insert on storage.objects for insert to authenticated with check (bucket_id = 'hm-pets' and public.hm_member_of_path(name));
create policy hm_pets_photo_update on storage.objects for update to authenticated using (bucket_id = 'hm-pets' and public.hm_member_of_path(name));
create policy hm_pets_photo_delete on storage.objects for delete to authenticated using (bucket_id = 'hm-pets' and public.hm_member_of_path(name));
