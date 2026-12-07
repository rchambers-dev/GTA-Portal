-- NOT APPLIED. Reiss approves, then this is run by hand.
-- When a stop was pinned onto today. Null keeps the old call-end rule:
-- an unverified, unbooked stop on today is hidden once the call window ends.
-- A time recorded here is when the learner was placed, so a drop after call end stays visible.

alter table public.review_day_stops
  add column if not exists pinned_at timestamptz;

comment on column public.review_day_stops.pinned_at is
  'When this stop was pinned onto the day. Null means it was placed before this column existed.';
