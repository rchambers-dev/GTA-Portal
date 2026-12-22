import { isStaffRoleOption, optionForBaseRole, type StaffRoleOption } from "./role-mapping";

export const STAFF_ROLES_SELF_LOCKOUT_ERROR = "You cannot change your own role.";
export const STAFF_ROLES_LAST_MANAGEMENT_ERROR =
  "The last active Management account must keep the Management role.";
export const STAFF_ROLES_FORBIDDEN_ERROR = "Staff roles are for Management.";

export type StaffRoleGuardInput = {
  actorId: string;
  actorRole: string;
  profileId: string;
  nextRole: string;
  targetBaseRole: string;
  targetStatus: string | null;
  activeManagementCount: number;
};

export function isActiveManagementAccount(baseRole: string, status: string | null): boolean {
  if (baseRole !== "Management") return false;
  return status !== "disabled";
}

export function staffRoleChangeError(input: StaffRoleGuardInput): string | null {
  if (input.actorRole !== "Management") return STAFF_ROLES_FORBIDDEN_ERROR;
  if (!isStaffRoleOption(input.nextRole)) return "Choose Management, Admin, or Staff.";

  const current = optionForBaseRole(input.targetBaseRole);
  if (!current) return "That staff account could not be updated.";
  if (current === input.nextRole) return null;
  if (input.profileId === input.actorId) return STAFF_ROLES_SELF_LOCKOUT_ERROR;

  const demotingLastManagement =
    current === "Management" &&
    input.nextRole !== "Management" &&
    isActiveManagementAccount(input.targetBaseRole, input.targetStatus) &&
    input.activeManagementCount <= 1;
  if (demotingLastManagement) return STAFF_ROLES_LAST_MANAGEMENT_ERROR;
  return null;
}

export function parseStaffRoleOption(value: string): StaffRoleOption | null {
  return isStaffRoleOption(value) ? value : null;
}
