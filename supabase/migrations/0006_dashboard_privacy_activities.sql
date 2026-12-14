-- Pulse 0006: Me dashboard scores, water, fun, readiness, activities, per-person privacy, archiving, dated plans.
-- Safe to run more than once. Supabase: SQL Editor -> New query -> paste -> Run.

-- PROFILE SETTINGS ------------------------------------------------------
-- What any follower sees unless you set something different for them.
-- Keys: workouts, activities, meals, sleep, scores, plans
alter table public.profiles add column if not exists public_share text[] not null default '{workouts,activities,meals}';
-- Which kinds post to the feed on their own (missing key = yes). Keys: workout, activity, meal, macros, week
alter table public.profiles add column if not exists auto_post jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists water_goal_ml int not null default 2000;
alter table public.profiles add column if not exists glass_sizes int[] not null default '{250,500}';

-- FOLLOWS: instant, with what this follower may see (null = your public set) ----
alter table public.follows add column if not exists share text[];
alter table public.follows alter column status set default 'accepted';
update public.follows set status = 'accepted' where status = 'pending';
drop policy if exists "send follow request" on public.follows;
create policy "send follow request" on public.follows for insert to authenticated with check (follower_id = auth.uid());

create or replace function public.guard_follow_update() returns trigger language plpgsql as $$
begin
  if new.follower_id <> old.follower_id or new.followee_id <> old.followee_id then
    raise exception 'cannot change follow parties';
  end if;
  if new.status <> old.status and auth.uid() <> old.followee_id then
    raise exception 'only the person being followed can accept';
  end if;
  if new.share is distinct from old.share and auth.uid() <> old.followee_id then
    raise exception 'only the person being followed can choose what is shared';
  end if;
  if new.notify <> old.notify and auth.uid() <> old.follower_id then
    raise exception 'only the follower can change notifications';
  end if;
  return new;
end $$;

-- Can the signed-in user see this category of owner's things?
create or replace function public.can_see(owner uuid, cat text) returns boolean
language sql stable security definer set search_path = public as $$
  select owner = auth.uid() or exists (
    select 1 from public.follows f join public.profiles p on p.id = f.followee_id
    where f.follower_id = auth.uid() and f.followee_id = owner and f.status = 'accepted'
      and cat = any(coalesce(f.share, p.public_share))
  );
$$;

create or replace function public.activity_cat(t text) returns text language sql immutable as $$
  select case t when 'workout' then 'workouts' when 'meal' then 'meals' when 'macros' then 'meals'
    when 'week' then 'scores' else 'activities' end;
$$;

-- ACTIVITIES: new "activity" type (hike, yoga, tennis...) ----------------
alter table public.activities drop constraint if exists activities_type_check;
alter table public.activities add constraint activities_type_check check (type in ('workout', 'run', 'swim', 'meal', 'macros', 'week', 'activity'));

create or replace function public.can_see_activity(aid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.activities a
    where a.id = aid and (a.user_id = auth.uid() or (not a.is_private and public.can_see(a.user_id, public.activity_cat(a.type))))
  );
$$;

drop policy if exists "activities visible to friends unless private" on public.activities;
create policy "activities visible to friends unless private" on public.activities for select to authenticated
  using (user_id = auth.uid() or (not is_private and public.can_see(user_id, public.activity_cat(type))));

drop policy if exists "health visible to friends" on public.daily_health;
create policy "health visible to friends" on public.daily_health for select to authenticated using (public.can_see(user_id, 'sleep'));

drop policy if exists "schedule visible to friends" on public.schedule_items;
create policy "schedule visible to friends" on public.schedule_items for select to authenticated using (public.can_see(user_id, 'plans'));

-- SLEEP + READINESS -----------------------------------------------------
alter table public.daily_health add column if not exists readiness_score int;

-- WATER ----------------------------------------------------------------
create table if not exists public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  at timestamptz not null default now(),
  ml int not null check (ml > 0 and ml <= 5000)
);
create index if not exists water_logs_user_time on public.water_logs (user_id, at desc);
alter table public.water_logs enable row level security;
drop policy if exists "manage own water" on public.water_logs;
create policy "manage own water" on public.water_logs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "water visible with scores" on public.water_logs;
create policy "water visible with scores" on public.water_logs for select to authenticated using (public.can_see(user_id, 'scores'));

-- FUN (1-5, end of day) -------------------------------------------------
alter table public.day_logs add column if not exists fun smallint check (fun between 1 and 5);

-- HEALTH ISSUES (migraine, cold, jet lag...) and pausing that day's scores --
alter table public.day_logs add column if not exists issues text[] not null default '{}';
alter table public.day_logs add column if not exists issue_note text;
alter table public.day_logs add column if not exists paused boolean not null default false;

-- ARCHIVING -------------------------------------------------------------
alter table public.workout_templates add column if not exists archived_at timestamptz;
alter table public.saved_meals add column if not exists archived_at timestamptz;

-- DATED PLANS (a workout planned for one date, e.g. a copied week) --------
alter table public.schedule_items add column if not exists day date;
alter table public.schedule_items drop constraint if exists schedule_items_kind_check;
alter table public.schedule_items add constraint schedule_items_kind_check check (kind in ('workout', 'run', 'swim', 'rest', 'activity'));

-- GRANTS ---------------------------------------------------------------
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to authenticated, service_role;
