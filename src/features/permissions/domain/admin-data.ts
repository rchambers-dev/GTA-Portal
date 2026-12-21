import { createSupabaseAdminClient } from "@/adapters/supabase/client";
import { PORTAL_PAGES } from "./catalog";
import { fallbackPageAccess } from "./fallback";
import type {
  AccessPolicy,
  ChangeLogEntry,
  PolicyGrant,
  StaffMember,
  StaffOverride,
} from "./types";
import type { EffectiveSession } from "@/lib/portal/types";

export type PermissionsPageData = {
  migrated: boolean;
  pages: typeof PORTAL_PAGES;
  policies: AccessPolicy[];
  grants: PolicyGrant[];
  staff: StaffMember[];
  overrides: StaffOverride[];
  changeLog: ChangeLogEntry[];
  loadError: string | null;
};

function missingRelation(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  const message = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    message.includes("does not exist") ||
    message.includes("schema cache")
  );
}

function initialsFromName(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) return "ST";
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("");
}

function statusLabel(value: string | null): StaffMember["status"] {
  if (value === "invited") return "Invited";
  if (value === "disabled") return "Disabled";
  return "Active";
}

function mapPolicy(row: Record<string, unknown>): AccessPolicy {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    kind: row.kind === "custom" ? "custom" : "role",
    baseRole: (row.base_role as string | null) ?? null,
    recordScope: (row.record_scope as AccessPolicy["recordScope"]) ?? "all",
    deletionPolicy: (row.deletion_policy as AccessPolicy["deletionPolicy"]) ?? "soft_delete",
    requireDeleteConfirmation: Boolean(row.require_delete_confirmation),
    auditChanges: Boolean(row.audit_changes),
    safeguardingScope: (row.safeguarding_scope as AccessPolicy["safeguardingScope"]) ?? "dsl_leads",
    permissionsAdminScope: "management_only",
    locked: Boolean(row.locked),
    version: Number(row.version ?? 1),
  };
}

export async function loadPermissionsPageData(): Promise<PermissionsPageData> {
  const empty: PermissionsPageData = {
    migrated: false,
    pages: PORTAL_PAGES,
    policies: [],
    grants: [],
    staff: [],
    overrides: [],
    changeLog: [],
    loadError: null,
  };

  try {
    const admin = createSupabaseAdminClient();
    const policiesResult = await admin.from("access_policies").select("*").order("kind").order("name");
    if (policiesResult.error) {
      if (missingRelation(policiesResult.error)) {
        return {
          ...empty,
          loadError: "Permissions tables are not migrated yet. Showing role defaults until the migration is applied.",
          staff: await loadStaffFallback(admin),
        };
      }
      return { ...empty, loadError: policiesResult.error.message };
    }

    const [grantsResult, staffResult, assignmentsResult, overridesResult, auditResult] = await Promise.all([
      admin.from("access_policy_grants").select("*"),
      admin
        .from("profiles")
        .select("id, display_name, email, base_role, portal_status, archived_at")
        .in("base_role", ["Management", "Administrator", "Tutor", "Quality", "Learning and Progress Mentor"])
        .is("archived_at", null)
        .order("display_name"),
      admin.from("staff_policy_assignments").select("profile_id, policy_id"),
      admin.from("staff_access_overrides").select("*"),
      admin
        .from("audit_events")
        .select("id, occurred_at, actor_profile_id, entity_type, action, summary")
        .in("entity_type", ["access_policy", "staff_access_override"])
        .order("occurred_at", { ascending: false })
        .limit(100),
    ]);

    const policies = (policiesResult.data ?? []).map((row) => mapPolicy(row as Record<string, unknown>));
    const grants: PolicyGrant[] = (grantsResult.data ?? []).map((row) => ({
      policyId: String(row.policy_id),
      targetType: row.target_type === "category" ? "category" : "page",
      targetKey: String(row.target_key),
      canView: Boolean(row.can_view),
      canEdit: Boolean(row.can_edit),
      canDelete: Boolean(row.can_delete),
      scopeOverride: (row.scope_override as string | null) ?? null,
      deletionOverride: (row.deletion_override as string | null) ?? null,
    }));
    const assignments = assignmentsResult.data ?? [];
    const overrides: StaffOverride[] = (overridesResult.data ?? []).map((row) => ({
      id: String(row.id),
      profileId: String(row.profile_id),
      targetType: row.target_type === "category" ? "category" : "page",
      targetKey: String(row.target_key),
      viewMode: row.view_mode,
      editMode: row.edit_mode,
      deleteMode: row.delete_mode,
      reason: String(row.reason ?? ""),
      expiresAt: (row.expires_at as string | null) ?? null,
    }));

    const actorIds = [...new Set((auditResult.data ?? []).map((row) => row.actor_profile_id).filter(Boolean))] as string[];
    const actorNames = new Map<string, string>();
    if (actorIds.length > 0) {
      const actors = await admin.from("profiles").select("id, display_name").in("id", actorIds);
      for (const actor of actors.data ?? []) actorNames.set(actor.id, actor.display_name || "Unknown");
    }

    const staff: StaffMember[] = (staffResult.data ?? []).map((row) => {
      const name = row.display_name || row.email || "Staff";
      const customPolicyIds = assignments
        .filter((assignment) => assignment.profile_id === row.id)
        .map((assignment) => String(assignment.policy_id));
      return {
        id: row.id,
        name,
        initials: initialsFromName(name),
        baseRole: row.base_role || "",
        status: statusLabel(row.portal_status),
        customPolicyIds,
        overrideCount: overrides.filter((override) => override.profileId === row.id).length,
      };
    });

    return {
      migrated: true,
      pages: PORTAL_PAGES,
      policies,
      grants,
      staff,
      overrides,
      changeLog: (auditResult.data ?? []).map((row) => ({
        id: String(row.id),
        occurredAt: String(row.occurred_at),
        actorName: actorNames.get(String(row.actor_profile_id)) || "System",
        action: String(row.action),
        summary: String(row.summary ?? ""),
        entityType: String(row.entity_type),
      })),
      loadError: null,
    };
  } catch (error) {
    return {
      ...empty,
      loadError: error instanceof Error ? error.message : "Permissions could not be loaded.",
      staff: [],
    };
  }
}

