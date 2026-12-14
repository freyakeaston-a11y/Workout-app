-- Workouts tracked on Oura / Apple Watch (via athletedata), and share-by-link for workout plans.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
create table if not exists public.device_workouts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  activity text,
  kcal int,
  avg_hr int,
  max_hr int,
  source text,
  updated_at timestamptz not null default now(),
  primary key (user_id, started_at)
);
alter table public.device_workouts enable row level security;
drop policy if exists "own device workouts" on public.device_workouts;
create policy "own device workouts" on public.device_workouts for select to authenticated using (user_id = auth.uid());
grant select on public.device_workouts to authenticated;
grant all on public.device_workouts to service_role;

-- A share with no recipient is a link anyone signed in can open.
alter table public.template_shares alter column to_user drop not null;
