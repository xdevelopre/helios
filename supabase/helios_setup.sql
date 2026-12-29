-- HELIOS website backend — dedicated project only
-- Run once in Supabase SQL Editor. Do not run this in the Limochat or ZeroConfig projects.
-- Supabase JS client is pinned by the website to @supabase/supabase-js 2.121.0.
-- Current Supabase changelog checked 2026-12-29; no relevant Auth/Storage breaking change
-- affects this SQL design. Storage access is protected by RLS policies below.

create extension if not exists pgcrypto;

-- Admin identities are added manually by the project owner in Supabase Auth + this table.
create table if not exists public.helios_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.helios_site_settings (
  id smallint primary key default 1 check (id = 1),
  site_name text not null default 'HELIOS',
  tagline text not null default 'The Architecture of Light',
  hero_title text not null default '',
  hero_description text not null default '',
  announcement text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.helios_site_settings (id) values (1) on conflict (id) do nothing;

-- Images may either be uploaded to the private HELIOS media bucket (public read),
-- or referenced from an image file committed to the public HELIOS GitHub repository.
create table if not exists public.helios_desktop_screenshots (
  id uuid primary key default gen_random_uuid(),
  source_type text not null check (source_type in ('storage','repo')),
  object_path text,
  image_url text,
  alt_text text not null default 'HELIOS desktop',
  caption text not null default '',
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  constraint helios_image_source_valid check (
    (source_type = 'storage' and object_path is not null and image_url is null)
    or
    (source_type = 'repo' and object_path is null and image_url is not null and image_url ~ '^https://')
  )
);
create unique index if not exists helios_screenshots_object_path_unique
  on public.helios_desktop_screenshots(object_path) where object_path is not null;
create unique index if not exists helios_screenshots_image_url_unique
  on public.helios_desktop_screenshots(image_url) where image_url is not null;

-- Exactly one selected ISO is publicly exposed as the active download.
-- release_id is NULL when the owner supplied a direct HTTPS download URL.
create table if not exists public.helios_active_iso (
  id smallint primary key default 1 check (id = 1),
  release_id bigint,
  release_tag text not null,
  release_name text not null,
  asset_name text not null,
  download_url text not null,
  release_url text not null,
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  architecture text not null default 'x86_64',
  sha256 text not null default '' check (sha256 = '' or sha256 ~ '^[A-Fa-f0-9]{64}$'),
  cover_image_url text,
  release_notes text not null default '',
  published_at timestamptz,
  is_published boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint helios_iso_download_https check (download_url ~ '^https://'),
  constraint helios_release_https check (release_url ~ '^https://'),
  constraint helios_cover_https check (cover_image_url is null or cover_image_url ~ '^https://')
);

-- Privacy-preserving aggregate events: no IP address, email, cookies or user identifier.
create table if not exists public.helios_analytics_events (
  id bigint generated always as identity primary key,
  event_type text not null check (event_type in ('page_view','download_click')),
  page_path text not null default '/' check (char_length(page_path) between 1 and 300),
  release_tag text check (release_tag is null or char_length(release_tag) <= 80),
  created_at timestamptz not null default now()
);
create index if not exists helios_analytics_created_at_idx
  on public.helios_analytics_events(created_at desc);
create index if not exists helios_analytics_event_type_idx
  on public.helios_analytics_events(event_type, created_at desc);

-- Public submissions are write-only. Only authenticated HELIOS admins can read or update them.
create table if not exists public.helios_reports (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('bug','feedback','question','other')),
  subject text not null check (char_length(trim(subject)) between 3 and 120),
  message text not null check (char_length(trim(message)) between 10 and 4000),
  contact_email text check (contact_email is null or (char_length(contact_email) <= 254 and contact_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  status text not null default 'new' check (status in ('new','seen','in_progress','resolved','closed')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint helios_report_admin_note_length check (admin_note is null or char_length(admin_note) <= 2000)
);
create index if not exists helios_reports_status_created_idx
  on public.helios_reports(status, created_at desc);

-- Private audit trail for changes performed in the admin panel.
create table if not exists public.helios_admin_activity (
  id bigint generated always as identity primary key,
  actor_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (char_length(action) between 1 and 80),
  summary text not null default '' check (char_length(summary) <= 240),
  created_at timestamptz not null default now()
);
create index if not exists helios_admin_activity_created_idx
  on public.helios_admin_activity(created_at desc);

-- RLS: enable on every public-schema table.
alter table public.helios_admins enable row level security;
alter table public.helios_site_settings enable row level security;
alter table public.helios_desktop_screenshots enable row level security;
alter table public.helios_active_iso enable row level security;
alter table public.helios_analytics_events enable row level security;
alter table public.helios_reports enable row level security;
alter table public.helios_admin_activity enable row level security;

-- SECURITY INVOKER is deliberate: this helper does not bypass RLS.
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
revoke execute on function public.helios_is_admin() from anon;
grant execute on function public.helios_is_admin() to authenticated;

-- Public read access to published website content.
grant select on public.helios_site_settings to anon, authenticated;
grant select on public.helios_desktop_screenshots to anon, authenticated;
grant select on public.helios_active_iso to anon, authenticated;

-- Admin table privileges; policies below still restrict rows to HELIOS admins.
grant select on public.helios_admins to authenticated;
grant insert, update, delete on public.helios_site_settings to authenticated;
grant insert, update, delete on public.helios_desktop_screenshots to authenticated;
grant insert, update, delete on public.helios_active_iso to authenticated;

-- Analytics: public can insert only the allowed event types; only admins can read.
revoke insert on public.helios_analytics_events from anon, authenticated;
grant insert (event_type, page_path, release_tag) on public.helios_analytics_events to anon, authenticated;
grant select on public.helios_analytics_events to authenticated;

-- Reports: public can submit, but cannot read. Authenticated admins can read/update.
revoke insert on public.helios_reports from anon, authenticated;
grant insert (category, subject, message, contact_email) on public.helios_reports to anon, authenticated;
grant select, update on public.helios_reports to authenticated;

-- Audit: only an authenticated HELIOS admin can write/read.
grant insert, select on public.helios_admin_activity to authenticated;

-- Admin membership: each authenticated user can read only their own membership row.
drop policy if exists "HELIOS admins can read own admin row" on public.helios_admins;
create policy "HELIOS admins can read own admin row"
on public.helios_admins for select to authenticated
using ((select auth.uid()) = user_id);

-- Website settings.
drop policy if exists "Public can read HELIOS site settings" on public.helios_site_settings;
create policy "Public can read HELIOS site settings"
on public.helios_site_settings for select to anon, authenticated using (true);
drop policy if exists "HELIOS admins manage site settings" on public.helios_site_settings;
create policy "HELIOS admins manage site settings"
on public.helios_site_settings for all to authenticated
using (public.helios_is_admin()) with check (public.helios_is_admin());

-- Gallery: public sees only published items; admins can manage all items.
drop policy if exists "Public can read published HELIOS screenshots" on public.helios_desktop_screenshots;
create policy "Public can read published HELIOS screenshots"
on public.helios_desktop_screenshots for select to anon, authenticated
using (is_published = true);
drop policy if exists "HELIOS admins can read all screenshots" on public.helios_desktop_screenshots;
create policy "HELIOS admins can read all screenshots"
on public.helios_desktop_screenshots for select to authenticated
using (public.helios_is_admin());
drop policy if exists "HELIOS admins manage screenshots" on public.helios_desktop_screenshots;
create policy "HELIOS admins manage screenshots"
on public.helios_desktop_screenshots for all to authenticated
using (public.helios_is_admin()) with check (public.helios_is_admin());

-- Active ISO: public sees the published row only; admins see/manage the singleton row.
drop policy if exists "Public can read active HELIOS ISO" on public.helios_active_iso;
create policy "Public can read active HELIOS ISO"
on public.helios_active_iso for select to anon, authenticated
using (is_published = true);
drop policy if exists "HELIOS admins can read ISO configuration" on public.helios_active_iso;
create policy "HELIOS admins can read ISO configuration"
on public.helios_active_iso for select to authenticated
using (public.helios_is_admin());
drop policy if exists "HELIOS admins manage active ISO" on public.helios_active_iso;
create policy "HELIOS admins manage active ISO"
on public.helios_active_iso for all to authenticated
using (public.helios_is_admin()) with check (public.helios_is_admin());

-- Anonymous analytics writes have strict bounds. No public read/update/delete policy exists.
drop policy if exists "Public can submit HELIOS analytics events" on public.helios_analytics_events;
create policy "Public can submit HELIOS analytics events"
on public.helios_analytics_events for insert to anon, authenticated
with check (
  event_type in ('page_view','download_click')
  and char_length(page_path) between 1 and 300
  and (release_tag is null or char_length(release_tag) <= 80)
);
drop policy if exists "HELIOS admins read analytics" on public.helios_analytics_events;
create policy "HELIOS admins read analytics"
on public.helios_analytics_events for select to authenticated
using (public.helios_is_admin());

-- Public reports are write-only; clients cannot set an admin status or note.
drop policy if exists "Public can submit HELIOS reports" on public.helios_reports;
create policy "Public can submit HELIOS reports"
on public.helios_reports for insert to anon, authenticated
with check (
  status = 'new'
  and admin_note is null
  and char_length(trim(subject)) between 3 and 120
  and char_length(trim(message)) between 10 and 4000
);
drop policy if exists "HELIOS admins read reports" on public.helios_reports;
create policy "HELIOS admins read reports"
on public.helios_reports for select to authenticated
using (public.helios_is_admin());
drop policy if exists "HELIOS admins update reports" on public.helios_reports;
create policy "HELIOS admins update reports"
on public.helios_reports for update to authenticated
using (public.helios_is_admin())
with check (public.helios_is_admin());

-- Activity records: only admins may insert entries for their own user ID or read the log.
drop policy if exists "HELIOS admins write activity" on public.helios_admin_activity;
create policy "HELIOS admins write activity"
on public.helios_admin_activity for insert to authenticated
with check (public.helios_is_admin() and actor_id = (select auth.uid()));
drop policy if exists "HELIOS admins read activity" on public.helios_admin_activity;
create policy "HELIOS admins read activity"
on public.helios_admin_activity for select to authenticated
using (public.helios_is_admin());

-- Storage bucket: public image reads; only authenticated HELIOS admins can write/delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('helios-media','helios-media',true,8388608,array['image/jpeg','image/png','image/webp'])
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

-- ADMIN BOOTSTRAP (run only after creating the owner in Supabase Auth > Users):
-- insert into public.helios_admins (user_id)
-- select id from auth.users where lower(email) = lower('OWNER_EMAIL_HERE')
-- on conflict (user_id) do nothing;
