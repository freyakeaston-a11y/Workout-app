-- Pulse 0010: meal suggestions, ingredients, shopping list and the weekly "check we have" list.
-- Safe to run more than once. Supabase: SQL Editor -> New query -> paste -> Run.

-- Ingredients on saved meals, one per line (e.g. "200g chicken breast").
alter table public.saved_meals add column if not exists ingredients text[] not null default '{}';

-- Your meal rules, eating-out presets and staples. Only you can read it.
create table if not exists public.meal_config (
  user_id uuid primary key references public.profiles(id) on delete cascade default auth.uid(),
  -- { "breakfast": { "mode": "fixed" | "rotate" | "saved" | "new", "meals": [saved meal ids] }, "lunch": ..., "dinner": ... }
  rules jsonb not null default '{}'::jsonb,
  -- { "out": {kcal, protein_g, carbs_g, fat_g, fibre_g}, "travel": {...}, "office": {...} } (app defaults when empty)
  presets jsonb not null default '{}'::jsonb,
  staples text[] not null default '{"Toilet roll","Toothpaste","Shampoo","Conditioner","Deodorant","Washing-up liquid","Laundry detergent","Bin bags","Kitchen roll","Hand soap"}',
  updated_at timestamptz not null default now()
);
alter table public.meal_config enable row level security;
drop policy if exists "manage own meal config" on public.meal_config;
create policy "manage own meal config" on public.meal_config for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Suggestions per day and meal. Accepting one plans it as a meal on that day.
create table if not exists public.meal_suggestions (
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  day date not null,
  slot text not null check (slot in ('breakfast', 'lunch', 'dinner')),
  kind text not null check (kind in ('saved', 'new', 'out', 'travel', 'office')),
  title text not null,
  saved_meal_id uuid references public.saved_meals(id) on delete set null,
  kcal int not null default 0,
  protein_g int not null default 0,
  carbs_g int not null default 0,
  fat_g int not null default 0,
  fibre_g int not null default 0,
  ingredients text[] not null default '{}',
  note text,
  status text not null default 'suggested' check (status in ('suggested', 'accepted', 'dismissed')),
  created_at timestamptz not null default now(),
  primary key (user_id, day, slot)
);
alter table public.meal_suggestions enable row level security;
drop policy if exists "manage own meal suggestions" on public.meal_suggestions;
create policy "manage own meal suggestions" on public.meal_suggestions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Shopping list: things you added by hand, plus ticks on meal ingredients and staples for each week.
create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  week_start date not null,
  name text not null check (char_length(name) between 1 and 120),
  source text not null default 'manual' check (source in ('manual', 'meal', 'staple')),
  checked boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists shopping_items_unique on public.shopping_items (user_id, week_start, source, lower(name));
alter table public.shopping_items enable row level security;
drop policy if exists "manage own shopping items" on public.shopping_items;
create policy "manage own shopping items" on public.shopping_items for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.meal_config, public.meal_suggestions, public.shopping_items to authenticated;
grant all on public.meal_config, public.meal_suggestions, public.shopping_items to service_role;
