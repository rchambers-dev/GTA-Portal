-- Not applied to the live Portal database.
-- Reiss Chambers must approve this file before anyone runs it.
-- Filename to use when it is applied: 20261215120000_apprentice_duplicate_name_confirmation.sql
-- Existing apprentice rows are left as they are. Names are not unique.
-- A column on the row is not confirmation. Only
-- insert_apprentice_as_different_person() and
-- update_apprentice_as_different_person() may allow a shared name, and only
-- for the name they just permitted in this transaction.

-- Same comparison as normaliseApprenticeName in
-- src/features/administration/domain/apprentice-record.ts:
-- trim, turn a non-breaking space into a normal space, collapse repeated
-- whitespace, then lower-case. Middle names are not part of the comparison.
create or replace function public.normalise_apprentice_name(p_value text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(
    regexp_replace(
      btrim(replace(coalesce(p_value, ''), chr(160), ' ')),
      '[[:space:]]+',
      ' ',
      'g'
    )
  );
$$;

comment on function public.normalise_apprentice_name(text) is
  'Comparison key for an apprentice first or last name. Not a unique key.';

-- One-time permit created inside insert_apprentice_as_different_person.
-- Authenticated clients cannot write this table, so they cannot forge a permit.
create table if not exists public.apprentice_duplicate_name_permits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name_key text not null,
  created_at timestamptz not null default now()
);

comment on table public.apprentice_duplicate_name_permits is
  'Short-lived proof that a confirmation function allowed this exact name. Not written by a table insert or update.';

alter table public.apprentice_duplicate_name_permits enable row level security;

revoke all on table public.apprentice_duplicate_name_permits from public, anon, authenticated, service_role;

-- Supports the insert check. Not unique, so confirmed duplicates remain valid.
create index if not exists apprentices_normalised_name_idx
  on public.apprentices (
    public.normalise_apprentice_name(first_name),
    public.normalise_apprentice_name(last_name)
  )
  where is_test = false;

create or replace function public.apprentices_reject_unconfirmed_duplicate_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $guard$
declare
  v_first text := public.normalise_apprentice_name(new.first_name);
  v_last text := public.normalise_apprentice_name(new.last_name);
  v_token text;
  v_permitted boolean := false;
begin
  if v_first = '' or v_last = '' then
    return new;
  end if;

  -- A rename that keeps the same name, and any change that leaves the row a
  -- test apprentice, does not create a new visible duplicate.
  if tg_op = 'UPDATE' then
    if public.normalise_apprentice_name(old.first_name) = v_first
       and public.normalise_apprentice_name(old.last_name) = v_last
       and not (old.is_test is true and new.is_test is not true) then
      return new;
    end if;
    if new.is_test is true then
      return new;
    end if;
  end if;

  -- Serialise writes of this name so two unconfirmed writes cannot both pass.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_first || '|' || v_last));

  if not exists (
    select 1
    from public.apprentices a
    where public.normalise_apprentice_name(a.first_name) = v_first
      and public.normalise_apprentice_name(a.last_name) = v_last
      and a.is_test = false
      and a.gta_id is distinct from new.gta_id
  ) then
    return new;
  end if;

  -- A value on the row is ignored. The permit row is the only confirmation.
  v_token := nullif(pg_catalog.current_setting('gta.apprentice_duplicate_confirmed', true), '');
  if v_token is not null then
    begin
      select exists (
        select 1
        from public.apprentice_duplicate_name_permits p
        where p.id = v_token::uuid
          and p.name_key = v_first || '|' || v_last
          and p.user_id is not distinct from (select auth.uid())
      )
      into v_permitted;
    exception
      when invalid_text_representation then
        v_permitted := false;
    end;
  end if;

  if v_permitted then
    return new;
  end if;

  raise exception 'An apprentice with this first and last name already exists (apprentice_duplicate_name_unconfirmed). Confirm this is a different person before adding another record.'
    using errcode = 'P0001';
end;
$guard$;

comment on function public.apprentices_reject_unconfirmed_duplicate_name() is
  'Blocks an insert or a rename when another non-test apprentice already has the same first and last name, unless this transaction holds a permit for that exact name. Also blocks turning a test apprentice into a real record when that would show the same name. Ignores any column on the row. Does not change existing rows by itself and does not make the name unique.';

