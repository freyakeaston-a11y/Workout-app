-- Pulse 0008: daily check-in, inputs/outputs, week modes, goals, life reminders, warnings, insights.
-- Safe to run more than once. Supabase: SQL Editor -> New query -> paste -> Run.

-- Optional features: each is off until switched on in Settings.
-- Keys: checkin, warnings, stats, goals, reminders
alter table public.profiles add column if not exists features jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists input_options text[] not null default '{"Spoke to a loved one","An hour in silence","Time outside","Read a book","No phone in bed","Meditated","Saw friends","Early night"}';
alter table public.profiles add column if not exists output_options text[] not null default '{"Tired","Anxious","Brain fog","Sad","Stressed","Calm","Happy","Focused"}';
alter table public.profiles add column if not exists warnings_off text[] not null default '{}';
alter table public.profiles add column if not exists insights_seen text[] not null default '{}';

-- Daily check-in lives on day_logs next to fun.
alter table public.day_logs add column if not exists energy smallint check (energy between 1 and 5);
alter table public.day_logs add column if not exists anxiety smallint check (anxiety between 1 and 5);
alter table public.day_logs add column if not exists inputs text[] not null default '{}';
alter table public.day_logs add column if not exists outputs text[] not null default '{}';
alter table public.day_logs add column if not exists checked_in_at timestamptz;
drop policy if exists "day logs visible with scores" on public.day_logs;
create policy "day logs visible with scores" on public.day_logs for select to authenticated using (public.can_see(user_id, 'scores'));

-- WEEK MODES: staffed, holiday or under -------------------------------------
create table if not exists public.week_modes (
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  week_start date not null,
  mode text not null check (mode in ('staffed', 'holiday', 'under')),
  reasons text[] not null default '{}',
  pause_tracking boolean not null default false,
  cycle_day smallint check (cycle_day between 1 and 60),
  updated_at timestamptz not null default now(),
  primary key (user_id, week_start)
);
alter table public.week_modes enable row level security;
drop policy if exists "manage own week modes" on public.week_modes;
create policy "manage own week modes" on public.week_modes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "week modes visible with plans" on public.week_modes;
create policy "week modes visible with plans" on public.week_modes for select to authenticated using (public.can_see(user_id, 'plans'));

-- GOALS: year > quarter > month ------------------------------------------
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  year int not null,
  quarter smallint check (quarter between 1 and 4),
  month smallint check (month between 1 and 12),
  parent_id uuid references public.goals(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  status text not null default 'open' check (status in ('open', 'on_track', 'done')),
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists goals_user_year on public.goals (user_id, year);
alter table public.goals enable row level security;
drop policy if exists "manage own goals" on public.goals;
create policy "manage own goals" on public.goals for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- LIFE REMINDERS (dentist yearly, pedicure every 3 months...) ---------------
create table if not exists public.life_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  title text not null check (char_length(title) between 1 and 120),
  every_n int not null default 1 check (every_n between 1 and 120),
  every_unit text not null default 'month' check (every_unit in ('week', 'month', 'year')),
  next_due date not null,
  lead_days int not null default 14 check (lead_days between 0 and 365),
  last_done date,
  last_notified date,
  created_at timestamptz not null default now()
);
alter table public.life_reminders enable row level security;
drop policy if exists "manage own reminders" on public.life_reminders;
create policy "manage own reminders" on public.life_reminders for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
