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
