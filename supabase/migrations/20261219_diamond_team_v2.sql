-- =====================================================================
-- Property Management by Diamond Team — v2 migration
-- Run once in Supabase Dashboard → SQL Editor (safe to re-run).
--
-- Uses the existing team_profiles table and RPC lubuk_complete_password_change. Existing rows are never changed.
-- Creates ONLY IF MISSING: team_profiles.position column, team_reminders, team_notepad, team_clients,
-- marketing_tracker_activities, private bucket client-documents.
-- New: properties (shared inventory, previously browser-only), subsale_reports, team_diary,
-- listing_visitor_events, property_changes, storage bucket property-photos.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- helper functions ----------
create or replace function public.dt_is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_profiles where id = auth.uid() and is_active);
$$;
create or replace function public.dt_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_profiles where id = auth.uid() and role = 'Admin' and is_active);
$$;
grant execute on function public.dt_is_member() to anon, authenticated;
grant execute on function public.dt_is_admin()  to anon, authenticated;

-- ---------- tables the app needs: created only if they do not exist yet ----------
alter table public.team_profiles add column if not exists position text;

create table if not exists public.team_reminders (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reminder_type text not null,
  payload       jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);

create table if not exists public.team_notepad (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title      text not null default '',
  content    text,
  note_date  date,
  note_type  text not null default 'note',
  checklist  jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.team_notepad enable row level security;
drop policy if exists "dt notepad own" on public.team_notepad;
create policy "dt notepad own" on public.team_notepad for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.team_clients (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_name   text not null,
  category      text not null default 'Potential Client',
  phone         text,
  full_address  text,
  notes         text,
  document_path text,
  document_name text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.team_clients enable row level security;
drop policy if exists "dt clients own" on public.team_clients;
create policy "dt clients own" on public.team_clients for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.marketing_tracker_activities (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  agent          text,
  platform       text not null,
  property_id    text,
  property_title text,
  location       text,
  shared_at      timestamptz not null default now()
);
alter table public.marketing_tracker_activities enable row level security;
drop policy if exists "dt marketing read own or admin" on public.marketing_tracker_activities;
create policy "dt marketing read own or admin" on public.marketing_tracker_activities for select to authenticated
  using (user_id = auth.uid() or public.dt_is_admin());
drop policy if exists "dt marketing insert own" on public.marketing_tracker_activities;
create policy "dt marketing insert own" on public.marketing_tracker_activities for insert to authenticated
  with check (user_id = auth.uid() and public.dt_is_member());

-- Signed-in members need table access (RLS above/below still limits them to their own rows).
alter table public.team_reminders enable row level security;
grant select, insert, update, delete on public.team_reminders to authenticated;
grant select, insert, update, delete on public.team_notepad   to authenticated;
grant select, insert, update, delete on public.team_clients   to authenticated;
grant select, insert on public.marketing_tracker_activities   to authenticated;

-- Private client documents: each agent can only reach files under their own folder.
insert into storage.buckets (id, name, public) values ('client-documents', 'client-documents', false)
on conflict (id) do nothing;
drop policy if exists "dt client docs own" on storage.objects;
create policy "dt client docs own" on storage.objects for all to authenticated
  using (bucket_id = 'client-documents' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'client-documents' and (storage.foldername(name))[1] = auth.uid()::text);

create or replace function public.dt_touch() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- properties (Property Inventory + Property Inventory Listing) ----------
create table if not exists public.properties (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid default auth.uid() references auth.users(id) on delete set null,
  agent_name        text,
  agent_phone       text,
  title             text not null,
  location          text not null,
  address           text not null,
  address_key       text not null unique,
  price             numeric(14,2) not null check (price > 0),
  category          text not null default 'Subsale' check (category in ('Subsale','Rental')),
  type              text,
  tenure            text,
  lot               text,
  beds              int,
  baths             int,
  carparks          int,
  size              numeric,
  built_year        int,
  furnishing        text,
  headline          text,
  description       text,
  status            text not null default 'Available' check (status in ('Available','Booked','Sold','Rented')),
  photos            text[] not null default '{}',
  photo_paths       text[] not null default '{}',
  photo_hashes      text[] not null default '{}',
  cover_index       int not null default 0,
  status_changed_at timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
drop trigger if exists dt_properties_touch on public.properties;
create trigger dt_properties_touch before update on public.properties for each row execute function public.dt_touch();
alter table public.properties enable row level security;

-- Listing owner is always the signed-in user; the name/phone are copied from team_profiles on the server.
create or replace function public.dt_property_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := coalesce(auth.uid(), new.user_id);
    select full_name, phone into new.agent_name, new.agent_phone from public.team_profiles where id = new.user_id;
  else
    new.user_id := old.user_id; new.agent_name := old.agent_name; new.agent_phone := old.agent_phone; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists dt_properties_owner on public.properties;
create trigger dt_properties_owner before insert or update on public.properties for each row execute function public.dt_property_owner();

-- Policies. Reading listings is done through the view below (members) or public columns (visitors).
drop policy if exists "dt properties member read" on public.properties;
create policy "dt properties member read" on public.properties for select to authenticated using (public.dt_is_member());
drop policy if exists "dt properties public read" on public.properties;
create policy "dt properties public read" on public.properties for select to anon using (true);
drop policy if exists "dt properties insert own" on public.properties;
create policy "dt properties insert own" on public.properties for insert to authenticated
  with check (user_id = auth.uid() and public.dt_is_member());
drop policy if exists "dt properties update own or admin" on public.properties;
create policy "dt properties update own or admin" on public.properties for update to authenticated
  using (user_id = auth.uid() or public.dt_is_admin()) with check (user_id = auth.uid() or public.dt_is_admin());
drop policy if exists "dt properties delete own or admin" on public.properties;
create policy "dt properties delete own or admin" on public.properties for delete to authenticated
  using (user_id = auth.uid() or public.dt_is_admin());

-- OWNER PRIVACY: nobody except Admin can read who registered a listing.
-- Visitors and agents can never select user_id / agent_name / agent_phone from the table directly.
revoke all on public.properties from anon, authenticated;
grant select (id, title, location, address, price, category, type, tenure, lot, beds, baths, carparks, size,
              built_year, furnishing, headline, description, status, photos, cover_index,
              status_changed_at, created_at, updated_at) on public.properties to anon;
grant select (id, title, location, address, price, category, type, tenure, lot, beds, baths, carparks, size,
              built_year, furnishing, headline, description, status, photos, cover_index,
              status_changed_at, created_at, updated_at, address_key, photo_paths, photo_hashes) on public.properties to authenticated;
grant insert (id, title, location, address, address_key, price, category, type, tenure, lot, beds, baths, carparks, size,
              built_year, furnishing, headline, description, status, photos, photo_paths, photo_hashes, cover_index,
              status_changed_at) on public.properties to authenticated;
grant update (title, location, address, address_key, price, category, type, tenure, lot, beds, baths, carparks, size,
              built_year, furnishing, headline, description, status, photos, photo_paths, photo_hashes, cover_index,
              status_changed_at) on public.properties to authenticated;
grant delete on public.properties to authenticated;

-- What signed-in members read: every listing, "is_mine" for the agent's own stock,
-- and the original owner's name/phone ONLY when the reader is Admin / Senior Manager.
drop view if exists public.properties_app;
create view public.properties_app with (security_barrier = true) as
  select p.id, p.title, p.location, p.address, p.price, p.category, p.type, p.tenure, p.lot, p.beds, p.baths, p.carparks,
         p.size, p.built_year, p.furnishing, p.headline, p.description, p.status, p.photos, p.cover_index,
         p.status_changed_at, p.created_at, p.updated_at, p.address_key, p.photo_paths, p.photo_hashes,
         (p.user_id = auth.uid()) as is_mine,
         case when public.dt_is_admin() then p.agent_name end as owner_name,
         case when public.dt_is_admin() then p.agent_phone end as owner_phone
  from public.properties p
  where public.dt_is_member();
revoke all on public.properties_app from anon, authenticated;
grant select on public.properties_app to authenticated;

-- Live updates: a tiny change feed (property id only) so realtime never carries owner details.
create table if not exists public.property_changes (
  id          bigint generated always as identity primary key,
  property_id uuid not null,
  op          text not null,
  changed_at  timestamptz not null default now()
);
alter table public.property_changes enable row level security;
drop policy if exists "dt property changes read" on public.property_changes;
create policy "dt property changes read" on public.property_changes for select to anon, authenticated using (true);
revoke all on public.property_changes from anon, authenticated;
grant select on public.property_changes to anon, authenticated;

create or replace function public.dt_property_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.property_changes(property_id, op) values (coalesce(new.id, old.id), tg_op);
  delete from public.property_changes where changed_at < now() - interval '2 days';
  return null;
end $$;
drop trigger if exists dt_properties_changed on public.properties;
create trigger dt_properties_changed after insert or update or delete on public.properties for each row execute function public.dt_property_changed();

do $$ begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'properties') then
    alter publication supabase_realtime drop table public.properties;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'property_changes') then
    alter publication supabase_realtime add table public.property_changes;
  end if;
end $$;

-- ---------- property photos bucket (public read) ----------
-- Photos are stored as <property id>/<file>.jpg, so the URL does not reveal who uploaded them.
insert into storage.buckets (id, name, public) values ('property-photos', 'property-photos', true)
on conflict (id) do update set public = true;

create or replace function public.dt_can_write_listing_folder(folder text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.dt_is_member() and (
    folder = auth.uid()::text
    or public.dt_is_admin()
    or not exists (select 1 from public.properties p where p.id::text = folder and p.user_id <> auth.uid())
  );
$$;
drop policy if exists "dt photos insert own folder" on storage.objects;
create policy "dt photos insert own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'property-photos' and public.dt_can_write_listing_folder((storage.foldername(name))[1]));
drop policy if exists "dt photos delete own or admin" on storage.objects;
create policy "dt photos delete own or admin" on storage.objects for delete to authenticated
  using (bucket_id = 'property-photos' and public.dt_can_write_listing_folder((storage.foldername(name))[1]));

-- ---------- subsale_reports ----------
create table if not exists public.subsale_reports (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  agent_name     text,
  address        text not null,
  commission     numeric(14,2) not null default 0,
  date_sold      date,
  date_approved  date,
  date_disbursed date,
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
drop trigger if exists dt_subsale_touch on public.subsale_reports;
create trigger dt_subsale_touch before update on public.subsale_reports for each row execute function public.dt_touch();
alter table public.subsale_reports enable row level security;
drop policy if exists "dt subsale read own or admin" on public.subsale_reports;
create policy "dt subsale read own or admin" on public.subsale_reports for select to authenticated using (user_id = auth.uid() or public.dt_is_admin());
drop policy if exists "dt subsale insert own" on public.subsale_reports;
create policy "dt subsale insert own" on public.subsale_reports for insert to authenticated with check (user_id = auth.uid() and public.dt_is_member());
drop policy if exists "dt subsale update own" on public.subsale_reports;
create policy "dt subsale update own" on public.subsale_reports for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "dt subsale delete own or admin" on public.subsale_reports;
create policy "dt subsale delete own or admin" on public.subsale_reports for delete to authenticated using (user_id = auth.uid() or public.dt_is_admin());
grant select, insert, update, delete on public.subsale_reports to authenticated;

-- ---------- team_diary (private, per account — same as original) ----------
create table if not exists public.team_diary (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry_type  text not null default 'Daily Note',
  entry_date  date not null,
  entry_time  time not null,
  title       text not null,
  location    text,
  person      text,
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
drop trigger if exists dt_diary_touch on public.team_diary;
create trigger dt_diary_touch before update on public.team_diary for each row execute function public.dt_touch();
alter table public.team_diary enable row level security;
drop policy if exists "dt diary own" on public.team_diary;
create policy "dt diary own" on public.team_diary for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.team_diary to authenticated;

-- ---------- listing_visitor_events (admin-only analytics) ----------
create table if not exists public.listing_visitor_events (
  id           uuid primary key default gen_random_uuid(),
  visitor_id   text,
  property_id  uuid,
  property     text,
  location     text,
  event_type   text not null check (event_type in ('listing_view','whatsapp_click')),
  sharing_agent text,
  created_at   timestamptz not null default now()
);
alter table public.listing_visitor_events enable row level security;
drop policy if exists "dt visitor insert" on public.listing_visitor_events;
create policy "dt visitor insert" on public.listing_visitor_events for insert to anon, authenticated with check (true);
drop policy if exists "dt visitor admin read" on public.listing_visitor_events;
create policy "dt visitor admin read" on public.listing_visitor_events for select to authenticated using (public.dt_is_admin());
grant insert on public.listing_visitor_events to anon, authenticated;
grant select on public.listing_visitor_events to authenticated;

-- ---------- team_reminders: owner may update (acknowledge) and delete own reminders ----------
do $$ begin
  if to_regclass('public.team_reminders') is not null then
    execute 'alter table public.team_reminders enable row level security';
    execute 'drop policy if exists "dt reminders select own" on public.team_reminders';
    execute 'create policy "dt reminders select own" on public.team_reminders for select to authenticated using (user_id = auth.uid())';
    execute 'drop policy if exists "dt reminders insert own" on public.team_reminders';
    execute 'create policy "dt reminders insert own" on public.team_reminders for insert to authenticated with check (user_id = auth.uid())';
    execute 'drop policy if exists "dt reminders update own" on public.team_reminders';
    execute 'create policy "dt reminders update own" on public.team_reminders for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())';
    execute 'drop policy if exists "dt reminders delete own" on public.team_reminders';
    execute 'create policy "dt reminders delete own" on public.team_reminders for delete to authenticated using (user_id = auth.uid())';
  end if;
end $$;
