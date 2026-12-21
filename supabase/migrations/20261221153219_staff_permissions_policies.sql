-- Structured staff page access, role/custom policies, and per-person overrides.
-- Additive only: the existing public.staff_page_access table is left in place.

create table if not exists public.portal_pages (
  key text primary key,
  category_key text not null,
  category_label text not null,
  label text not null,
  route text not null,
  supports_edit boolean not null default true,
  supports_delete boolean not null default false,
  sort_order integer not null default 0
);

create table if not exists public.access_policies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  kind text not null,
  base_role text,
  record_scope text not null default 'all',
  deletion_policy text not null default 'soft_delete',
  require_delete_confirmation boolean not null default true,
  audit_changes boolean not null default true,
  safeguarding_scope text not null default 'dsl_leads',
  permissions_admin_scope text not null default 'management_only',
  locked boolean not null default false,
  version integer not null default 1,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint access_policies_kind_check check (kind in ('role', 'custom')),
  constraint access_policies_record_scope_check check (record_scope in ('all', 'assigned', 'own')),
  constraint access_policies_deletion_policy_check check (deletion_policy in ('soft_delete', 'require_approval', 'permanent', 'block')),
  constraint access_policies_safeguarding_scope_check check (safeguarding_scope in ('dsl_leads', 'management_and_dsl', 'all_permitted')),
  constraint access_policies_permissions_admin_scope_check check (permissions_admin_scope in ('management_only'))
);

create table if not exists public.access_policy_grants (
  policy_id uuid not null references public.access_policies (id) on delete cascade,
  target_type text not null,
  target_key text not null,
  can_view boolean not null default false,
  can_edit boolean not null default false,
  can_delete boolean not null default false,
  scope_override text,
  deletion_override text,
  primary key (policy_id, target_type, target_key),
  constraint access_policy_grants_target_type_check check (target_type in ('category', 'page')),
  constraint access_policy_grants_scope_override_check check (
    scope_override is null or scope_override in ('all', 'assigned', 'own')
  ),
  constraint access_policy_grants_deletion_override_check check (
    deletion_override is null or deletion_override in ('soft_delete', 'require_approval', 'permanent', 'block')
  )
);

create table if not exists public.staff_policy_assignments (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  policy_id uuid not null references public.access_policies (id) on delete cascade,
  assigned_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (profile_id, policy_id)
);

create table if not exists public.staff_access_overrides (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null,
  target_key text not null,
  view_mode text not null default 'inherit',
  edit_mode text not null default 'inherit',
  delete_mode text not null default 'inherit',
  reason text not null default '',
  expires_at timestamptz,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint staff_access_overrides_target_type_check check (target_type in ('category', 'page')),
  constraint staff_access_overrides_view_mode_check check (view_mode in ('allow', 'deny', 'inherit')),
  constraint staff_access_overrides_edit_mode_check check (edit_mode in ('allow', 'deny', 'inherit')),
  constraint staff_access_overrides_delete_mode_check check (delete_mode in ('allow', 'deny', 'inherit'))
);

create index if not exists access_policy_grants_target_idx
  on public.access_policy_grants (target_type, target_key);
create index if not exists staff_policy_assignments_policy_id_idx
  on public.staff_policy_assignments (policy_id);
create index if not exists staff_policy_assignments_assigned_by_idx
  on public.staff_policy_assignments (assigned_by);
create index if not exists staff_access_overrides_profile_id_idx
  on public.staff_access_overrides (profile_id);
create index if not exists staff_access_overrides_granted_by_idx
  on public.staff_access_overrides (granted_by);
create index if not exists access_policies_updated_by_idx
  on public.access_policies (updated_by);
create index if not exists portal_pages_category_key_idx
  on public.portal_pages (category_key, sort_order);

drop trigger if exists touch_staff_access_overrides_updated_at on public.staff_access_overrides;
create trigger touch_staff_access_overrides_updated_at
before update on public.staff_access_overrides
for each row execute function public.touch_updated_at();

