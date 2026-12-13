-- Macro tracker, saved meals, workout feel, sharing plans, and fuller sleep data.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.

-- Macro targets (set on the Me tab) and the person's time zone, so days and weeks line up.
alter table public.profiles add column if not exists target_kcal int;
alter table public.profiles add column if not exists target_protein_g int;
alter table public.profiles add column if not exists target_carbs_g int;
alter table public.profiles add column if not exists target_fat_g int;
alter table public.profiles add column if not exists tz_offset int not null default 0;

-- New feed post types: a day you hit your macros, and the weekly macro summary.
alter table public.activities drop constraint if exists activities_type_check;
alter table public.activities add constraint activities_type_check check (type in ('workout', 'run', 'swim', 'meal', 'macros', 'week'));

-- How an exercise felt in a session: easy, doable or hard.
alter table public.workout_sets add column if not exists feel text check (feel in ('easy', 'doable', 'hard'));

-- Meals you eat often, with their macros, to drop into any day.
create table if not exists public.saved_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 80),
  kcal int not null default 0,
  protein_g int not null default 0,
  carbs_g int not null default 0,
  fat_g int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.saved_meals enable row level security;
drop policy if exists "manage own saved meals" on public.saved_meals;
create policy "manage own saved meals" on public.saved_meals for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Per-day macro record: meals you skipped, and totals you corrected by hand (null = add up the meals).
create table if not exists public.day_logs (
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  day date not null,
  skipped text[] not null default '{}',
  kcal int,
  protein_g int,
  carbs_g int,
  fat_g int,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.day_logs enable row level security;
drop policy if exists "manage own day logs" on public.day_logs;
create policy "manage own day logs" on public.day_logs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Sharing a workout plan with a friend.
create table if not exists public.template_shares (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.workout_templates(id) on delete cascade,
  from_user uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  to_user uuid not null references public.profiles(id) on delete cascade,
  copied_template_id uuid references public.workout_templates(id) on delete set null,
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
alter table public.template_shares enable row level security;
drop policy if exists "see shares to or from me" on public.template_shares;
create policy "see shares to or from me" on public.template_shares for select to authenticated using (from_user = auth.uid() or to_user = auth.uid());
drop policy if exists "share own templates" on public.template_shares;
create policy "share own templates" on public.template_shares for insert to authenticated
  with check (from_user = auth.uid() and exists (select 1 from public.workout_templates t where t.id = template_id and t.user_id = auth.uid()));

-- Notifications can point anywhere in the app (e.g. a shared plan).
alter table public.notifications add column if not exists link text;

-- Fuller sleep detail from Oura / Apple Health.
alter table public.daily_health add column if not exists deep_minutes int;
alter table public.daily_health add column if not exists rem_minutes int;
alter table public.daily_health add column if not exists light_minutes int;
alter table public.daily_health add column if not exists awake_minutes int;
alter table public.daily_health add column if not exists efficiency int;
alter table public.daily_health add column if not exists resting_hr int;

-- Why the last health sync failed, shown on the Sleep and steps screen.
alter table public.integrations add column if not exists last_error text;

-- Table access for the app (see 0002_grants.sql).
grant select, insert, update, delete on public.saved_meals, public.day_logs, public.template_shares to authenticated;
grant all on public.saved_meals, public.day_logs, public.template_shares to service_role;
