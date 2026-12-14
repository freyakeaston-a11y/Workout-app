-- Pulse 0007: fibre alongside the other macros. Safe to run more than once.
alter table public.profiles add column if not exists target_fibre_g int;
alter table public.saved_meals add column if not exists fibre_g int not null default 0;
alter table public.day_logs add column if not exists fibre_g int;