insert into public.portal_pages (key, category_key, category_label, label, route, supports_edit, supports_delete, sort_order)
values
  ('general.management-dashboard', 'general', 'General', 'Management Dashboard', '/management/dashboard', false, false, 10),
  ('general.directory', 'general', 'General', 'Directory', '/management/search', false, false, 20),
  ('general.accounts', 'general', 'General', 'Apprentice Account Setup', '/administration/accounts', true, false, 30),
  ('general.shared-drive', 'general', 'General', 'Shared Drive', '/management/shared-drive', true, false, 40),
  ('general.messages', 'general', 'General', 'Messages', '/management/messages', true, false, 50),
  ('general.safeguarding', 'general', 'General', 'Safeguarding', '/management/safeguarding', true, false, 60),
  ('apprentice.brag', 'apprentice', 'Apprentice', 'Apprentice progression BRAG', '/management/apprentice-brag', true, false, 70),
  ('apprenticeship.programmes', 'apprenticeship', 'Apprenticeship Management', 'Apprenticeships', '/management/programmes-records', true, true, 80),
  ('apprenticeship.cohorts', 'apprenticeship', 'Apprenticeship Management', 'Cohorts', '/management/cohorts', true, true, 90),
  ('apprenticeship.teaching-groups', 'apprenticeship', 'Apprenticeship Management', 'Teaching Groups', '/management/teaching-groups', true, true, 100),
  ('apprenticeship.enrolments', 'apprenticeship', 'Apprenticeship Management', 'Apprentice Enrolments', '/management/enrolments', true, true, 110),
  ('apprenticeship.add-apprentice', 'apprenticeship', 'Apprenticeship Management', 'Add apprentice', '/management/apprentices/new', true, false, 120),
  ('apprenticeship.add-garage', 'apprenticeship', 'Apprenticeship Management', 'Add garage', '/management/employers/new', true, false, 130),
  ('apprenticeship.programme-builder', 'apprenticeship', 'Apprenticeship Management', 'Programme Builder', '/management/programme-builder', true, false, 140),
  ('apprenticeship.course-builder', 'apprenticeship', 'Apprenticeship Management', 'Course Builder', '/management/course-builder', true, false, 150),
  ('apprenticeship.funding', 'apprenticeship', 'Apprenticeship Management', 'Apprentice funding (RPL / KSB)', '/management/apprentice-funding', true, false, 160),
  ('apprenticeship.tnp', 'apprenticeship', 'Apprenticeship Management', 'Apprentice TNP1', '/management/apprentice-tnp', true, false, 170),
  ('staff.records', 'staff', 'Staff Management', 'Staff Records', '/staff-records', true, true, 180),
  ('staff.closed-days', 'staff', 'Staff Management', 'Closed days', '/management/settings/closed-days', true, true, 190),
  ('staff.permissions', 'staff', 'Staff Management', 'Permissions', '/management/permissions', true, false, 200),
  ('marketing.overview', 'marketing', 'Marketing & Recruitment', 'Overview', '/management/marketing', false, false, 210),
  ('marketing.open-days', 'marketing', 'Marketing & Recruitment', 'Open days', '/management/marketing/open-days', true, true, 220),
  ('marketing.employers', 'marketing', 'Marketing & Recruitment', 'Employers & vacancies', '/management/marketing/employers', true, true, 230),
  ('marketing.calendar', 'marketing', 'Marketing & Recruitment', 'Activity calendar', '/management/marketing/calendar', false, false, 240),
  ('marketing.actions', 'marketing', 'Marketing & Recruitment', 'Actions', '/management/marketing/actions', true, true, 250),
  ('marketing.reports', 'marketing', 'Marketing & Recruitment', 'Reports', '/reports', false, false, 260),
  ('marketing.settings', 'marketing', 'Marketing & Recruitment', 'Settings', '/management/marketing/settings', true, false, 270),
  ('onboarding.overview', 'onboarding', 'Onboarding', 'Overview', '/management/onboarding', true, false, 280),
  ('onboarding.applicants', 'onboarding', 'Onboarding', 'Applicants', '/management/onboarding/candidates', true, true, 290),
  ('onboarding.interviews', 'onboarding', 'Onboarding', 'Interviews', '/management/onboarding/interviews', true, true, 300),
  ('onboarding.inductions', 'onboarding', 'Onboarding', 'Inductions', '/management/onboarding/inductions', true, false, 310),
  ('onboarding.employers', 'onboarding', 'Onboarding', 'Employers & vacancies', '/management/onboarding/employers', true, true, 320),
  ('onboarding.calendar', 'onboarding', 'Onboarding', 'Activity calendar', '/management/onboarding/calendar', true, false, 330),
  ('onboarding.actions', 'onboarding', 'Onboarding', 'Actions', '/management/onboarding/actions', true, true, 340),
  ('onboarding.reports', 'onboarding', 'Onboarding', 'Reports', '/management/onboarding/reports', false, false, 350),
  ('reviews.plan', 'reviews', 'Reviews', 'Plan', '/management/reviews/plan', true, true, 360),
  ('reviews.cycle', 'reviews', 'Reviews', 'Review cycle', '/management/reviews/cycle', true, false, 370),
  ('reviews.out', 'reviews', 'Reviews', 'Out', '/management/reviews/out', true, false, 380),
  ('reviews.archive', 'reviews', 'Reviews', 'Archive', '/management/reviews/archive', true, false, 390),
  ('reviews.analytics', 'reviews', 'Reviews', 'Analytics', '/management/reviews/analytics', false, false, 400),
  ('reviews.log', 'reviews', 'Reviews', 'Review log', '/management/reviews/log', false, false, 410),
  ('reviews.tutor-reviews', 'reviews', 'Reviews', 'Tutor reviews', '/management/reviews/tutor-reviews', true, false, 420),
  ('reviews.settings', 'reviews', 'Reviews', 'Settings', '/management/reviews/settings', true, false, 430),
  ('reviews.queue', 'reviews', 'Reviews', 'Review queue', '/reviews', true, true, 440),
  ('staff-workspace.dashboard', 'staff-workspace', 'Staff Workspace', 'Dashboard', '/staff/dashboard', false, false, 450),
  ('staff-workspace.directory', 'staff-workspace', 'Staff Workspace', 'Directory', '/staff/search', false, false, 460),
  ('staff-workspace.apprentices', 'staff-workspace', 'Staff Workspace', 'My Apprentices', '/apprentices/lifecycle', true, false, 470),
  ('staff-workspace.schedule', 'staff-workspace', 'Staff Workspace', 'Teaching Schedule', '/staff/schedule', true, false, 480),
  ('staff-workspace.delivery', 'staff-workspace', 'Staff Workspace', 'Programme delivery', '/staff/programme-delivery', true, false, 490),
  ('staff-workspace.otj', 'staff-workspace', 'Staff Workspace', 'OTJ hours', '/staff/otj-approvals', true, false, 500),
  ('staff-workspace.reviews', 'staff-workspace', 'Staff Workspace', 'Reviews', '/reviews?from=tutor', true, false, 510),
  ('mentor.progress', 'mentor', 'Progress Mentor', 'Progress Monitoring', '/workspaces/progress-mentor/progress-monitoring', true, false, 520),
  ('mentor.reviews', 'mentor', 'Progress Mentor', 'Mentor reviews', '/workspaces/progress-mentor/reviews', true, false, 530),
  ('mentor.training-plans', 'mentor', 'Progress Mentor', 'Training Plans', '/workspaces/progress-mentor/training-plans', true, false, 540),
  ('mentor.actions', 'mentor', 'Progress Mentor', 'Action Centre', '/workspaces/progress-mentor/actions', true, true, 550),
  ('mentor.employers', 'mentor', 'Progress Mentor', 'Employer Relationships', '/workspaces/progress-mentor/employers', true, false, 560),
  ('mentor.concerns', 'mentor', 'Progress Mentor', 'Employer Concerns', '/workspaces/progress-mentor/employer-concerns', true, false, 570),
  ('mentor.interventions', 'mentor', 'Progress Mentor', 'Interventions', '/workspaces/progress-mentor/interventions', true, false, 580),
  ('mentor.messages', 'mentor', 'Progress Mentor', 'Mentor messages', '/workspaces/progress-mentor/messages', true, false, 590),
  ('curriculum.overview', 'curriculum', 'Curriculum Management', 'Curriculum Overview', '/curriculum/overview', false, false, 600),
  ('curriculum.course-builder', 'curriculum', 'Curriculum Management', 'Course Builder', '/curriculum/course-builder', true, false, 610),
  ('curriculum.programme', 'curriculum', 'Curriculum Management', 'Programme Editor', '/curriculum/programme', true, false, 620),
  ('curriculum.modules', 'curriculum', 'Curriculum Management', 'Module Editor', '/curriculum/modules', true, false, 630),
  ('curriculum.resources', 'curriculum', 'Curriculum Management', 'Resource Editor', '/curriculum/resources', true, false, 640),
  ('curriculum.assessments', 'curriculum', 'Curriculum Management', 'Assessment & Answer Editor', '/curriculum/assessments', true, false, 650),
  ('curriculum.ksb', 'curriculum', 'Curriculum Management', 'KSB Mapping', '/curriculum/ksb', true, false, 660),
  ('curriculum.feedback', 'curriculum', 'Curriculum Management', 'Feedback Centre', '/curriculum/feedback', true, false, 670),
  ('curriculum.versions', 'curriculum', 'Curriculum Management', 'Version Management', '/curriculum/versions', true, false, 680),
  ('curriculum.history', 'curriculum', 'Curriculum Management', 'Publishing & Change History', '/curriculum/history', false, false, 690),
  ('quality.dashboard', 'quality', 'Quality', 'Quality Dashboard', '/quality/dashboard', false, false, 700),
  ('quality.audits', 'quality', 'Quality', 'Curriculum Audits', '/quality/audits', true, false, 710),
  ('quality.observations', 'quality', 'Quality', 'Teaching Observations', '/quality/observations', true, false, 720),
  ('quality.sampling', 'quality', 'Quality', 'Assessment Sampling', '/quality/sampling', true, false, 730),
  ('quality.compliance', 'quality', 'Quality', 'Compliance Checks', '/quality/compliance', true, false, 740),
  ('quality.findings', 'quality', 'Quality', 'Findings', '/quality/findings', true, false, 750),
  ('quality.improvements', 'quality', 'Quality', 'Improvement Actions', '/quality/improvements', true, false, 760),
  ('quality.feedback-trends', 'quality', 'Quality', 'Curriculum Feedback Trends', '/quality/feedback-trends', false, false, 770),
  ('quality.history', 'quality', 'Quality', 'Version & Change History', '/quality/history', false, false, 780)
