-- NOT APPLIED. Reiss approves, then this is run by hand.
-- Learners with a recorded exit (learner_exits, reversed_at is null) were still
-- counted by plan_counters, so they stayed in Waiting, To book, Locked and Booked.
-- The Review Board already leaves them off: status must be in_learning and there
-- must be no active exit. This view uses that same rule.
-- Columns, security_invoker and grants match the view as it stands.
-- Recording an exit also clears that learner's future bookings, releases an open
-- hold, and removes them from uncompleted future plan days. Past and completed
-- history stays. Reversing an exit does not put any of it back. Learners who
-- already have an exit are not cleaned by this file; the clear runs on the next
-- record_learner_exit call.

create or replace view public.plan_counters
with (security_invoker = true) as
with clock as (
  select (now() at time zone 'Europe/London')::date as today,
         date_trunc('week', (now() at time zone 'Europe/London')::date)::date as week_start
),
stops as (
  select s.gta_id,
         bool_or(s.completed and s.date_on >= c.week_start) as paper_done,
         bool_or(s.verified and not s.completed and s.date_on >= c.week_start) as verified_week,
         bool_or(s.verified and s.date_on >= c.today) as verified_today,
         bool_or(s.verified and not s.completed and s.date_on >= c.today) as verified_conf_today,
         min(s.date_on) filter (
           where s.locked_at is not null
             and s.date_on >= c.today
             and coalesce(s.lock_expires_at, public.review_lock_expiry(s.locked_at)) > now()
         ) as lock_date,
         bool_or(s.accepted and s.kind = 'visit' and s.date_on >= c.today) as accepted_today,
         bool_or(s.pinned and s.date_on >= c.today) as pinned_today
    from public.review_day_stops s
    cross join clock c
   group by s.gta_id
),
base as (
  select a.gta_id,
         btrim(a.first_name || ' ' || coalesce(a.middle_names || ' ', '') || a.last_name) as name,
         tp.display_name as tutor,
         pk.stage,
         coalesce(t.tutor_id = any (coalesce(rs.hidden_tutor_ids, '{}'::uuid[])), false) as tutor_hidden,
         b.appointment_on,
         coalesce(b.appointment_on is not null and exists (
           select 1 from public.review_day_stops d
            where d.gta_id = a.gta_id and d.date_on = b.appointment_on and d.completed
         ), false) as appt_route_done,
         coalesce(st.paper_done, false) as paper_done,
         coalesce(st.verified_week, false) as verified_week,
         coalesce(st.verified_today, false) as verified_today,
         coalesce(st.verified_conf_today, false) as verified_conf_today,
         st.lock_date,
         coalesce(st.accepted_today, false) as accepted_today,
         coalesce(st.pinned_today, false) as pinned_today
    from public.apprentices a
    left join public.reviews r on r.gta_id = a.gta_id and r.status = 'open'
    left join public.review_packs pk on pk.review_id = r.id
    left join public.review_bookings b on b.review_id = r.id
    left join public.apprentice_tutors t on t.apprentice_id = a.gta_id and t.end_date is null
    left join public.profiles tp on tp.id = t.tutor_id
    left join stops st on st.gta_id = a.gta_id
    cross join (select hidden_tutor_ids::uuid[] as hidden_tutor_ids from public.review_settings limit 1) rs
   where a.status = 'in_learning'
     and not exists (
       select 1
         from public.learner_exits e
        where e.gta_id = a.gta_id
          and e.reversed_at is null
     )
),
flags as (
  select b.*, c.today, c.week_start,
         coalesce(b.appointment_on >= c.today, false) as upcoming_booking,
         coalesce(b.appointment_on >= c.week_start and not b.appt_route_done, false) or b.verified_week as visit_confirmed,
         coalesce(b.appointment_on >= c.today and not b.appt_route_done, false) or b.verified_conf_today as booked_from_today
    from base b
    cross join clock c
),
flags2 as (
  select f.*,
         case when f.upcoming_booking then null else f.lock_date end as awaiting_date,
         (f.upcoming_booking or (case when f.upcoming_booking then null else f.lock_date end) is not null
            or f.accepted_today or f.verified_today or f.pinned_today) as held_on_plan
    from flags f
),
flags3 as (
  select f.*,
         coalesce(not f.visit_confirmed and not f.paper_done
            and not (f.tutor_hidden and not f.held_on_plan)
            and f.stage in ('to_book', 'reviewed'), false) as needs_booking
    from flags2 f
)
select f.gta_id, f.name, f.tutor, f.stage, f.tutor_hidden, f.appointment_on, f.awaiting_date,
       case
         when f.needs_booking and f.awaiting_date is null then 'to_book'
         when f.awaiting_date is not null and not f.verified_today then 'locked'
         when f.booked_from_today and not f.paper_done and not (f.awaiting_date is not null and not f.verified_today) then 'booked'
         else 'waiting'
       end as counter
  from flags3 f;

comment on view public.plan_counters is
  'Plan roster counters. A lock counts only until 10:00 Europe/London on the day after it was set. After that the learner returns to To book. Only apprentices in learning with no active exit are included.';

