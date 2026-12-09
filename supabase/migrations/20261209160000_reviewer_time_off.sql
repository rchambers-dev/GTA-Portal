-- NOT APPLIED. Reiss approves, then this is run by hand.
-- The filename is renamed to the live apply timestamp when it is applied.
-- Reviewer time off. The Plan uses the default reviewer's rows so visits
-- are only booked while that reviewer is at work.

create table public.reviewer_time_off (
  id uuid primary key default gen_random_uuid(),
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('away', 'part_days')),
  starts_on date not null,
  ends_on date not null,
  -- away: leave on starts_on, back on ends_on. A null time means the edge of that day.
  away_from time,
  back_at time,
  -- part_days: exactly one of these. finish work at work_until, or start work at work_from.
  work_from time,
  work_until time,
  note text,
  created_at timestamptz not null default now(),
  constraint reviewer_time_off_dates check (ends_on >= starts_on),
  constraint reviewer_time_off_note_length check (note is null or char_length(note) <= 500),
  constraint reviewer_time_off_shape check (
    (
      kind = 'away'
      and work_from is null
      and work_until is null
      and away_from is not null
      and back_at is not null
      and (ends_on > starts_on or back_at > away_from)
    )
    or (
      kind = 'part_days'
      and away_from is null
      and back_at is null
      and ((work_from is null) <> (work_until is null))
    )
  )
);

comment on table public.reviewer_time_off is
  'When the reviewer is away or on half days. The Plan caps the working window from these rows. Not a learner hold.';

create index reviewer_time_off_reviewer_starts_idx
  on public.reviewer_time_off (reviewer_id, starts_on);

alter table public.reviewer_time_off enable row level security;

create policy reviewer_time_off_select on public.reviewer_time_off
  for select to authenticated
  using (
    reviewer_id = (select auth.uid())
    or (select public.has_portal_role('Administrator', 'Management'))
  );

create policy reviewer_time_off_insert on public.reviewer_time_off
  for insert to authenticated
  with check (reviewer_id = (select auth.uid()));

create policy reviewer_time_off_update on public.reviewer_time_off
  for update to authenticated
  using (reviewer_id = (select auth.uid()))
  with check (reviewer_id = (select auth.uid()));

create policy reviewer_time_off_delete on public.reviewer_time_off
  for delete to authenticated
  using (reviewer_id = (select auth.uid()));

revoke all on table public.reviewer_time_off from public, anon, authenticated;
grant select, insert, update, delete on table public.reviewer_time_off to authenticated;
grant select, insert, update, delete on table public.reviewer_time_off to service_role;
