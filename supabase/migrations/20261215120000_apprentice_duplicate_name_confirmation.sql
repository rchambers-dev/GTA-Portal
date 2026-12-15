-- Not applied to the live Portal database.
-- Reiss Chambers must approve this file before anyone runs it.
-- Existing apprentice rows are left as they are. Names are not unique:
-- two people may share a first and last name when the insert says so.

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

alter table public.apprentices
  add column if not exists duplicate_name_confirmed boolean not null default false;

comment on column public.apprentices.duplicate_name_confirmed is
  'True only when the person adding this row confirmed that the same first and last name is a different person. Default false. Existing rows stay false. This is not a unique constraint.';

-- Supports the insert check. Not unique, so the confirmed duplicates already
-- stored, and any later confirmed duplicate, remain valid.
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
as $$
declare
  v_first text := public.normalise_apprentice_name(new.first_name);
  v_last text := public.normalise_apprentice_name(new.last_name);
  v_match text;
begin
  if v_first = '' or v_last = '' then
    return new;
  end if;

  -- Serialise inserts of this name so two unconfirmed inserts cannot both pass.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_first || '|' || v_last));

  if coalesce(new.duplicate_name_confirmed, false) then
    return new;
  end if;

  select a.gta_id
    into v_match
  from public.apprentices a
  where public.normalise_apprentice_name(a.first_name) = v_first
    and public.normalise_apprentice_name(a.last_name) = v_last
    and a.is_test = false
  limit 1;

  if v_match is not null then
    raise exception 'An apprentice with this first and last name already exists (apprentice_duplicate_name_unconfirmed). Confirm this is a different person before adding another record.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

comment on function public.apprentices_reject_unconfirmed_duplicate_name() is
  'Blocks a new apprentice when a non-test apprentice already has the same first and last name, unless duplicate_name_confirmed is true. Runs as definer so row security cannot hide an existing name. Does not change existing rows and does not make the name unique.';

drop trigger if exists apprentices_reject_unconfirmed_duplicate_name on public.apprentices;
create trigger apprentices_reject_unconfirmed_duplicate_name
before insert on public.apprentices
for each row
execute function public.apprentices_reject_unconfirmed_duplicate_name();

revoke all on function public.normalise_apprentice_name(text) from public, anon, authenticated;
revoke all on function public.apprentices_reject_unconfirmed_duplicate_name() from public, anon, authenticated;
grant execute on function public.apprentices_reject_unconfirmed_duplicate_name() to authenticated, service_role;
