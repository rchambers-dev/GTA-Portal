-- NOT APPLIED. Do not run this against the live database.
-- complete_review_day currently raises 'Pick at least one learner' (22023)
-- when p_gta_ids is empty. A day that only has completed reviews has no
-- planned stops to send. An empty list now only stamps the day completed.
-- Reviews and stops are left as they are, so undoing a completed review
-- still uses undo_unbooked_review and is unchanged.
-- The day does not have to be accepted. A future date is still refused.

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
  if p_date > (now() at time zone 'Europe/London')::date then
    raise exception 'A future day cannot be completed' using errcode = '23514';
  end if;
  insert into public.review_days (date_on) values (p_date) on conflict (date_on) do nothing;
  if cardinality(v_ids) = 0 then
    update public.review_days
       set completed_at = coalesce(completed_at, now()),
           completed_by = coalesce(completed_by, v_uid)
     where date_on = p_date;
    perform public.review_plan_audit(
      'review_day',
      p_date::text,
      'completed',
      format('Day %s completed with no planned stops', p_date),
      jsonb_build_object('date_on', p_date, 'gta_ids', v_ids)
    );
    return;
  end if;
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
