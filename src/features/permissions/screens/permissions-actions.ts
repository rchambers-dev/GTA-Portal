"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/adapters/supabase/client";
import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import { assertManagementPermissionsAccess, overrideWouldLockOutManagement, PERMISSIONS_LOCKOUT_ERROR } from "../domain/lockout";
import type { AccessPolicy, OverrideMode, PolicyGrant, TargetType } from "../domain/types";

function refresh() {
  revalidatePath("/management/permissions");
}

async function requireManagement() {
  const session = await getSupabaseEffectiveSession();
  if (!session) return { ok: false as const, error: "Sign in again." };
  if (session.account.baseRole !== "Management") {
    return { ok: false as const, error: "Permissions are for Management." };
  }
  return { ok: true as const, session, admin: createSupabaseAdminClient() };
}

async function writeAudit(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  actorId: string,
  entityType: "access_policy" | "staff_access_override",
  entityId: string,
  action: string,
  summary: string,
  payload: Record<string, unknown>,
) {
  await admin.from("audit_events").insert({
    actor_profile_id: actorId,
    entity_type: entityType,
    entity_id: entityId,
    action,
    summary,
    payload,
  });
}

export async function savePolicyAction(input: {
  policyId: string;
  version: number;
  recordScope: AccessPolicy["recordScope"];
  deletionPolicy: AccessPolicy["deletionPolicy"];
  requireDeleteConfirmation: boolean;
  auditChanges: boolean;
  safeguardingScope: AccessPolicy["safeguardingScope"];
  grants: PolicyGrant[];
}) {
  const access = await requireManagement();
  if (!access.ok) return access;

  const policyResult = await access.admin.from("access_policies").select("*").eq("id", input.policyId).maybeSingle();
  if (policyResult.error || !policyResult.data) {
    return { ok: false as const, error: policyResult.error?.message || "That policy could not be loaded." };
  }
  const policy = policyResult.data;
  if (Number(policy.version) !== input.version) {
    return { ok: false as const, error: "Someone else saved this policy. Reload and try again." };
  }

  const mappedPolicy: AccessPolicy = {
    id: policy.id,
    slug: policy.slug,
    name: policy.name,
    kind: policy.kind,
    baseRole: policy.base_role,
    recordScope: input.recordScope,
    deletionPolicy: input.deletionPolicy,
    requireDeleteConfirmation: input.requireDeleteConfirmation,
    auditChanges: input.auditChanges,
    safeguardingScope: input.safeguardingScope,
    permissionsAdminScope: "management_only",
    locked: policy.locked,
    version: policy.version,
  };
  const lockError = assertManagementPermissionsAccess({ policy: mappedPolicy, grants: input.grants });
  if (lockError) return { ok: false as const, error: lockError };

  const nextVersion = Number(policy.version) + 1;
  const updated = await access.admin
    .from("access_policies")
    .update({
      record_scope: input.recordScope,
      deletion_policy: input.deletionPolicy,
      require_delete_confirmation: input.requireDeleteConfirmation,
      audit_changes: input.auditChanges,
      safeguarding_scope: input.safeguardingScope,
      permissions_admin_scope: "management_only",
      version: nextVersion,
      updated_by: access.session.account.id,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.policyId)
    .eq("version", input.version)
    .select("id")
    .maybeSingle();
  if (updated.error || !updated.data) {
    return { ok: false as const, error: updated.error?.message || "Someone else saved this policy. Reload and try again." };
  }

  await access.admin.from("access_policy_grants").delete().eq("policy_id", input.policyId);
  if (input.grants.length > 0) {
    const inserted = await access.admin.from("access_policy_grants").insert(
      input.grants.map((grant) => ({
        policy_id: input.policyId,
        target_type: grant.targetType,
        target_key: grant.targetKey,
        can_view: grant.canView,
        can_edit: grant.canEdit,
        can_delete: grant.canDelete,
        scope_override: grant.scopeOverride,
        deletion_override: grant.deletionOverride,
      })),
    );
    if (inserted.error) return { ok: false as const, error: inserted.error.message };
  }

  await writeAudit(
    access.admin,
    access.session.account.id,
    "access_policy",
    input.policyId,
    "save",
    `Updated ${policy.name} permissions`,
    { version: nextVersion, grants: input.grants.length },
  );
  refresh();
  return { ok: true as const, version: nextVersion };
}

export async function createCustomPolicyAction(input: { name: string; cloneFromPolicyId?: string | null }) {
  const access = await requireManagement();
  if (!access.ok) return access;
  const name = input.name.trim();
  if (!name) return { ok: false as const, error: "Enter a policy name." };
  const slug = `custom-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${Date.now().toString(36)}`;

  let clone: Record<string, unknown> | null = null;
  if (input.cloneFromPolicyId) {
    const source = await access.admin.from("access_policies").select("*").eq("id", input.cloneFromPolicyId).maybeSingle();
    clone = (source.data as Record<string, unknown> | null) ?? null;
  }

  const created = await access.admin
    .from("access_policies")
    .insert({
      slug,
      name,
      kind: "custom",
      base_role: null,
      record_scope: clone?.record_scope ?? "all",
      deletion_policy: clone?.deletion_policy ?? "soft_delete",
      require_delete_confirmation: clone?.require_delete_confirmation ?? true,
      audit_changes: clone?.audit_changes ?? true,
      safeguarding_scope: clone?.safeguarding_scope ?? "dsl_leads",
      permissions_admin_scope: "management_only",
      locked: false,
      version: 1,
      updated_by: access.session.account.id,
    })
    .select("*")
    .maybeSingle();
  if (created.error || !created.data) {
    return { ok: false as const, error: created.error?.message || "The policy could not be created." };
  }

  if (input.cloneFromPolicyId) {
    const grants = await access.admin.from("access_policy_grants").select("*").eq("policy_id", input.cloneFromPolicyId);
    if ((grants.data ?? []).length > 0) {
      await access.admin.from("access_policy_grants").insert(
        (grants.data ?? []).map((grant) => ({
          ...grant,
          policy_id: created.data.id,
        })),
      );
    }
  }

  await writeAudit(
    access.admin,
    access.session.account.id,
    "access_policy",
    created.data.id,
    "create",
    `Created custom policy ${name}`,
    { cloneFromPolicyId: input.cloneFromPolicyId ?? null },
  );
  refresh();
  return { ok: true as const, policyId: created.data.id as string };
}

export async function copyPolicyGrantsAction(input: { targetPolicyId: string; sourcePolicyId: string }) {
  const access = await requireManagement();
  if (!access.ok) return access;
  const source = await access.admin.from("access_policy_grants").select("*").eq("policy_id", input.sourcePolicyId);
  if (source.error) return { ok: false as const, error: source.error.message };
  return {
    ok: true as const,
    grants: (source.data ?? []).map((grant) => ({
      policyId: input.targetPolicyId,
      targetType: grant.target_type as TargetType,
      targetKey: grant.target_key as string,
      canView: Boolean(grant.can_view),
      canEdit: Boolean(grant.can_edit),
      canDelete: Boolean(grant.can_delete),
      scopeOverride: (grant.scope_override as string | null) ?? null,
      deletionOverride: (grant.deletion_override as string | null) ?? null,
    })),
  };
}

export async function setStaffPolicyAssignmentAction(input: {
  profileId: string;
  policyId: string;
  assigned: boolean;
}) {
  const access = await requireManagement();
  if (!access.ok) return access;
  if (input.assigned) {
    const saved = await access.admin.from("staff_policy_assignments").upsert({
      profile_id: input.profileId,
      policy_id: input.policyId,
      assigned_by: access.session.account.id,
    });
    if (saved.error) return { ok: false as const, error: saved.error.message };
  } else {
    const removed = await access.admin
      .from("staff_policy_assignments")
      .delete()
      .eq("profile_id", input.profileId)
      .eq("policy_id", input.policyId);
    if (removed.error) return { ok: false as const, error: removed.error.message };
  }
  await writeAudit(
    access.admin,
    access.session.account.id,
    "access_policy",
    input.policyId,
    input.assigned ? "assign" : "unassign",
    input.assigned ? "Attached a custom policy to a staff member" : "Removed a custom policy from a staff member",
    { profileId: input.profileId },
  );
  refresh();
  return { ok: true as const };
}

export async function saveStaffOverrideAction(input: {
  id?: string | null;
  profileId: string;
  targetType: TargetType;
  targetKey: string;
  viewMode: OverrideMode;
  editMode: OverrideMode;
  deleteMode: OverrideMode;
  reason: string;
  expiresAt: string | null;
}) {
  const access = await requireManagement();
  if (!access.ok) return access;
  const target = await access.admin.from("profiles").select("base_role").eq("id", input.profileId).maybeSingle();
  if (
    overrideWouldLockOutManagement({
      actorRole: access.session.account.baseRole,
      targetRole: String(target.data?.base_role ?? ""),
      override: input,
    })
  ) {
    return { ok: false as const, error: PERMISSIONS_LOCKOUT_ERROR };
  }

  const row = {
    profile_id: input.profileId,
    target_type: input.targetType,
    target_key: input.targetKey,
    view_mode: input.viewMode,
    edit_mode: input.editMode,
    delete_mode: input.deleteMode,
    reason: input.reason.trim(),
    expires_at: input.expiresAt,
    granted_by: access.session.account.id,
  };
  const saved = input.id
    ? await access.admin.from("staff_access_overrides").update(row).eq("id", input.id).select("id").maybeSingle()
    : await access.admin.from("staff_access_overrides").insert(row).select("id").maybeSingle();
  if (saved.error || !saved.data) {
    return { ok: false as const, error: saved.error?.message || "The override could not be saved." };
  }
  await writeAudit(
    access.admin,
    access.session.account.id,
    "staff_access_override",
    saved.data.id,
    input.id ? "update" : "create",
    `Saved a staff access override for ${input.targetKey}`,
    row,
  );
  refresh();
  return { ok: true as const, id: saved.data.id as string };
}

export async function deleteStaffOverrideAction(id: string) {
  const access = await requireManagement();
  if (!access.ok) return access;
  const removed = await access.admin.from("staff_access_overrides").delete().eq("id", id);
  if (removed.error) return { ok: false as const, error: removed.error.message };
  await writeAudit(
    access.admin,
    access.session.account.id,
    "staff_access_override",
    id,
    "delete",
    "Removed a staff access override",
    {},
  );
  refresh();
  return { ok: true as const };
}
