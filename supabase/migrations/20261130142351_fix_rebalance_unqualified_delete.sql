-- Fix Mark route completed: "The plan could not be saved."
-- Root cause (30 Nov 2026, production cjtgjxgghfiskqnuttzd):
--   public.rebalance_review_weeks does `delete from _rebalance_before` with no WHERE.
--   PostgREST sessions load safeupdate (authenticator.session_preload_libraries),
--   which raises SQLSTATE 21000 "DELETE requires a WHERE clause".
--   complete_review always calls rebalance_review_weeks(true), so every completion
--   (and any other apply-path that calls this RPC) fails at that line.
--   Truncate is already used for the sibling temp table _rebalance_load.
--
-- Also: complete_review_day currently calls review_day_ensure, which runs
--   assert_bookable_day. That did not cause today's 400s (the day was bookable;
--   the stack reached rebalance). But Reiss's rule is that completing a day
--   must work on an accepted or locked day, and undo returns it to Route accepted.
--   So complete_review_day should create the review_days row if missing without
--   asserting the calendar is still bookable.

create or replace function public.rebalance_review_weeks(p_apply boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_max int;
  v_early int;
  v_late int;
  v_today date := (now() at time zone 'Europe/London')::date;
  v_current date := date_trunc('week', v_today)::date;
  v_week date;
  v_count int;
  v_rec record;
  v_target date;
  v_day date;
  v_dow int;
  v_moves jsonb := '[]'::jsonb;
  v_weeks jsonb := '[]'::jsonb;
  v_before int;
  v_room int;
begin
  select max_reviews_per_week, earliest_move_weeks, latest_move_weeks
    into v_max, v_early, v_late from public.review_settings where id;
  v_max := coalesce(v_max, 25);
  v_early := coalesce(v_early, 8);
  v_late := coalesce(v_late, 12);

  create temp table if not exists _rebalance_load (week_on date primary key, total int) on commit drop;
  truncate _rebalance_load;
  insert into _rebalance_load (week_on, total)
  select date_trunc('week', r.planned_on)::date, count(*)::int
  from public.reviews r
  where r.status = 'open' and r.planned_on is not null
  group by 1;
  create temp table if not exists _rebalance_before (week_on date primary key, total int) on commit drop;
  truncate _rebalance_before;
  insert into _rebalance_before select * from _rebalance_load;

  for v_week in select week_on from _rebalance_load where total > v_max and week_on > v_current order by week_on loop
    for v_rec in
      select r.id, r.gta_id, r.planned_on, max(c.actual_on) as last_on
      from public.reviews r
      join public.reviews c on c.gta_id = r.gta_id and c.status = 'completed'
      where r.status = 'open' and date_trunc('week', r.planned_on)::date = v_week
        and r.planned_on >= v_today
        and not public.review_is_immovable(r.id, r.gta_id)
      group by r.id, r.gta_id, r.planned_on
      order by max(c.actual_on) asc nulls last, r.gta_id
    loop
      if (select total from _rebalance_load where week_on = v_week) <= v_max then exit; end if;
      v_target := null;
      v_day := null;
      for v_target in
        select week_on from generate_series(v_week - 7, greatest(v_current + 7, coalesce(v_rec.last_on, v_today) + (v_early * 7)), interval '-7 days') d(week_on)
      loop
        if public.week_is_excluded(v_target, v_rec.gta_id) then continue; end if;
        if v_rec.last_on is not null and v_target < v_rec.last_on + (v_early * 7) then continue; end if;
        select total into v_room from _rebalance_load where week_on = v_target;
        if coalesce(v_room, 0) >= v_max then continue; end if;
        v_dow := extract(isodow from v_rec.planned_on)::int;
        v_day := v_target + (v_dow - 1);
        if not public.is_open_day(v_day, v_rec.gta_id) then
          select min(d)::date into v_day from generate_series(v_target, v_target + 6, interval '1 day') d
          where public.is_open_day(d::date, v_rec.gta_id);
        end if;
        exit when v_day is not null;
      end loop;
      if v_day is null then continue; end if;
      v_moves := v_moves || jsonb_build_array(jsonb_build_object(
        'reviewId', v_rec.id, 'gtaId', v_rec.gta_id,
        'name', (select btrim(coalesce(a.first_name, '') || ' ' || coalesce(a.last_name, '')) from public.apprentices a where a.gta_id = v_rec.gta_id),
        'from', v_rec.planned_on, 'to', v_day, 'reason', 'weekly_limit'));
      update _rebalance_load set total = total - 1 where week_on = v_week;
      insert into _rebalance_load (week_on, total) values (date_trunc('week', v_day)::date, 1)
      on conflict (week_on) do update set total = _rebalance_load.total + 1;
      if p_apply then
        update public.reviews set planned_on = v_day where id = v_rec.id;
        insert into public.review_plan_moves (review_id, gta_id, from_on, to_on, reason, detail, actor)
        values (v_rec.id, v_rec.gta_id, v_rec.planned_on, v_day, 'weekly_limit', 'Moved to keep the week within the limit', (select auth.uid()));
      end if;
    end loop;

    for v_rec in
      select r.id, r.gta_id, r.planned_on, max(c.actual_on) as last_on
      from public.reviews r
      join public.reviews c on c.gta_id = r.gta_id and c.status = 'completed'
      where r.status = 'open' and date_trunc('week', r.planned_on)::date = v_week
        and r.planned_on >= v_today
        and not public.review_is_immovable(r.id, r.gta_id)
        and not exists (select 1 from jsonb_array_elements(v_moves) m where (m->>'reviewId')::uuid = r.id)
      group by r.id, r.gta_id, r.planned_on
      order by max(c.actual_on) desc nulls last, r.gta_id
    loop
      if (select total from _rebalance_load where week_on = v_week) <= v_max then exit; end if;
      v_day := null;
      for v_target in
        select week_on from generate_series(v_week + 7, coalesce(v_rec.last_on, v_today) + (v_late * 7), interval '7 days') d(week_on)
      loop
        if public.week_is_excluded(v_target, v_rec.gta_id) then continue; end if;
        if v_rec.last_on is not null and v_target > v_rec.last_on + (v_late * 7) then continue; end if;
        select total into v_room from _rebalance_load where week_on = v_target;
        if coalesce(v_room, 0) >= v_max then continue; end if;
        v_dow := extract(isodow from v_rec.planned_on)::int;
        v_day := v_target + (v_dow - 1);
        if not public.is_open_day(v_day, v_rec.gta_id) then
          select min(d)::date into v_day from generate_series(v_target, v_target + 6, interval '1 day') d
          where public.is_open_day(d::date, v_rec.gta_id);
        end if;
        exit when v_day is not null;
      end loop;
      if v_day is null then continue; end if;
      v_moves := v_moves || jsonb_build_array(jsonb_build_object(
        'reviewId', v_rec.id, 'gtaId', v_rec.gta_id,
        'name', (select btrim(coalesce(a.first_name, '') || ' ' || coalesce(a.last_name, '')) from public.apprentices a where a.gta_id = v_rec.gta_id),
        'from', v_rec.planned_on, 'to', v_day, 'reason', 'weekly_limit'));
      update _rebalance_load set total = total - 1 where week_on = v_week;
      insert into _rebalance_load (week_on, total) values (date_trunc('week', v_day)::date, 1)
      on conflict (week_on) do update set total = _rebalance_load.total + 1;
      if p_apply then
        update public.reviews set planned_on = v_day where id = v_rec.id;
        insert into public.review_plan_moves (review_id, gta_id, from_on, to_on, reason, detail, actor)
        values (v_rec.id, v_rec.gta_id, v_rec.planned_on, v_day, 'weekly_limit', 'Moved to keep the week within the limit', (select auth.uid()));
      end if;
    end loop;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object(
    'week', w.week_on,
    'before', coalesce(b.total, 0),
    'after', coalesce(a.total, 0),
    'excluded', public.week_is_excluded(w.week_on, null),
    'closed', (
      select string_agg(distinct c.name, ', ')
      from public.calendar_closures c
      where c.removed_at is null
        and daterange(c.starts_on, c.ends_on, '[]') && daterange(w.week_on, w.week_on + 6, '[]')
    )
  ) order by w.week_on), '[]'::jsonb)
  into v_weeks
  from generate_series(0, 15) as n(step)
  cross join lateral (select (v_current + (n.step * 7))::date as week_on) as w
  left join _rebalance_before b on b.week_on = w.week_on
  left join _rebalance_load a on a.week_on = w.week_on;
  return jsonb_build_object('max', v_max, 'weeks', v_weeks, 'moves', v_moves, 'applied', p_apply);