on conflict (key) do update set
  category_key = excluded.category_key,
  category_label = excluded.category_label,
  label = excluded.label,
  route = excluded.route,
  supports_edit = excluded.supports_edit,
  supports_delete = excluded.supports_delete,
  sort_order = excluded.sort_order;

insert into public.access_policies (
  slug, name, kind, base_role, record_scope, deletion_policy, require_delete_confirmation,
  audit_changes, safeguarding_scope, permissions_admin_scope, locked, version
)
values
  ('management', 'Management', 'role', 'Management', 'all', 'soft_delete', true, true, 'management_and_dsl', 'management_only', true, 1),
  ('administrator', 'Administrator', 'role', 'Administrator', 'all', 'soft_delete', true, true, 'dsl_leads', 'management_only', true, 1),
  ('tutor', 'Tutor', 'role', 'Tutor', 'assigned', 'soft_delete', true, true, 'dsl_leads', 'management_only', true, 1)
on conflict (slug) do nothing;

create or replace function public.is_management_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and base_role = 'Management'
  );
$$;

create or replace function public.policy_grant_bits(p_policy_id uuid, p_page_key text)
returns table (
  can_view boolean,
  can_edit boolean,
  can_delete boolean,
  scope_override text,
  deletion_override text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_category text;
begin
  select category_key into v_category from public.portal_pages where key = p_page_key;
  return query
  select g.can_view, g.can_edit, g.can_delete, g.scope_override, g.deletion_override
  from public.access_policy_grants g
  where g.policy_id = p_policy_id
    and g.target_type = 'page'
    and g.target_key = p_page_key;
  if found then
    return;
  end if;
  return query
  select g.can_view, g.can_edit, g.can_delete, g.scope_override, g.deletion_override
  from public.access_policy_grants g
  where g.policy_id = p_policy_id
    and g.target_type = 'category'
    and g.target_key = v_category;
end;
$$;

create or replace function public.resolved_page_access_for(p_profile_id uuid, p_page_key text)
returns table (
  can_view boolean,
  can_edit boolean,
  can_delete boolean,
  record_scope text,
  deletion_policy text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_policy public.access_policies%rowtype;
  v_page public.portal_pages%rowtype;
  v_view boolean := false;
  v_edit boolean := false;
  v_delete boolean := false;
  v_scope text := 'all';
  v_deletion text := 'soft_delete';
  v_bits record;
  v_custom record;
  v_override public.staff_access_overrides%rowtype;
begin
  select * into v_page from public.portal_pages where key = p_page_key;
  if not found then
    return query select false, false, false, 'all'::text, 'soft_delete'::text;
    return;
  end if;

  select base_role into v_role from public.profiles where id = p_profile_id;
  select * into v_policy
  from public.access_policies
  where kind = 'role' and base_role = v_role
  limit 1;

  if found then
    v_scope := v_policy.record_scope;
    v_deletion := v_policy.deletion_policy;
    select * into v_bits from public.policy_grant_bits(v_policy.id, p_page_key);
    if found then
      v_view := coalesce(v_bits.can_view, false);
      v_edit := coalesce(v_bits.can_edit, false);
      v_delete := coalesce(v_bits.can_delete, false);
      if v_bits.scope_override in ('all', 'assigned', 'own') then
        v_scope := v_bits.scope_override;
      end if;
      if v_bits.deletion_override in ('soft_delete', 'require_approval', 'permanent', 'block') then
        v_deletion := v_bits.deletion_override;
      end if;
    end if;
  end if;

  for v_custom in
    select p.*
    from public.staff_policy_assignments a
    join public.access_policies p on p.id = a.policy_id
    where a.profile_id = p_profile_id
      and p.kind = 'custom'
  loop
    select * into v_bits from public.policy_grant_bits(v_custom.id, p_page_key);
    if found then
      v_view := v_view or coalesce(v_bits.can_view, false);
      v_edit := v_edit or coalesce(v_bits.can_edit, false);
      v_delete := v_delete or coalesce(v_bits.can_delete, false);
      if v_bits.scope_override in ('all', 'assigned', 'own') then
        if v_bits.scope_override = 'all' or (v_bits.scope_override = 'assigned' and v_scope = 'own') then
          v_scope := v_bits.scope_override;
        end if;
      elsif v_custom.record_scope = 'all' or (v_custom.record_scope = 'assigned' and v_scope = 'own') then
        v_scope := v_custom.record_scope;
      end if;
      if v_bits.deletion_override in ('soft_delete', 'require_approval', 'permanent', 'block') then
        v_deletion := v_bits.deletion_override;
      end if;
    end if;
  end loop;

  for v_override in
    select *
    from public.staff_access_overrides
    where profile_id = p_profile_id
      and (expires_at is null or expires_at > now())
      and (
        (target_type = 'category' and target_key = v_page.category_key)
        or (target_type = 'page' and target_key = p_page_key)
      )
    order by case when target_type = 'category' then 0 else 1 end
  loop
    if v_override.view_mode = 'allow' then v_view := true;
    elsif v_override.view_mode = 'deny' then v_view := false;
    end if;
    if v_override.edit_mode = 'allow' then v_edit := true;
    elsif v_override.edit_mode = 'deny' then v_edit := false;
    end if;
    if v_override.delete_mode = 'allow' then v_delete := true;
    elsif v_override.delete_mode = 'deny' then v_delete := false;
    end if;
  end loop;

  if not v_view then
    v_edit := false;
    v_delete := false;
  end if;
  if not v_page.supports_edit then v_edit := false; end if;
  if not v_page.supports_delete then v_delete := false; end if;

  return query select v_view, v_edit, v_delete, v_scope, v_deletion;
end;
$$;

create or replace function public.has_page_access(page_key text, action text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_row record;
begin
  if (select auth.uid()) is null then
    return false;
  end if;
  select * into v_row from public.resolved_page_access_for((select auth.uid()), page_key);
  if action = 'view' then return coalesce(v_row.can_view, false); end if;
  if action = 'edit' then return coalesce(v_row.can_view, false) and coalesce(v_row.can_edit, false); end if;
  if action = 'delete' then return coalesce(v_row.can_view, false) and coalesce(v_row.can_delete, false); end if;
  return false;
end;
$$;

create or replace function public.page_scope(page_key text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_row record;
begin
  if (select auth.uid()) is null then
    return 'own';
  end if;
  select * into v_row from public.resolved_page_access_for((select auth.uid()), page_key);
  return coalesce(v_row.record_scope, 'own');
end;
$$;

create or replace function public.my_effective_page_access()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_result jsonb := '{}'::jsonb;
  v_page record;
  v_row record;
begin
  if v_uid is null then
    return v_result;
  end if;
  for v_page in select key from public.portal_pages order by sort_order loop
    select * into v_row from public.resolved_page_access_for(v_uid, v_page.key);
    v_result := v_result || jsonb_build_object(
      v_page.key,
      jsonb_build_object(
        'pageKey', v_page.key,
        'view', coalesce(v_row.can_view, false),
        'edit', coalesce(v_row.can_edit, false),
        'delete', coalesce(v_row.can_delete, false),
        'scope', coalesce(v_row.record_scope, 'own'),
        'deletionPolicy', coalesce(v_row.deletion_policy, 'soft_delete')
      )
    );
  end loop;
  return v_result;
end;
$$;

create or replace function public.protect_management_permissions_grant()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_slug text;
begin
  select slug into v_slug from public.access_policies where id = coalesce(new.policy_id, old.policy_id);
  if v_slug = 'management' and coalesce(new.target_key, old.target_key) = 'staff.permissions' then
    if tg_op = 'DELETE' then
      raise exception 'Management must keep View and Edit access to Permissions.';
    end if;
    if new.can_view is not true or new.can_edit is not true then
      raise exception 'Management must keep View and Edit access to Permissions.';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists protect_management_permissions_grant on public.access_policy_grants;
create trigger protect_management_permissions_grant
before insert or update or delete on public.access_policy_grants
for each row execute function public.protect_management_permissions_grant();

-- Seed baseline grants so current roles keep the access they already have.
do $$
declare
  v_management uuid;
  v_administrator uuid;
  v_tutor uuid;
  v_page public.portal_pages%rowtype;
  v_admin_keys text[] := array[
    'general.management-dashboard','general.directory','general.accounts','general.shared-drive','general.messages','general.safeguarding',
    'apprenticeship.programmes','apprenticeship.cohorts','apprenticeship.teaching-groups','apprenticeship.enrolments','apprenticeship.add-apprentice','apprenticeship.add-garage',
    'staff.records',
    'marketing.overview','marketing.open-days','marketing.employers','marketing.calendar','marketing.actions','marketing.settings',
    'onboarding.overview','onboarding.applicants','onboarding.interviews','onboarding.inductions','onboarding.employers','onboarding.calendar','onboarding.actions','onboarding.reports',
    'reviews.plan','reviews.cycle','reviews.out','reviews.archive','reviews.analytics','reviews.log','reviews.tutor-reviews','reviews.settings'
  ];
  v_tutor_keys text[] := array[
    'staff-workspace.dashboard','staff-workspace.directory','staff-workspace.apprentices','staff-workspace.schedule',
    'staff-workspace.delivery','staff-workspace.otj','staff-workspace.reviews','general.shared-drive','general.messages'
  ];
begin
  select id into v_management from public.access_policies where slug = 'management';
  select id into v_administrator from public.access_policies where slug = 'administrator';
  select id into v_tutor from public.access_policies where slug = 'tutor';

  for v_page in select * from public.portal_pages loop
    insert into public.access_policy_grants (policy_id, target_type, target_key, can_view, can_edit, can_delete)
    values (
      v_management, 'page', v_page.key, true,
      v_page.supports_edit, v_page.supports_delete
    )
    on conflict (policy_id, target_type, target_key) do nothing;

    insert into public.access_policy_grants (policy_id, target_type, target_key, can_view, can_edit, can_delete)
    values (
      v_administrator, 'page', v_page.key,
      v_page.key = any(v_admin_keys),
      v_page.key = any(v_admin_keys) and v_page.supports_edit,
      v_page.key = any(v_admin_keys) and v_page.supports_delete
    )
    on conflict (policy_id, target_type, target_key) do nothing;

    insert into public.access_policy_grants (policy_id, target_type, target_key, can_view, can_edit, can_delete)
    values (
      v_tutor, 'page', v_page.key,
      v_page.key = any(v_tutor_keys),
      v_page.key = any(v_tutor_keys) and v_page.supports_edit and v_page.key <> 'staff-workspace.dashboard' and v_page.key <> 'staff-workspace.directory',
      false
    )
    on conflict (policy_id, target_type, target_key) do nothing;
  end loop;

  insert into public.access_policy_grants (policy_id, target_type, target_key, can_view, can_edit, can_delete, scope_override)
  select p.id, 'category', c.category_key, bool_or(g.can_view), bool_or(g.can_edit), bool_or(g.can_delete), null
  from public.access_policies p
  join public.access_policy_grants g on g.policy_id = p.id and g.target_type = 'page'
  join public.portal_pages c on c.key = g.target_key
  where p.kind = 'role'
  group by p.id, c.category_key
  on conflict (policy_id, target_type, target_key) do nothing;
end $$;

alter table public.portal_pages enable row level security;
alter table public.access_policies enable row level security;
alter table public.access_policy_grants enable row level security;
alter table public.staff_policy_assignments enable row level security;
alter table public.staff_access_overrides enable row level security;

drop policy if exists portal_pages_select_authenticated on public.portal_pages;
create policy portal_pages_select_authenticated
on public.portal_pages for select to authenticated
using (true);

drop policy if exists access_policies_select_management on public.access_policies;
create policy access_policies_select_management
on public.access_policies for select to authenticated
using (public.is_management_user());

drop policy if exists access_policies_write_management on public.access_policies;
create policy access_policies_write_management
on public.access_policies for all to authenticated
using (public.is_management_user())
with check (public.is_management_user());

drop policy if exists access_policy_grants_select_management on public.access_policy_grants;
create policy access_policy_grants_select_management
on public.access_policy_grants for select to authenticated
using (public.is_management_user());

drop policy if exists access_policy_grants_write_management on public.access_policy_grants;
create policy access_policy_grants_write_management
on public.access_policy_grants for all to authenticated
using (public.is_management_user())
with check (public.is_management_user());

drop policy if exists staff_policy_assignments_select_own_or_management on public.staff_policy_assignments;
create policy staff_policy_assignments_select_own_or_management
on public.staff_policy_assignments for select to authenticated
using (profile_id = (select auth.uid()) or public.is_management_user());

drop policy if exists staff_policy_assignments_write_management on public.staff_policy_assignments;
create policy staff_policy_assignments_write_management
on public.staff_policy_assignments for all to authenticated
using (public.is_management_user())
with check (public.is_management_user());

drop policy if exists staff_access_overrides_select_own_or_management on public.staff_access_overrides;
create policy staff_access_overrides_select_own_or_management
on public.staff_access_overrides for select to authenticated
using (profile_id = (select auth.uid()) or public.is_management_user());

drop policy if exists staff_access_overrides_write_management on public.staff_access_overrides;
create policy staff_access_overrides_write_management
on public.staff_access_overrides for all to authenticated
using (public.is_management_user())
with check (public.is_management_user());

grant select on table public.portal_pages to authenticated;
grant select, insert, update, delete on table public.access_policies to authenticated;
grant select, insert, update, delete on table public.access_policy_grants to authenticated;
grant select, insert, update, delete on table public.staff_policy_assignments to authenticated;
grant select, insert, update, delete on table public.staff_access_overrides to authenticated;
grant all on table public.portal_pages to postgres, service_role;
grant all on table public.access_policies to postgres, service_role;
grant all on table public.access_policy_grants to postgres, service_role;
grant all on table public.staff_policy_assignments to postgres, service_role;
grant all on table public.staff_access_overrides to postgres, service_role;

revoke all on function public.is_management_user() from public, anon;
revoke all on function public.policy_grant_bits(uuid, text) from public, anon;
revoke all on function public.resolved_page_access_for(uuid, text) from public, anon;
revoke all on function public.has_page_access(text, text) from public, anon;
revoke all on function public.page_scope(text) from public, anon;
revoke all on function public.my_effective_page_access() from public, anon;

grant execute on function public.is_management_user() to authenticated, service_role;
grant execute on function public.has_page_access(text, text) to authenticated, service_role;
grant execute on function public.page_scope(text) to authenticated, service_role;
grant execute on function public.my_effective_page_access() to authenticated, service_role;
grant execute on function public.policy_grant_bits(uuid, text) to service_role;
grant execute on function public.resolved_page_access_for(uuid, text) to service_role;