revoke all on table public.plan_counters from public, anon;
grant select on table public.plan_counters to authenticated, service_role;

-- Same signature and checks as the live function. The new statements run in this
-- transaction, after the exit row and the apprentice status are written.
create or replace function public.record_learner_exit(p_gta_id text, p_exit_type text, p_exit_date date, p_reason_id uuid default null, p_notes text default null)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_start date;
  v_today date := (now() at time zone 'Europe/London')::date;
  v_break public.breaks_in_learning%rowtype;
  v_emp public.apprentice_employments%rowtype;
  v_id uuid;
  v_bookings int := 0;
  v_holds int := 0;
  v_stops int := 0;
begin
  if not public.has_portal_role('Administrator','Management') then
    raise exception 'Administrator or Management role required' using errcode = '42501';
  end if;
  if p_exit_type is null or p_exit_type not in ('completed','withdrawn') then
    raise exception 'exit_type must be completed or withdrawn' using errcode = '22023';
  end if;
  if p_exit_date is null then
    raise exception 'Exit date is required' using errcode = '22023';
  end if;
  if p_exit_date > v_today then
    raise exception 'Exit date cannot be in the future' using errcode = '23514';
  end if;
  if p_exit_type = 'withdrawn' and p_reason_id is null then
    raise exception 'A reason is required for a withdrawal' using errcode = '23514';
  end if;
  if p_exit_type = 'completed' and p_reason_id is not null then
    raise exception 'A completion does not take a reason' using errcode = '23514';
  end if;

  select a.course_start into v_start from public.apprentices a where a.gta_id = p_gta_id for update;
  if not found then
    raise exception 'Apprentice % not found', p_gta_id using errcode = 'P0002';
  end if;
  if exists (select 1 from public.learner_exits x where x.gta_id = p_gta_id and x.reversed_at is null) then
    raise exception 'Apprentice % already has an active exit', p_gta_id using errcode = '23505';
  end if;
  if v_start is not null and p_exit_date < v_start then
    raise exception 'Exit date % is before the course start date %', p_exit_date, v_start using errcode = '23514';
  end if;

  select * into v_break from public.breaks_in_learning b where b.apprentice_id = p_gta_id and b.actual_return is null for update;
  if found then
    if p_exit_date < v_break.start_date then
      raise exception 'Exit date % is before the open break start date %', p_exit_date, v_break.start_date using errcode = '23514';
    end if;
    update public.breaks_in_learning as b set actual_return = p_exit_date where b.id = v_break.id;
  end if;

  select * into v_emp from public.apprentice_employments e where e.gta_id = p_gta_id and e.end_date is null for update;
  if found then
    if p_exit_date < v_emp.start_date then
      raise exception 'Exit date % is before the current placement start date %', p_exit_date, v_emp.start_date using errcode = '23514';
    end if;
    update public.apprentice_employments as e
      set end_date = p_exit_date,
          end_reason = case p_exit_type when 'completed' then 'Learner completed' else 'Learner withdrew' end
      where e.id = v_emp.id;
  end if;

  insert into public.learner_exits (gta_id, exit_type, exit_date, reason_id, notes, recorded_by)
  values (p_gta_id, p_exit_type, p_exit_date, p_reason_id, nullif(btrim(p_notes), ''), v_uid)
  returning id into v_id;

  update public.apprentices as a set status = p_exit_type, actual_course_end = p_exit_date where a.gta_id = p_gta_id;

  -- Future appointment, or a phone booking that has no date. On or before the exit date stays.
  update public.review_bookings as b
     set appointment_on = null,
         appointment_minutes = null,
         phone_day = null,
         cleared_at = now()
    from public.reviews as r
   where b.review_id = r.id
     and r.gta_id = p_gta_id
     and r.status = 'open'
     and (
       b.appointment_on > p_exit_date
       or (b.appointment_on is null and b.phone_day is not null)
     );
  get diagnostics v_bookings = row_count;

  update public.review_holds as h
     set released_at = now(),
         released_by = v_uid
   where h.gta_id = p_gta_id
     and h.released_at is null;
  get diagnostics v_holds = row_count;

  delete from public.review_day_stops as s
   where s.gta_id = p_gta_id
     and s.date_on > p_exit_date
     and s.completed is not true
     and not exists (
       select 1
         from public.review_days as d
        where d.date_on = s.date_on
          and d.completed_at is not null
     );
  get diagnostics v_stops = row_count;

  insert into public.audit_events (actor_profile_id, entity_type, entity_id, action, summary, payload)
  values (v_uid, 'learner_exit', v_id::text, 'recorded',
          format('%s recorded as %s on %s', p_gta_id, p_exit_type, p_exit_date),
          jsonb_build_object('gta_id', p_gta_id, 'exit_type', p_exit_type, 'exit_date', p_exit_date,
                             'reason_id', p_reason_id, 'closed_break_id', v_break.id, 'closed_placement_id', v_emp.id,
                             'bookings_cleared', v_bookings, 'holds_released', v_holds, 'stops_removed', v_stops));
  return v_id;
end;
$function$;