end;
$function$;

-- Defensive product-rule change (not what caused today's 400s):
-- complete an already-planned day without asserting it is still bookable.
create or replace function public.complete_review_day(p_date date, p_gta_ids text[])
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_ids text[] := coalesce(p_gta_ids, '{}');
  v_id text;
  v_rev uuid;
begin
  perform public.review_plan_require_writer();
  if cardinality(v_ids) = 0 then
    raise exception 'Pick at least one learner' using errcode = '22023';
  end if;
  if p_date > (now() at time zone 'Europe/London')::date then
    raise exception 'A future day cannot be completed' using errcode = '23514';
  end if;
  insert into public.review_days (date_on) values (p_date) on conflict (date_on) do nothing;
  foreach v_id in array v_ids loop
    select r.id into v_rev from public.reviews r where r.gta_id = v_id and r.status = 'open';
    if v_rev is null then
      raise exception 'Learner % has no open review to complete', v_id using errcode = 'P0002';
    end if;
    perform public.complete_review(v_rev, p_date);
    insert into public.review_day_stops (date_on, gta_id, completed) values (p_date, v_id, true)
    on conflict (date_on, gta_id) do update set completed = true;
  end loop;
  update public.review_days set completed_at = coalesce(completed_at, now()), completed_by = coalesce(completed_by, v_uid) where date_on = p_date;
  perform public.review_plan_audit('review_day', p_date::text, 'completed', format('%s learner(s) completed on %s', cardinality(v_ids), p_date),
    jsonb_build_object('date_on', p_date, 'gta_ids', v_ids));
end;
$function$;
