create table if not exists public.kfupm_email_followups (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'),
  submission_id uuid not null references public.kfupm_score_submissions(id) on delete cascade,
  consented_at timestamptz not null default now()
);

alter table public.kfupm_email_followups enable row level security;
revoke all on public.kfupm_email_followups from anon, authenticated;
grant insert on public.kfupm_email_followups to anon, authenticated;

drop policy if exists "Participants can opt into score follow-up" on public.kfupm_email_followups;
create policy "Participants can opt into score follow-up"
  on public.kfupm_email_followups for insert
  to anon, authenticated
  with check (
    email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
    and exists (
      select 1
      from public.kfupm_score_submissions submission
      where submission.id = kfupm_email_followups.submission_id
    )
  );
