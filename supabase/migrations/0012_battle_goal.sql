-- 0012: Battle opponent, quick-add activity buttons, and a detailed health goal.
-- Owner-only: profiles are readable by every signed-in user, and a health goal is private.
-- Safe to run more than once.

create table if not exists public.my_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade default auth.uid(),
  -- The person you're battling on Me (must share scores with you to show).
  battle_with uuid references public.profiles(id) on delete set null,
  -- Small buttons around "Activity" when you tap +.
  quick_activities text[] not null default '{workout,run,swim,steps,yoga}',
  -- { "aims": [..], "muscles": [..], "details": "...", "age": .., "sex": "..", "height_cm": .., "weight_kg": .., "body_fat_pct": .., "activity_level": "..", "diet": "..", "notes": ".." }
  health_goal jsonb not null default '{}'::jsonb,
  -- Claude's plan for the goal: targets, weekly activity, workouts, meals and how you're judged.
  goal_plan jsonb,
  goal_plan_at timestamptz,
  -- Latest check of the last weeks against the goal.
  goal_review jsonb,
  goal_review_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.my_settings enable row level security;
drop policy if exists "manage own settings" on public.my_settings;
create policy "manage own settings" on public.my_settings for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.my_settings to authenticated;
grant all on public.my_settings to service_role;
