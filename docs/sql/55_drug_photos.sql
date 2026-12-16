-- =============================================================================
-- RemedacareHMS - DRUG PACK PHOTOS
-- Generated from supabase/migrations/20270103000000_drug_photos.sql - do not edit by hand.
-- Paste the whole file into SQL Editor, Run. The result must say OK.
-- One transaction: if anything fails, nothing changes. Safe to run again.
-- =============================================================================

begin;

do $$ begin
  if to_regclass('public.hospital_users') is null or to_regclass('public.pharmacy_inventory') is null then
    raise exception 'This is not the RemedacareHMS database. Nothing was changed.';
  end if;
end $$;
-- Drug pack photos: the storage folder the Inventory screen uploads to, and the shared photo library it searches.
-- Photos of medicine packs only (public links, no patient data). Hospital members may add photos, not change or delete them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('drug-images', 'drug-images', true, 2097152, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "hmis drug images public read" on storage.objects;
drop policy if exists "hmis drug images authenticated upload" on storage.objects;
drop policy if exists "hmis drug images authenticated update" on storage.objects;
drop policy if exists drug_images_read on storage.objects;
drop policy if exists drug_images_insert on storage.objects;
create policy drug_images_read on storage.objects for select to authenticated using (bucket_id = 'drug-images');
create policy drug_images_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'drug-images'
  and exists (select 1 from public.hospital_users hu where hu.user_id = auth.uid() and hu.active is distinct from false));

create table if not exists public.drug_image_library (
  id uuid primary key default gen_random_uuid(),
  generic_name text not null,
  brand_hint text,
  drug_class text,
  image_url text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists drug_image_library_generic_name_idx on public.drug_image_library (lower(generic_name));
alter table public.drug_image_library enable row level security;
drop policy if exists "hmis drug image library public read" on public.drug_image_library;
drop policy if exists "hmis drug image library staff insert" on public.drug_image_library;
drop policy if exists "hmis drug image library staff update" on public.drug_image_library;
drop policy if exists drug_image_library_read on public.drug_image_library;
create policy drug_image_library_read on public.drug_image_library for select to authenticated using (true);
revoke all on public.drug_image_library from anon, authenticated;
grant select on public.drug_image_library to authenticated;

commit;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------- self-test: adds a photo record as a real admin, then undoes it
do $$
declare u uuid; msg text;
begin
  select user_id into u from public.hospital_users
   where active is distinct from false and lower(role::text) = 'admin' order by is_primary desc nulls last limit 1;
  if u is null then
    msg := 'No admin user found to test with';
  else
    begin
      perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
      perform set_config('request.jwt.claim.sub', u::text, true);
      set local role authenticated;
      insert into storage.objects (bucket_id, name) values ('drug-images', 'zz-self-test-' || gen_random_uuid() || '.webp');
      raise exception using errcode = 'P0777', message = 'undo';
    exception
      when sqlstate 'P0777' then msg := 'OK - you can upload drug photos now';
      when others then msg := 'PROBLEM: ' || sqlerrm;
    end;
  end if;
  perform set_config('remedacare.photo_check', msg, false);
end $$;
select current_setting('remedacare.photo_check') as result;
