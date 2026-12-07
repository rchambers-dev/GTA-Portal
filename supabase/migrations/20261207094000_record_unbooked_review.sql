-- NOT APPLIED. Reiss approves, then this is run by hand.
-- Mark a review completed on a typed date without booking it first.
-- The learner is taken off any other unfinished plan day and shown on the typed date.

create or replace function public.record_unbooked_review(
  p_gta_id text,
  p_completed_on date,
  p_method text default 'in_person',
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_today date := (now() at time zone 'Europe/London')::date;
  v_apprentice public.apprentices%rowtype;
  v_rev public.reviews%rowtype;
  v_next uuid;
  v_method text := coalesce(p_method, 'in_person');
  v_removed date[] := '{}';
  v_day date;
begin
  perform public.review_plan_require_writer();
  if p_gta_id is null or btrim(p_gta_id) = '' then
    raise exception 'A learner is required' using errcode = '22023';
  end if;
  if p_completed_on is null then
    raise exception 'A completed date is required' using errcode = '22023';
  end if;
  if p_completed_on > v_today then
    raise exception 'The completed date cannot be in the future' using errcode = '23514';
  end if;
  if v_method not in ('in_person', 'phone', 'teams') then
    raise exception 'Method must be in_person, phone or teams' using errcode = '22023';
  end if;
  if exists (
    select 1
      from public.calendar_closures as c
     where c.removed_at is null
       and p_completed_on between c.starts_on and c.ends_on
  ) then
    raise exception 'That day is closed' using errcode = '23514';
  end if;

  select * into v_apprentice from public.apprentices as a where a.gta_id = p_gta_id for update;
  if not found then
    raise exception 'Apprentice % not found', p_gta_id using errcode = 'P0002';
  end if;
  if v_apprentice.status is distinct from 'in_learning'
     or exists (
       select 1 from public.learner_exits as x
        where x.gta_id = p_gta_id and x.reversed_at is null
     ) then
    raise exception 'This learner has left and cannot have a review recorded' using errcode = '23514';
  end if;

  select * into v_rev
    from public.reviews as r
   where r.gta_id = p_gta_id and r.status = 'open'
   order by r.planned_on nulls last, r.created_at
   limit 1
   for update;
  if not found then
    raise exception 'This learner has no open review' using errcode = 'P0002';
  end if;

  v_next := public.complete_review(v_rev.id, p_completed_on, v_method, p_notes);

  update public.review_holds as h
     set released_at = now(),
         released_by = (select auth.uid())
   where h.review_id = v_rev.id
     and h.released_at is null;

  for v_day in
    select s.date_on
      from public.review_day_stops as s
      join public.review_days as d on d.date_on = s.date_on
     where s.gta_id = p_gta_id
       and s.date_on <> p_completed_on
       and s.completed is not true
       and d.completed_at is null
  loop
    v_removed := v_removed || v_day;
  end loop;

  delete from public.review_day_stops as s
   using public.review_days as d
   where s.date_on = d.date_on
     and s.gta_id = p_gta_id
     and s.date_on <> p_completed_on
     and s.completed is not true
     and d.completed_at is null;

  perform public.review_day_ensure(p_completed_on);

  insert into public.review_day_stops as s (date_on, gta_id, completed, pinned, sort_order)
  values (p_completed_on, p_gta_id, true, false, 0)
  on conflict (date_on, gta_id) do update
    set completed = true,
        excluded = false;

  perform public.review_plan_audit(
    'review',
    v_rev.id::text,
    'unbooked_completed',
    format('%s marked completed on %s without a booking', p_gta_id, p_completed_on),
    jsonb_build_object(
      'gta_id', p_gta_id,
      'review_id', v_rev.id,
      'completed_on', p_completed_on,
      'method', v_method,
      'next_review_id', v_next,
      'removed_days', to_jsonb(v_removed)
    )
  );

  return jsonb_build_object(
    'review_id', v_rev.id,
    'next_review_id', v_next,
    'removed_days', to_jsonb(v_removed)
  );
end;
$function$;

create or replace function public.undo_unbooked_review(p_review_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_today date := (now() at time zone 'Europe/London')::date;
  v_rev public.reviews%rowtype;
  v_next public.reviews%rowtype;
  v_pack public.review_packs%rowtype;
  v_next_pack public.review_packs%rowtype;
  v_from text;
  v_stop public.review_day_stops%rowtype;
  v_on date;
begin
  perform public.review_plan_require_writer();
  select * into v_rev from public.reviews as r where r.id = p_review_id for update;
  if not found then
    raise exception 'Review not found' using errcode = 'P0002';
  end if;
  if v_rev.status <> 'completed' or v_rev.actual_on is null then
    raise exception 'Only a completed review can be undone' using errcode = '23514';
  end if;
  if v_rev.actual_on < v_today - 7 then
    raise exception 'This review can only be undone within 7 days' using errcode = '23514';
  end if;
  v_on := v_rev.actual_on;

  select * into v_next
    from public.reviews as r
   where r.gta_id = v_rev.gta_id
     and r.status = 'open'
     and r.id <> v_rev.id
   order by r.created_at desc
   limit 1
   for update;
  if not found then
    raise exception 'The next review has already changed, so this cannot be undone' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.review_bookings as b where b.review_id = v_next.id
  ) then
    raise exception 'The next review has already been booked, so this cannot be undone' using errcode = '23514';
  end if;

  select * into v_next_pack from public.review_packs as p where p.review_id = v_next.id for update;
  if not found or v_next_pack.stage <> 'waiting' then
    raise exception 'The next review has already moved on, so this cannot be undone' using errcode = '23514';
  end if;
  if exists (
    select 1
      from public.review_pack_events as e
     where e.pack_id = v_next_pack.id
       and e.event_type <> 'created'
  ) then
    raise exception 'The next review has already moved on, so this cannot be undone' using errcode = '23514';
  end if;

  select * into v_pack from public.review_packs as p where p.review_id = v_rev.id for update;
  if found then
    select e.from_stage into v_from
      from public.review_pack_events as e
     where e.pack_id = v_pack.id
       and e.event_type = 'completed'
     order by e.seq desc
     limit 1;
    update public.review_packs as p
       set stage = coalesce(v_from, 'waiting')
     where p.id = v_pack.id;
  end if;

  update public.reviews as r
     set status = 'open',
         actual_on = null
   where r.id = v_rev.id;

  -- The next review can only be open or completed, so it has to be deleted.
  -- Its created event is append-only, so the trigger is lifted for that one pack.
  alter table public.review_pack_events disable trigger review_pack_events_no_update_delete;
  delete from public.review_pack_events as e where e.pack_id = v_next_pack.id;
  alter table public.review_pack_events enable trigger review_pack_events_no_update_delete;

  delete from public.review_holds as h where h.review_id = v_next.id;
  delete from public.review_plan_moves as m where m.review_id = v_next.id;
  delete from public.review_packs as p where p.id = v_next_pack.id;
  delete from public.reviews as r where r.id = v_next.id;

  select * into v_stop
    from public.review_day_stops as s
   where s.date_on = v_on
     and s.gta_id = v_rev.gta_id
   for update;
  if found then
    if v_stop.arrive_minutes is null and v_stop.leave_minutes is null and v_stop.pinned is not true and v_stop.verified is not true then
      delete from public.review_day_stops as s where s.id = v_stop.id;
    else
      update public.review_day_stops as s
         set completed = false
       where s.id = v_stop.id;
    end if;
  end if;

  perform public.review_plan_audit(
    'review',
    v_rev.id::text,
    'unbooked_undone',
    format('Completed review for %s on %s was undone', v_rev.gta_id, v_on),
    jsonb_build_object('gta_id', v_rev.gta_id, 'review_id', v_rev.id, 'completed_on', v_on, 'removed_next_review_id', v_next.id)
  );
end;
$function$;

-- A later save of the driving route must leave a completed stop where it is.
create or replace function public.apply_review_day_route(p_date date, p_stops jsonb)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_ids text[];
  v_item jsonb;
  v_gta text;
  v_arrive double precision;
  v_leave double precision;
  v_ord int := 0;
begin
  perform public.review_plan_require_writer();
  if p_date is null then
    raise exception 'A date is required' using errcode = '22023';
  end if;
  select coalesce(array_agg(item->>'gta_id'), '{}')
    into v_ids
    from jsonb_array_elements(coalesce(p_stops, '[]'::jsonb)) as item;
  if exists (select 1 from unnest(v_ids) as i where i is null or btrim(i) = '') then
    raise exception 'Each stop needs a learner' using errcode = '22023';
  end if;
  if (select count(*) from unnest(v_ids) as i) <> (select count(distinct i) from unnest(v_ids) as i) then
    raise exception 'Each learner can be pinned once per day' using errcode = '22023';
  end if;
  perform public.review_day_ensure(p_date);
  update public.review_day_stops as s
     set pinned = false
   where s.date_on = p_date
     and s.pinned
     and s.completed is not true
     and s.gta_id <> all (v_ids);
  for v_item in select item from jsonb_array_elements(coalesce(p_stops, '[]'::jsonb)) as item
  loop
    v_gta := v_item->>'gta_id';
    if exists (
      select 1 from public.review_day_stops as s
       where s.date_on = p_date and s.gta_id = v_gta and s.completed
    ) then
      continue;
    end if;
    v_arrive := round((v_item->>'arrive')::numeric)::double precision;
    v_leave := round((v_item->>'leave')::numeric)::double precision;
    if (v_arrive is null) <> (v_leave is null) then
      raise exception 'Give both arrive and leave, or neither' using errcode = '22023';
    end if;
    insert into public.review_day_stops as s (date_on, gta_id, pinned, sort_order, arrive_minutes, leave_minutes, pinned_at)
    values (p_date, v_gta, true, v_ord, v_arrive, v_leave, now())
    on conflict (date_on, gta_id) do update set
      pinned = true,
      excluded = false,
      sort_order = excluded.sort_order,
      arrive_minutes = excluded.arrive_minutes,
      leave_minutes = excluded.leave_minutes,
      pinned_at = case
        when s.pinned and s.pinned_at is not null then s.pinned_at
        else excluded.pinned_at
      end;
    perform public.review_plan_audit(
      'review_day_stop',
      p_date::text || '/' || v_gta,
      'times_set',
      format('Times for %s on %s set', v_gta, p_date),
      jsonb_build_object('date_on', p_date, 'gta_id', v_gta, 'arrive', v_arrive, 'leave', v_leave)
    );
    v_ord := v_ord + 1;
  end loop;
  perform public.review_plan_audit(
    'review_day',
    p_date::text,
    'pins_set',
    format('Pinned %s learner(s) on %s', cardinality(v_ids), p_date),
    jsonb_build_object('date_on', p_date, 'gta_ids', v_ids)
  );
end;
$function$;

revoke all on function public.record_unbooked_review(text, date, text, text) from public, anon;
revoke all on function public.undo_unbooked_review(uuid) from public, anon;
revoke all on function public.apply_review_day_route(date, jsonb) from public, anon;
grant execute on function public.record_unbooked_review(text, date, text, text) to authenticated, service_role;
grant execute on function public.undo_unbooked_review(uuid) to authenticated, service_role;
grant execute on function public.apply_review_day_route(date, jsonb) to authenticated, service_role;
