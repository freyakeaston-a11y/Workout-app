-- Pulse 0009: Apple Calendar (read from shared links) and "Time to self" slots you can subscribe to.
-- Safe to run more than once. Supabase: SQL Editor -> New query -> paste -> Run.

-- Calendar settings live in their own table that only you can read: profiles are readable by
-- everyone signed in, and a shared calendar link would let anyone holding it read that calendar.
create table if not exists public.calendar_config (
  user_id uuid primary key references public.profiles(id) on delete cascade default auth.uid(),
  -- [{ "url": "...", "label": "Home", "kind": "auto" | "social" | "travel" | "work" | "other" }]
  links jsonb not null default '[]'::jsonb,
  -- Thresholds and keywords for the slot planner (defaults live in the app; only changed values are stored).
  settings jsonb not null default '{}'::jsonb,
  -- Secret part of the subscribe link for the "Time to self" calendar. Reset it to stop old links working.
  token uuid not null unique default gen_random_uuid(),
  synced_at timestamptz,
  error text,
  updated_at timestamptz not null default now()
);
alter table public.calendar_config enable row level security;
drop policy if exists "manage own calendar config" on public.calendar_config;
create policy "manage own calendar config" on public.calendar_config for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Events read from the linked calendars, refreshed on each sync (yesterday to 9 weeks ahead).
create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  title text not null default '',
  kind text not null default 'other' check (kind in ('social', 'travel', 'work', 'other')),
  all_day boolean not null default false,
  start_at timestamptz not null,
  end_at timestamptz not null,
  -- For all-day events: the local dates they cover (end exclusive).
  start_day date,
  end_day date,
  source smallint not null default 0
);
create index if not exists calendar_events_user_start on public.calendar_events (user_id, start_at);
alter table public.calendar_events enable row level security;
drop policy if exists "manage own calendar events" on public.calendar_events;
create policy "manage own calendar events" on public.calendar_events for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Calendar events are private to you (titles can say a lot), even for people who see your plans.

-- Slots you dismissed or kept, so the planner respects them.
create table if not exists public.self_slots (
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  start_at timestamptz not null,
  status text not null check (status in ('kept', 'dismissed')),
  primary key (user_id, start_at)
);
alter table public.self_slots enable row level security;
drop policy if exists "manage own self slots" on public.self_slots;
create policy "manage own self slots" on public.self_slots for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.calendar_config, public.calendar_events, public.self_slots to authenticated;
grant all on public.calendar_config, public.calendar_events, public.self_slots to service_role;
