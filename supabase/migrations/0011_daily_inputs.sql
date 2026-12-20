-- Pulse 0011: more daily inputs and how-you-feel ratings on Me.
-- Safe to run more than once. Supabase: SQL Editor -> New query -> paste -> Run.
-- Steps typed in by hand (only used when Oura has none for that day).
alter table public.day_logs add column if not exists steps int check (steps between 0 and 200000);
-- Inputs: { loved_one: bool, silence_min: int, outside_min: int, alcohol: int, caffeine_late: bool, screens_off: bool, ... }
alter table public.day_logs add column if not exists daily_in jsonb not null default '{}'::jsonb;
-- How you feel, each 1-5: { happiness, anxiety, tiredness, brain_fog, unwell, stress, focus, motivation, ... }
alter table public.day_logs add column if not exists feelings jsonb not null default '{}'::jsonb;
-- Earlier draft columns (never released): drop if present.
alter table public.day_logs drop column if exists loved_one;
alter table public.day_logs drop column if exists silence_min;
