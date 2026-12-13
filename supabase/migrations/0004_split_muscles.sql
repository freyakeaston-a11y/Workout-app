-- Four-day split: muscle groups for load scores, and the plan's target/reference text.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
alter table public.exercises add column if not exists muscle_group text;
alter table public.template_exercises add column if not exists target_text text; -- e.g. "3 x 10-12"
alter table public.template_exercises add column if not exists ref_text text;    -- e.g. "20kg BB / 10-11kg DB"
alter table public.workout_templates add column if not exists position int not null default 0;
alter table public.workout_templates add column if not exists eyebrow text;      -- e.g. "Day 1"