async function loadStaffFallback(admin: ReturnType<typeof createSupabaseAdminClient>): Promise<StaffMember[]> {
  const staffResult = await admin
    .from("profiles")
    .select("id, display_name, email, base_role, portal_status, archived_at")
    .in("base_role", ["Management", "Administrator", "Tutor"])
    .is("archived_at", null)
    .order("display_name");
  return (staffResult.data ?? []).map((row) => {
    const name = row.display_name || row.email || "Staff";
    return {
      id: row.id,
      name,
      initials: initialsFromName(name),
      baseRole: row.base_role || "",
      status: statusLabel(row.portal_status),
      customPolicyIds: [],
      overrideCount: 0,
    };
  });
}

export function defaultPoliciesFromRoles(): AccessPolicy[] {
  return [
    {
      id: "role-management",
      slug: "management",
      name: "Management",
      kind: "role",
      baseRole: "Management",
      recordScope: "all",
      deletionPolicy: "soft_delete",
      requireDeleteConfirmation: true,
      auditChanges: true,
      safeguardingScope: "management_and_dsl",
      permissionsAdminScope: "management_only",
      locked: true,
      version: 1,
    },
    {
      id: "role-administrator",
      slug: "administrator",
      name: "Administrator",
      kind: "role",
      baseRole: "Administrator",
      recordScope: "all",
      deletionPolicy: "soft_delete",
      requireDeleteConfirmation: true,
      auditChanges: true,
      safeguardingScope: "dsl_leads",
      permissionsAdminScope: "management_only",
      locked: true,
      version: 1,
    },
    {
      id: "role-tutor",
      slug: "tutor",
      name: "Tutor",
      kind: "role",
      baseRole: "Tutor",
      recordScope: "assigned",
      deletionPolicy: "soft_delete",
      requireDeleteConfirmation: true,
      auditChanges: true,
      safeguardingScope: "dsl_leads",
      permissionsAdminScope: "management_only",
      locked: true,
      version: 1,
    },
  ];
}

export function fallbackGrantsForPolicy(policy: AccessPolicy, session: EffectiveSession): PolicyGrant[] {
  const fakeSession: EffectiveSession = {
    ...session,
    account: { ...session.account, baseRole: policy.baseRole || session.account.baseRole },
  };
  const access = fallbackPageAccess(fakeSession);
  return PORTAL_PAGES.map((page) => ({
    policyId: policy.id,
    targetType: "page" as const,
    targetKey: page.key,
    canView: access[page.key]?.view ?? false,
    canEdit: access[page.key]?.edit ?? false,
    canDelete: access[page.key]?.delete ?? false,
    scopeOverride: null,
    deletionOverride: null,
  }));
}
