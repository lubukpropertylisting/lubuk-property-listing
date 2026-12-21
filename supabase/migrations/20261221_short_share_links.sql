-- Short share links: www.lubukpropertylisting.com/s/<code>
-- A code stands for (sharing agent, listing). Opening it shows the listing with the SHARING agent's
-- name and WhatsApp (never the listing owner). Safe to run more than once.

create table if not exists public.share_links (
  code       text primary key check (code ~ '^[A-Za-z0-9]{6,12}$'),
  agent_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  listing_id uuid references public.properties(id) on delete cascade,   -- null = whole inventory link
  created_at timestamptz not null default now()
);
create index if not exists share_links_agent_idx on public.share_links (agent_id);

alter table public.share_links enable row level security;
revoke all on public.share_links from anon;
grant select, insert on public.share_links to authenticated;

drop policy if exists share_links_select_own on public.share_links;
create policy share_links_select_own on public.share_links
  for select to authenticated using (agent_id = auth.uid());

drop policy if exists share_links_insert_own on public.share_links;
create policy share_links_insert_own on public.share_links
  for insert to authenticated with check (agent_id = auth.uid() and public.dt_is_member());

-- Resolve a code for visitors: only the sharing agent's public contact (name + WhatsApp) and the listing id.
create or replace function public.dt_resolve_share(p_code text)
returns table (listing_id uuid, agent_id uuid, agent_name text, agent_phone text)
language sql stable security definer set search_path = public as $$
  select s.listing_id, s.agent_id, tp.full_name, tp.phone
  from public.share_links s
  join public.team_profiles tp on tp.id = s.agent_id and tp.is_active
  where s.code = p_code;
$$;
revoke all on function public.dt_resolve_share(text) from public;
grant execute on function public.dt_resolve_share(text) to anon, authenticated;

select 'share_links ready' as status;