drop trigger if exists apprentices_reject_unconfirmed_duplicate_name on public.apprentices;
create trigger apprentices_reject_unconfirmed_duplicate_name
before insert or update of first_name, last_name, is_test on public.apprentices
for each row
execute function public.apprentices_reject_unconfirmed_duplicate_name();

create or replace function public.insert_apprentice_as_different_person(
  p_first_name text,
  p_middle_names text,
  p_last_name text,
  p_email text,
  p_phone text,
  p_programme_id uuid,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $insert$
declare
  v_uid uuid := (select auth.uid());
  v_first text := public.normalise_apprentice_name(p_first_name);
  v_last text := public.normalise_apprentice_name(p_last_name);
  v_permit uuid;
  v_row public.apprentices;
begin
  if v_uid is null or not public.has_portal_role('Administrator', 'Management') then
    raise exception 'Administrator or Management role required' using errcode = '42501';
  end if;

  insert into public.apprentice_duplicate_name_permits (user_id, name_key)
  values (v_uid, v_first || '|' || v_last)
  returning id into v_permit;

  perform set_config('gta.apprentice_duplicate_confirmed', v_permit::text, true);

  insert into public.apprentices (
    first_name, middle_names, last_name, email, phone, programme_id, status
  )
  values (
    p_first_name, p_middle_names, p_last_name, p_email, p_phone, p_programme_id, p_status
  )
  returning * into v_row;

  delete from public.apprentice_duplicate_name_permits where id = v_permit;

  return pg_catalog.jsonb_build_object(
    'gta_id', v_row.gta_id,
    'first_name', v_row.first_name,
    'middle_names', v_row.middle_names,
    'last_name', v_row.last_name,
    'email', v_row.email,
    'phone', v_row.phone,
    'programme_id', v_row.programme_id,
    'status', v_row.status,
    'created_at', v_row.created_at,
    'updated_at', v_row.updated_at
  );
end;
$insert$;

comment on function public.insert_apprentice_as_different_person(text, text, text, text, text, uuid, text) is
  'Saves an apprentice after Add apprentice confirmed this is a different person. A direct insert cannot call this check by setting a column.';

create or replace function public.update_apprentice_as_different_person(
  p_gta_id text,
  p_first_name text,
  p_last_name text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $rename$
declare
  v_uid uuid := (select auth.uid());
  v_first text := public.normalise_apprentice_name(p_first_name);
  v_last text := public.normalise_apprentice_name(p_last_name);
  v_permit uuid;
  v_row public.apprentices;
begin
  if v_uid is null or not public.has_portal_role('Administrator', 'Management') then
    raise exception 'Administrator or Management role required' using errcode = '42501';
  end if;
  if p_gta_id is null or btrim(p_gta_id) = '' then
    raise exception 'That apprentice could not be found.' using errcode = 'P0002';
  end if;

  insert into public.apprentice_duplicate_name_permits (user_id, name_key)
  values (v_uid, v_first || '|' || v_last)
  returning id into v_permit;

  perform set_config('gta.apprentice_duplicate_confirmed', v_permit::text, true);

  update public.apprentices
     set first_name = p_first_name,
         last_name = p_last_name
   where gta_id = p_gta_id
  returning * into v_row;

  if not found then
    raise exception 'That apprentice could not be found.' using errcode = 'P0002';
  end if;

  delete from public.apprentice_duplicate_name_permits where id = v_permit;

  return pg_catalog.jsonb_build_object(
    'gta_id', v_row.gta_id,
    'first_name', v_row.first_name,
    'last_name', v_row.last_name
  );
end;
$rename$;

comment on function public.update_apprentice_as_different_person(text, text, text) is
  'Renames an apprentice after an explicit confirmation that the shared name is a different person. A direct update cannot forge that confirmation.';

revoke all on function public.normalise_apprentice_name(text) from public, anon;
grant execute on function public.normalise_apprentice_name(text) to authenticated, service_role;
revoke all on function public.apprentices_reject_unconfirmed_duplicate_name() from public, anon, authenticated;
revoke all on function public.insert_apprentice_as_different_person(text, text, text, text, text, uuid, text) from public, anon;
revoke all on function public.update_apprentice_as_different_person(text, text, text) from public, anon;
grant execute on function public.apprentices_reject_unconfirmed_duplicate_name() to authenticated, service_role;
grant execute on function public.insert_apprentice_as_different_person(text, text, text, text, text, uuid, text) to authenticated, service_role;
grant execute on function public.update_apprentice_as_different_person(text, text, text) to authenticated, service_role;
