-- HELIOS website backend
-- Run once in Supabase SQL Editor after creating the dedicated HELIOS project.
-- Do not run this in the Limochat or ZeroConfig projects.

create extension if not exists pgcrypto;

create table if not exists public.helios_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.helios_site_settings (
  id smallint primary key default 1 check (id = 1),
  site_name text not null default 'HELIOS',
  tagline text not null default 'The Architecture of Light',
  hero_title text not null default 'A clearer space to create.',
  hero_description text not null default 'A desktop experience shaped around focus, clarity and control.',
  announcement text not null default '',
  updated_at timestamptz not null default now()
);

insert into public.helios_site_settings (id)
values (1)
on conflict (id) do nothing;

create table if not exists public.helios_desktop_screenshots (
  id uuid primary key default gen_random_uuid(),
  object_path text not null unique,
  alt_text text not null default 'HELIOS desktop',
  caption text not null default '',
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.helios_active_iso (
  id smallint primary key default 1 check (id = 1),
  release_id bigint not null,
  release_tag text not null,
  release_name text not null,
  asset_name text not null,
  download_url text not null,
  release_url text not null,
  size_bytes bigint not null default 0,
  architecture text not null default 'x86_64',
  sha256 text not null default '',
  release_notes text not null default '',
  published_at timestamptz,
  is_published boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint helios_iso_download_https check (download_url ~ '^https://'),
  constraint helios_release_https check (release_url ~ '^https://')
);

alter table public.helios_admins enable row level security;
alter table public.helios_site_settings enable row level security;
alter table public.helios_desktop_screenshots enable row level security;
alter table public.helios_active_iso enable row level security;

create or replace function public.helios_is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.helios_admins a
    where a.user_id = (select auth.uid())
  );
$$;

grant usage on schema public to anon, authenticated;
grant select on public.helios_site_settings to anon, authenticated;
grant select on public.helios_desktop_screenshots to anon, authenticated;
grant select on public.helios_active_iso to anon, authenticated;
grant select on public.helios_admins to authenticated;
grant insert, update, delete on public.helios_site_settings to authenticated;
grant insert, update, delete on public.helios_desktop_screenshots to authenticated;
grant insert, update, delete on public.helios_active_iso to authenticated;
grant execute on function public.helios_is_admin() to anon, authenticated;

drop policy if exists "HELIOS admins can read own admin row" on public.helios_admins;
create policy "HELIOS admins can read own admin row"
on public.helios_admins for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Public can read HELIOS site settings" on public.helios_site_settings;
create policy "Public can read HELIOS site settings"
on public.helios_site_settings for select to anon, authenticated
using (true);

drop policy if exists "HELIOS admins manage site settings" on public.helios_site_settings;
create policy "HELIOS admins manage site settings"
on public.helios_site_settings for all to authenticated
using (public.helios_is_admin())
with check (public.helios_is_admin());

drop policy if exists "Public can read published HELIOS screenshots" on public.helios_desktop_screenshots;
create policy "Public can read published HELIOS screenshots"
on public.helios_desktop_screenshots for select to anon, authenticated
using (is_published = true);

drop policy if exists "HELIOS admins manage screenshots" on public.helios_desktop_screenshots;
create policy "HELIOS admins manage screenshots"
on public.helios_desktop_screenshots for all to authenticated
using (public.helios_is_admin())
with check (public.helios_is_admin());

drop policy if exists "Public can read active HELIOS ISO" on public.helios_active_iso;
create policy "Public can read active HELIOS ISO"
on public.helios_active_iso for select to anon, authenticated
using (is_published = true);

drop policy if exists "HELIOS admins manage active ISO" on public.helios_active_iso;
create policy "HELIOS admins manage active ISO"
on public.helios_active_iso for all to authenticated
using (public.helios_is_admin())
with check (public.helios_is_admin());

-- A public image bucket. Upload/update/delete are restricted to authenticated HELIOS admins.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'helios-media',
  'helios-media',
  true,
  8388608,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view HELIOS media" on storage.objects;
create policy "Public can view HELIOS media"
on storage.objects for select to anon, authenticated
using (bucket_id = 'helios-media');

drop policy if exists "HELIOS admins upload media" on storage.objects;
create policy "HELIOS admins upload media"
on storage.objects for insert to authenticated
with check (bucket_id = 'helios-media' and public.helios_is_admin());

drop policy if exists "HELIOS admins update media" on storage.objects;
create policy "HELIOS admins update media"
on storage.objects for update to authenticated
using (bucket_id = 'helios-media' and public.helios_is_admin())
with check (bucket_id = 'helios-media' and public.helios_is_admin());

drop policy if exists "HELIOS admins delete media" on storage.objects;
create policy "HELIOS admins delete media"
on storage.objects for delete to authenticated
using (bucket_id = 'helios-media' and public.helios_is_admin());

-- ADMIN BOOTSTRAP:
-- 1) Create the owner account in Supabase Dashboard > Authentication > Users.
-- 2) Replace the email below and run this statement separately.
-- Never create an admin by trusting user_metadata or a browser-side role flag.
-- insert into public.helios_admins (user_id)
-- select id from auth.users where lower(email) = lower('OWNER_EMAIL_HERE')
-- on conflict (user_id) do nothing;
