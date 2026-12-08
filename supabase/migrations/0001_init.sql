-- Pulse: social workout tracker. Run this once in Supabase: SQL Editor -> New query -> paste -> Run.

create extension if not exists "pgcrypto";

-- PROFILES -------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_.]{3,24}$'),
  display_name text not null,
  avatar_path text,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base text := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)), '[^a-zA-Z0-9_.]', '', 'g'));
  candidate text;
begin
  if length(base) < 3 then base := base || 'user'; end if;
  candidate := left(base, 20);
  while exists (select 1 from public.profiles where username = candidate) loop
    candidate := left(base, 18) || floor(random() * 1000)::int;
  end loop;
  insert into public.profiles (id, username, display_name)
  values (new.id, candidate, coalesce(new.raw_user_meta_data->>'display_name', candidate));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- FOLLOWS (friend requests) -------------------------------------------
create table public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  notify boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

create or replace function public.can_see_user(owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select owner = auth.uid() or exists (
    select 1 from public.follows
    where follower_id = auth.uid() and followee_id = owner and status = 'accepted'
  );
$$;

-- EXERCISES (per user, holds the goal) ----------------------------------
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  name text not null,
  goal_weight_kg numeric,
  goal_reps int,
  goal_note text,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

-- WORKOUT TEMPLATES ("Arms", "Legs") ------------------------------------
create table public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  name text not null,
  color text not null default 'lime',
  created_at timestamptz not null default now()
);

create table public.template_exercises (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.workout_templates(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  position int not null default 0,
  target_sets int not null default 3,
  target_reps int not null default 10,
  target_weight_kg numeric
);

-- ACTIVITIES (every post in the feed) ----------------------------------
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  type text not null check (type in ('workout', 'run', 'swim', 'meal')),
  title text not null,
  notes text,
  is_private boolean not null default false,
  photo_path text,
  performed_at timestamptz not null default now(),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activities_user_time on public.activities (user_id, performed_at desc);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  set_number int not null,
  reps int not null,
  weight_kg numeric not null default 0
);
create index workout_sets_exercise on public.workout_sets (exercise_id);

create table public.level_ups (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('heaviest_weight', 'most_reps', 'fastest_pace', 'longest_distance')),
  label text not null,
  value numeric not null,
  previous numeric,
  created_at timestamptz not null default now()
);

create table public.reactions (
  activity_id uuid not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  emoji text not null check (char_length(emoji) <= 8),
  created_at timestamptz not null default now(),
  primary key (activity_id, user_id, emoji)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

-- WEEKLY SCHEDULE ------------------------------------------------------
create table public.schedule_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  weekday int not null check (weekday between 0 and 6), -- 0 = Monday
  kind text not null check (kind in ('workout', 'run', 'swim', 'rest')),
  template_id uuid references public.workout_templates(id) on delete cascade,
  label text,
  created_at timestamptz not null default now()
);

-- SLEEP + STEPS --------------------------------------------------------
create table public.daily_health (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  sleep_minutes int,
  sleep_score int,
  bedtime timestamptz,
  steps int,
  source text,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- NOTIFICATIONS + PUSH -------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete cascade,
  activity_id uuid references public.activities(id) on delete cascade,
  kind text not null,
  body text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, created_at desc);

create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- Server-only: OAuth tokens for athletedata. No policies = only the service role can touch it.
create table public.integrations (
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null,
  state jsonb not null default '{}'::jsonb,
  last_synced_at timestamptz,
  primary key (user_id, provider)
);

-- ROW LEVEL SECURITY ---------------------------------------------------
alter table public.profiles enable row level security;
alter table public.follows enable row level security;
alter table public.exercises enable row level security;
alter table public.workout_templates enable row level security;
alter table public.template_exercises enable row level security;
alter table public.activities enable row level security;
alter table public.workout_sets enable row level security;
alter table public.level_ups enable row level security;
alter table public.reactions enable row level security;
alter table public.comments enable row level security;
alter table public.schedule_items enable row level security;
alter table public.daily_health enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.integrations enable row level security;

