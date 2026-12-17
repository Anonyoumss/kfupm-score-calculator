create extension if not exists pgcrypto;

create table if not exists public.kfupm_score_submissions (
  id uuid primary key default gen_random_uuid(),
  display_name text,
  include_in_leaderboard boolean not null default false,
  score integer not null check (score between 0 and 1000),
  scientific_score integer not null check (scientific_score between 300 and 900),
  skills_score integer not null check (skills_score between 300 and 900),
  scientific_mistakes numeric not null check (scientific_mistakes between 0 and 88),
  skills_mistakes numeric not null check (skills_mistakes between 0 and 22),
  created_at timestamptz not null default now(),
  constraint leaderboard_requires_name check (
    (include_in_leaderboard and display_name is not null and length(display_name) between 1 and 24)
    or (not include_in_leaderboard and display_name is null)
  ),
  constraint weighted_score_consistent check (
    score = round(scientific_score * 0.75 + skills_score * 0.25)::integer
  ),
  constraint scientific_score_consistent check (
    scientific_score = least(
      900,
      greatest(300, round(694.6 + (18.5 - scientific_mistakes) * 8)::integer)
    )
  ),
  constraint skills_score_consistent check (
    skills_score = least(
      900,
      greatest(300, round(674.1 + (5.2 - skills_mistakes) * 18)::integer)
    )
  )
);

create table if not exists public.kfupm_score_visits (
  session_id uuid primary key,
  created_at timestamptz not null default now()
);

alter table public.kfupm_score_submissions enable row level security;
alter table public.kfupm_score_visits enable row level security;

revoke all on public.kfupm_score_submissions from anon, authenticated;
revoke all on public.kfupm_score_visits from anon, authenticated;
grant select, insert on public.kfupm_score_submissions to anon, authenticated;
grant select, insert on public.kfupm_score_visits to anon, authenticated;

drop policy if exists "Public can read score statistics" on public.kfupm_score_submissions;
create policy "Public can read score statistics"
  on public.kfupm_score_submissions for select
  to anon, authenticated
  using (true);

drop policy if exists "Public can submit estimated scores" on public.kfupm_score_submissions;
create policy "Public can submit estimated scores"
  on public.kfupm_score_submissions for insert
  to anon, authenticated
  with check (
    display_name is null or (
      include_in_leaderboard = true
      and length(display_name) between 1 and 24
    )
  );

drop policy if exists "Public can read visit count" on public.kfupm_score_visits;
create policy "Public can read visit count"
  on public.kfupm_score_visits for select
  to anon, authenticated
  using (true);

drop policy if exists "Public can add visit sessions" on public.kfupm_score_visits;
create policy "Public can add visit sessions"
  on public.kfupm_score_visits for insert
  to anon, authenticated
  with check (true);
