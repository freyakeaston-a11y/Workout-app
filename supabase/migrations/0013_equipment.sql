-- 0013: barbell or dumbbell, per set and the last choice per exercise. Safe to run more than once.
alter table public.workout_sets add column if not exists equipment text check (equipment in ('barbell', 'dumbbell'));
alter table public.exercises add column if not exists equipment text check (equipment in ('barbell', 'dumbbell'));
