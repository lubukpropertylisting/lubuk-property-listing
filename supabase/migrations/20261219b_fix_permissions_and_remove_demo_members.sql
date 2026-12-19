-- =====================================================================
-- Diamond Team v2 — fix 1
-- Run once in Supabase Dashboard → SQL Editor.
--
-- PART 1: give signed-in members access to tables that existed before v2
--         (fixes "permission denied for table team_clients / team_reminders").
--         Row Level Security still limits every member to their OWN rows.
-- PART 2: delete all demo team members. Every Admin account is kept.
-- =====================================================================

-- ---------- PART 1: table access ----------
grant select, insert, update, delete on public.team_reminders               to authenticated;
grant select, insert, update, delete on public.team_notepad                 to authenticated;
grant select, insert, update, delete on public.team_clients                 to authenticated;
grant select, insert                 on public.marketing_tracker_activities to authenticated;

alter table public.team_reminders               enable row level security;
alter table public.team_notepad                 enable row level security;
alter table public.team_clients                 enable row level security;
alter table public.marketing_tracker_activities enable row level security;

-- ---------- PART 2: remove demo members (keeps every Admin) ----------
do $$
declare
  t record;
  victims uuid[];
begin
  if not exists (select 1 from public.team_profiles where role = 'Admin' and is_active) then
    raise exception 'No active Admin account found, so nothing was deleted.';
  end if;

  select coalesce(array_agg(id), '{}') into victims from public.team_profiles where role is distinct from 'Admin';

  -- remove the demo members' rows from every public table that has a user_id column
  for t in
    select c.table_name from information_schema.columns c
    join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name
    where c.table_schema = 'public' and c.column_name = 'user_id' and tb.table_type = 'BASE TABLE'
  loop
    execute format('delete from public.%I where user_id = any($1)', t.table_name) using victims;
  end loop;

  delete from public.team_profiles where id = any(victims);
  delete from auth.users where id = any(victims);

  raise notice 'Deleted % demo member(s).', coalesce(array_length(victims, 1), 0);
end $$;

-- Remaining team members (should show Admin only):
select full_name, role, is_active from public.team_profiles order by full_name;