create policy "profiles readable by signed-in users" on public.profiles for select to authenticated using (true);
create policy "edit own profile" on public.profiles for update to authenticated using (id = auth.uid());

create policy "see own follows" on public.follows for select to authenticated
  using (follower_id = auth.uid() or followee_id = auth.uid());
create policy "send follow request" on public.follows for insert to authenticated
  with check (follower_id = auth.uid() and status = 'pending');
create policy "accept request or change notify" on public.follows for update to authenticated
  using (follower_id = auth.uid() or followee_id = auth.uid());
create policy "remove follow" on public.follows for delete to authenticated
  using (follower_id = auth.uid() or followee_id = auth.uid());

-- Followers can only flip status (followee) or notify (follower); enforce with a trigger.
create or replace function public.guard_follow_update() returns trigger language plpgsql as $$
begin
  if new.follower_id <> old.follower_id or new.followee_id <> old.followee_id then
    raise exception 'cannot change follow parties';
  end if;
  if new.status <> old.status and auth.uid() <> old.followee_id then
    raise exception 'only the person being followed can accept';
  end if;
  if new.notify <> old.notify and auth.uid() <> old.follower_id then
    raise exception 'only the follower can change notifications';
  end if;
  return new;
end $$;
create trigger follows_guard before update on public.follows for each row execute function public.guard_follow_update();

create policy "exercises visible to friends" on public.exercises for select to authenticated using (public.can_see_user(user_id));
create policy "manage own exercises" on public.exercises for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "templates visible to friends" on public.workout_templates for select to authenticated using (public.can_see_user(user_id));
create policy "manage own templates" on public.workout_templates for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "template exercises visible" on public.template_exercises for select to authenticated
  using (exists (select 1 from public.workout_templates t where t.id = template_id and public.can_see_user(t.user_id)));
create policy "manage own template exercises" on public.template_exercises for all to authenticated
  using (exists (select 1 from public.workout_templates t where t.id = template_id and t.user_id = auth.uid()))
  with check (exists (select 1 from public.workout_templates t where t.id = template_id and t.user_id = auth.uid()));

create or replace function public.can_see_activity(aid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.activities a
    where a.id = aid and (a.user_id = auth.uid() or (not a.is_private and public.can_see_user(a.user_id)))
  );
$$;

create policy "activities visible to friends unless private" on public.activities for select to authenticated
  using (user_id = auth.uid() or (not is_private and public.can_see_user(user_id)));
create policy "manage own activities" on public.activities for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "sets visible with activity" on public.workout_sets for select to authenticated using (public.can_see_activity(activity_id));
create policy "manage own sets" on public.workout_sets for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "level ups visible with activity" on public.level_ups for select to authenticated using (public.can_see_activity(activity_id));
create policy "manage own level ups" on public.level_ups for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "reactions visible with activity" on public.reactions for select to authenticated using (public.can_see_activity(activity_id));
create policy "react to visible activity" on public.reactions for insert to authenticated with check (user_id = auth.uid() and public.can_see_activity(activity_id));
create policy "remove own reaction" on public.reactions for delete to authenticated using (user_id = auth.uid());

create policy "comments visible with activity" on public.comments for select to authenticated using (public.can_see_activity(activity_id));
create policy "comment on visible activity" on public.comments for insert to authenticated with check (user_id = auth.uid() and public.can_see_activity(activity_id));
create policy "delete own comment" on public.comments for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.activities a where a.id = activity_id and a.user_id = auth.uid()));

create policy "schedule visible to friends" on public.schedule_items for select to authenticated using (public.can_see_user(user_id));
create policy "manage own schedule" on public.schedule_items for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "health visible to friends" on public.daily_health for select to authenticated using (public.can_see_user(user_id));
create policy "manage own health" on public.daily_health for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own notifications" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "mark own notifications read" on public.notifications for update to authenticated using (user_id = auth.uid());

create policy "own push subscriptions" on public.push_subscriptions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- STORAGE: one private bucket for photos (meals, routes, avatars). Files live under <user id>/...
insert into storage.buckets (id, name, public) values ('photos', 'photos', false) on conflict do nothing;
create policy "upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "read own photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
