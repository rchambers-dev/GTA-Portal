-- NOT APPLIED. Reiss approves, then this is run by hand.
-- Website sign-ups stay pending until a member of staff confirms them.
-- Staff email each person themselves. Nothing here sends email.
-- The bookings column already defaults to pending. These two functions
-- were inserting confirmed, which is what this replaces.
-- Exhibitor vehicles can also carry a colour from the website.

alter table public.open_day_booking_vehicles
  add column if not exists colour text;

create or replace function public.submit_open_day_exhibitor_booking(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_day public.open_days%rowtype;
  v_booking_id uuid;
  v_vehicle jsonb;
  v_vehicle_id uuid;
  v_reg text;
  v_i integer := 0;
  v_vehicles jsonb := '[]'::jsonb;
  v_phone text;
begin
  if p_payload is null then
    raise exception 'Missing payload' using errcode = '22023';
  end if;

  if btrim(coalesce(p_payload->>'first_name', '')) = ''
     or btrim(coalesce(p_payload->>'last_name', '')) = '' then
    raise exception 'Enter a first name and last name.' using errcode = '22023';
  end if;
  if not public.open_day_valid_email(p_payload->>'email') then
    raise exception 'Enter a valid email address.' using errcode = '22023';
  end if;
  v_phone := public.open_day_normalise_uk_phone(p_payload->>'phone');
  if v_phone is null then
    raise exception 'Enter a UK phone number (11 digits, e.g. 01302 123456).' using errcode = '22023';
  end if;
  perform public.open_day_assert_submit_rate(
    p_payload->>'email',
    nullif(btrim(coalesce(p_payload->>'client_key', '')), '')
  );

  select * into v_day
  from public.open_days
  where id = (p_payload->>'open_day_id')::uuid
  for update;

  if not found then
    raise exception 'Open Day not found' using errcode = 'P0002';
  end if;
  if not public.open_day_accepts_bookings(
    v_day.status, v_day.bookings_open, v_day.bookings_open_from, v_day.bookings_open_until
  ) then
    raise exception 'Open Day bookings are currently closed.' using errcode = 'P0001';
  end if;

  if coalesce(p_payload->>'terms_accepted', 'false') <> 'true' then
    raise exception 'Terms must be accepted' using errcode = '23514';
  end if;
  if jsonb_typeof(p_payload->'vehicles') is distinct from 'array'
     or jsonb_array_length(p_payload->'vehicles') < 1 then
    raise exception 'At least one vehicle is required' using errcode = '23514';
  end if;

  insert into public.open_day_bookings (
    open_day_id, booking_type, status,
    first_name, last_name, email, phone,
    marketing_consent, calendar_invite_requested, terms_accepted, source
  ) values (
    v_day.id,
    'exhibitor',
    'pending',
    p_payload->>'first_name',
    p_payload->>'last_name',
    p_payload->>'email',
    v_phone,
    coalesce((p_payload->>'marketing_consent')::boolean, false),
    coalesce((p_payload->>'calendar_invite_requested')::boolean, false),
    true,
    coalesce(nullif(p_payload->>'source', ''), 'website')
  )
  returning id into v_booking_id;

  for v_vehicle in select value from jsonb_array_elements(p_payload->'vehicles')
  loop
    v_i := v_i + 1;
    v_reg := upper(regexp_replace(btrim(coalesce(v_vehicle->>'registration', '')), '\s+', '', 'g'));
    if v_reg = '' then
      raise exception 'Each vehicle needs a registration.' using errcode = '23514';
    end if;

    insert into public.open_day_booking_vehicles (
      booking_id, open_day_id, make, model, year_text, registration,
      category, car_club, colour, sort_order
    ) values (
      v_booking_id,
      v_day.id,
      nullif(btrim(coalesce(v_vehicle->>'make', '')), ''),
      nullif(btrim(coalesce(v_vehicle->>'model', '')), ''),
      nullif(btrim(coalesce(v_vehicle->>'year', v_vehicle->>'year_text', '')), ''),
      v_reg,
      nullif(v_vehicle->>'category', ''),
      nullif(btrim(coalesce(v_vehicle->>'car_club', '')), ''),
      nullif(btrim(coalesce(v_vehicle->>'colour', '')), ''),
      v_i
    )
    returning id into v_vehicle_id;

    v_vehicles := v_vehicles || jsonb_build_array(jsonb_build_object(
      'id', v_vehicle_id,
      'registration', v_reg
    ));
  end loop;

  return jsonb_build_object(
    'ok', true,
    'booking_id', v_booking_id,
    'status', 'pending',
    'vehicles', v_vehicles
  );
exception
  when unique_violation then
    raise exception 'A booking already exists for this email or vehicle registration.' using errcode = '23505';
end;
$$;

create or replace function public.submit_open_day_trade_stand_booking(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_day public.open_days%rowtype;
  v_booking_id uuid;
  v_pkg text;
  v_phone text;
begin
  if p_payload is null then
    raise exception 'Missing payload' using errcode = '22023';
  end if;

  if btrim(coalesce(p_payload->>'first_name', '')) = ''
     or btrim(coalesce(p_payload->>'last_name', '')) = '' then
    raise exception 'Enter a first name and last name.' using errcode = '22023';
  end if;
  if not public.open_day_valid_email(p_payload->>'email') then
    raise exception 'Enter a valid email address.' using errcode = '22023';
  end if;
  v_phone := public.open_day_normalise_uk_phone(p_payload->>'phone');
  if v_phone is null then
    raise exception 'Enter a UK phone number (11 digits, e.g. 01302 123456).' using errcode = '22023';
  end if;
  perform public.open_day_assert_submit_rate(
    p_payload->>'email',
    nullif(btrim(coalesce(p_payload->>'client_key', '')), '')
  );

  select * into v_day
  from public.open_days
  where id = (p_payload->>'open_day_id')::uuid
  for update;

  if not found then
    raise exception 'Open Day not found' using errcode = 'P0002';
  end if;
  if not public.open_day_accepts_bookings(
    v_day.status, v_day.bookings_open, v_day.bookings_open_from, v_day.bookings_open_until
  ) then
    raise exception 'Open Day bookings are currently closed.' using errcode = 'P0001';
  end if;

  v_pkg := p_payload->>'space_package_id';
  if v_pkg not in ('1v_3x3', '1v_6x3', '2v_6x3') then
    raise exception 'Choose a valid space package.' using errcode = '23514';
  end if;
  if coalesce(p_payload->>'terms_accepted', 'false') <> 'true'
     or coalesce(p_payload->>'insurance_confirmed', 'false') <> 'true'
     or coalesce(p_payload->>'risk_assessment_confirmed', 'false') <> 'true' then
    raise exception 'Terms, insurance and risk assessment must be confirmed.' using errcode = '23514';
  end if;

  if v_day.capacity_trade_stands is not null then
    if (
      select count(*)
      from public.open_day_bookings b
      where b.open_day_id = v_day.id
        and b.booking_type = 'trade_stand'
        and b.status in ('pending', 'confirmed')
    ) >= v_day.capacity_trade_stands then
      raise exception 'No trade stand spaces are left for this Open Day.' using errcode = 'P0001';
    end if;
  end if;

  insert into public.open_day_bookings (
    open_day_id, booking_type, status,
    first_name, last_name, email, phone,
    marketing_consent, calendar_invite_requested, terms_accepted,
    company_name, business_type, space_package_id, vehicle_regs,
    insurance_confirmed, risk_assessment_confirmed, source
  ) values (
    v_day.id,
    'trade_stand',
    'pending',
    p_payload->>'first_name',
    p_payload->>'last_name',
    p_payload->>'email',
    v_phone,
    coalesce((p_payload->>'marketing_consent')::boolean, false),
    coalesce((p_payload->>'calendar_invite_requested')::boolean, false),
    true,
    nullif(btrim(coalesce(p_payload->>'company_name', '')), ''),
    p_payload->>'business_type',
    v_pkg,
    p_payload->>'vehicle_regs',
    true,
    true,
    coalesce(nullif(p_payload->>'source', ''), 'website')
  )
  returning id into v_booking_id;

  return jsonb_build_object(
    'ok', true,
    'booking_id', v_booking_id,
    'status', 'pending'
  );
exception
  when unique_violation then
    raise exception 'A trade stand booking already exists for this email.' using errcode = '23505';
end;
$$;

revoke all on function public.submit_open_day_exhibitor_booking(jsonb) from public;
revoke all on function public.submit_open_day_trade_stand_booking(jsonb) from public;

grant execute on function public.submit_open_day_exhibitor_booking(jsonb) to anon, authenticated, service_role;
grant execute on function public.submit_open_day_trade_stand_booking(jsonb) to anon, authenticated, service_role;
