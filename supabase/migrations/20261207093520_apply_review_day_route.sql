-- NOT APPLIED. Reiss approves, then this is run by hand.
-- One transaction for what the plan page used to do as set_review_day_pins
-- plus one set_review_day_stop_times call per stop.
-- SECURITY DEFINER and search_path match those functions. Grants match them too.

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
     and s.gta_id <> all (v_ids);
  for v_item in select item from jsonb_array_elements(coalesce(p_stops, '[]'::jsonb)) as item
  loop
    v_gta := v_item->>'gta_id';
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

revoke all on function public.apply_review_day_route(date, jsonb) from public, anon;
grant execute on function public.apply_review_day_route(date, jsonb) to authenticated, service_role;
