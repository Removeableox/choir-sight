-- Choir Sight schema + RLS (users only access their own rows)

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  voice_part text check (voice_part in ('soprano', 'alto', 'tenor', 'bass')),
  range_low int,
  range_high int,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  xp int not null default 0,
  level int not null default 1,
  rank_id text not null default 'warmup',
  unlocked_levels int[] not null default '{1}',
  level_stars jsonb not null default '{}'::jsonb,
  achievements jsonb not null default '{}'::jsonb,
  achievement_unlocked_at jsonb not null default '{}'::jsonb,
  achievement_progress jsonb not null default '{}'::jsonb,
  daily_streak int not null default 0,
  last_daily_date date,
  today_best_score int not null default 0,
  today_best_stars int not null default 0,
  total_locks int not null default 0,
  clean_locks int not null default 0,
  fastest_lock_ms int,
  distractor_three_stars boolean not null default false,
  phrase_completes int not null default 0,
  keys_played text[] not null default '{}',
  daily_completes int not null default 0,
  unlock_all boolean not null default false,
  preferred_part text not null default 'soprano',
  onboarding_complete boolean not null default false,
  user_range_min_midi int,
  user_range_max_midi int,
  mastery jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  ts timestamptz not null default now(),
  part text not null,
  clef text not null,
  key text not null,
  midi_target int not null,
  midi_sung int,
  octave_error boolean not null default false,
  cents_error real,
  time_to_lock_ms int,
  result text not null,
  mode text not null,
  choir_on boolean not null default false,
  phrase_position int,
  unique (user_id, client_id)
);

create index if not exists attempts_user_ts_idx on public.attempts (user_id, ts desc);
create index if not exists attempts_user_target_idx on public.attempts (user_id, midi_target);

alter table public.profiles enable row level security;
alter table public.progress enable row level security;
alter table public.attempts enable row level security;

-- Table privileges for PostgREST roles (RLS still restricts rows to auth.uid()).
-- Without these, authenticated clients get 42501 permission denied.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.progress to authenticated;
grant select, insert, update, delete on table public.attempts to authenticated;
-- anon: no table grants (guest mode is local-only).

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select using (auth.uid() = id);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_delete_own on public.profiles
  for delete using (auth.uid() = id);

drop policy if exists progress_select_own on public.progress;
create policy progress_select_own on public.progress
  for select using (auth.uid() = user_id);

drop policy if exists progress_insert_own on public.progress;
create policy progress_insert_own on public.progress
  for insert with check (auth.uid() = user_id);

drop policy if exists progress_update_own on public.progress;
create policy progress_update_own on public.progress
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists progress_delete_own on public.progress;
create policy progress_delete_own on public.progress
  for delete using (auth.uid() = user_id);

drop policy if exists attempts_select_own on public.attempts;
create policy attempts_select_own on public.attempts
  for select using (auth.uid() = user_id);

drop policy if exists attempts_insert_own on public.attempts;
create policy attempts_insert_own on public.attempts
  for insert with check (auth.uid() = user_id);

drop policy if exists attempts_update_own on public.attempts;
create policy attempts_update_own on public.attempts
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists attempts_delete_own on public.attempts;
create policy attempts_delete_own on public.attempts
  for delete using (auth.uid() = user_id);

-- Auto-create profile + progress rows on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  insert into public.progress (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
