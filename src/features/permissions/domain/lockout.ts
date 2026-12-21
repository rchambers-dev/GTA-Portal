import type { AccessPolicy, PolicyGrant, StaffOverride } from "./types";
import { MANAGEMENT_ROLE_SLUG, PERMISSIONS_PAGE_KEY } from "./types";
import { pageGrantBits } from "./matrix-helpers";

export const PERMISSIONS_LOCKOUT_ERROR =
  "Management must keep View and Edit access to Permissions.";

export function managementPermissionsGrant(grants: PolicyGrant[], policyId: string): PolicyGrant | undefined {
  return grants.find(
    (grant) =>
      grant.policyId === policyId && grant.targetType === "page" && grant.targetKey === PERMISSIONS_PAGE_KEY,
  );
}

export function wouldLockOutManagement(input: {
  policy: AccessPolicy;
  grants: PolicyGrant[];
}): boolean {
  if (input.policy.kind !== "role" || input.policy.slug !== MANAGEMENT_ROLE_SLUG) return false;
  const bits = pageGrantBits(input.grants, input.policy.id, PERMISSIONS_PAGE_KEY);
  return !bits.canView || !bits.canEdit;
}

export function assertManagementPermissionsAccess(input: {
  policy: AccessPolicy;
  grants: PolicyGrant[];
}): string | null {
  return wouldLockOutManagement(input) ? PERMISSIONS_LOCKOUT_ERROR : null;
}

export function overrideWouldLockOutManagement(input: {
  actorRole: string;
  targetRole: string;
  override: Pick<StaffOverride, "targetType" | "targetKey" | "viewMode" | "editMode">;
}): boolean {
  if (input.actorRole !== "Management" || input.targetRole !== "Management") return false;
  const hitsPermissions =
    (input.override.targetType === "page" && input.override.targetKey === PERMISSIONS_PAGE_KEY) ||
    (input.override.targetType === "category" && input.override.targetKey === "staff");
  if (!hitsPermissions) return false;
  return input.override.viewMode === "deny" || input.override.editMode === "deny";
}
