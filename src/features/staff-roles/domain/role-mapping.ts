export const STAFF_ROLE_OPTIONS = ["Management", "Admin", "Staff"] as const;

export type StaffRoleOption = (typeof STAFF_ROLE_OPTIONS)[number];

export type StaffBaseRole = "Management" | "Administrator" | "Tutor";

export type StaffWorkspace = "management" | "administration" | "staff";

export type StaffRoleMapping = {
  option: StaffRoleOption;
  baseRole: StaffBaseRole;
  workspace: StaffWorkspace;
};

const OPTION_TO_MAPPING: Record<StaffRoleOption, StaffRoleMapping> = {
  Management: { option: "Management", baseRole: "Management", workspace: "management" },
  Admin: { option: "Admin", baseRole: "Administrator", workspace: "administration" },
  Staff: { option: "Staff", baseRole: "Tutor", workspace: "staff" },
};

const BASE_ROLE_TO_OPTION: Record<StaffBaseRole, StaffRoleOption> = {
  Management: "Management",
  Administrator: "Admin",
  Tutor: "Staff",
};

export function isStaffRoleOption(value: string): value is StaffRoleOption {
  return (STAFF_ROLE_OPTIONS as readonly string[]).includes(value);
}

export function isStaffBaseRole(value: string): value is StaffBaseRole {
  return value === "Management" || value === "Administrator" || value === "Tutor";
}

export function mappingForOption(option: StaffRoleOption): StaffRoleMapping {
  return OPTION_TO_MAPPING[option];
}

export function optionForBaseRole(baseRole: string): StaffRoleOption | null {
  if (!isStaffBaseRole(baseRole)) return null;
  return BASE_ROLE_TO_OPTION[baseRole];
}

export function mappingForBaseRole(baseRole: string): StaffRoleMapping | null {
  const option = optionForBaseRole(baseRole);
  return option ? mappingForOption(option) : null;
}

export const STAFF_ROLE_RANK: Record<StaffRoleOption, number> = {
  Management: 0,
  Admin: 1,
  Staff: 2,
};
