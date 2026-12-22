export type RecordScope = "all" | "assigned" | "own";
export type DeletionPolicy = "soft_delete" | "require_approval" | "permanent" | "block";
export type SafeguardingScope = "dsl_leads" | "management_and_dsl" | "all_permitted";
export type PermissionsAdminScope = "management_only";
export type PolicyKind = "role" | "custom";
export type OverrideMode = "allow" | "deny" | "inherit";
export type TargetType = "category" | "page";
export type PageAction = "view" | "edit" | "delete";

export type PortalPage = {
  key: string;
  categoryKey: string;
  categoryLabel: string;
  label: string;
  route: string;
  aliases: string[];
  supportsEdit: boolean;
  supportsDelete: boolean;
  sortOrder: number;
  isNew?: boolean;
  lockedPolicy?: boolean;
};

export type PortalCategory = {
  key: string;
  label: string;
  pages: PortalPage[];
};

export type AccessPolicy = {
  id: string;
  slug: string;
  name: string;
  kind: PolicyKind;
  baseRole: string | null;
  recordScope: RecordScope;
  deletionPolicy: DeletionPolicy;
  requireDeleteConfirmation: boolean;
  auditChanges: boolean;
  safeguardingScope: SafeguardingScope;
  permissionsAdminScope: PermissionsAdminScope;
  locked: boolean;
  version: number;
};

export type PolicyGrant = {
  policyId: string;
  targetType: TargetType;
  targetKey: string;
  canView: boolean;
  canEdit: boolean;
  canDelete: boolean;
  scopeOverride: string | null;
  deletionOverride: string | null;
};

export type StaffOverride = {
  id: string;
  profileId: string;
  targetType: TargetType;
  targetKey: string;
  viewMode: OverrideMode;
  editMode: OverrideMode;
  deleteMode: OverrideMode;
  reason: string;
  expiresAt: string | null;
};

export type EffectivePageAccess = {
  pageKey: string;
  view: boolean;
  edit: boolean;
  delete: boolean;
  scope: RecordScope;
  deletionPolicy: DeletionPolicy;
};

export type PageAccessMap = Record<string, EffectivePageAccess>;

export type StaffMember = {
  id: string;
  name: string;
  initials: string;
  baseRole: string;
  status: "Active" | "Invited" | "Disabled";
  customPolicyIds: string[];
  overrideCount: number;
};

export type ChangeLogEntry = {
  id: string;
  occurredAt: string;
  actorName: string;
  action: string;
  summary: string;
  entityType: string;
};

export const RECORD_SCOPE_LABELS: Record<RecordScope, string> = {
  all: "All records",
  assigned: "Assigned learners & employers only",
  own: "Own records only",
};

export const DELETION_POLICY_LABELS: Record<DeletionPolicy, string> = {
  soft_delete: "Soft delete only",
  require_approval: "Require Management approval",
  permanent: "Allow permanent delete",
  block: "Block deletion",
};

export const SAFEGUARDING_LABELS: Record<SafeguardingScope, string> = {
  dsl_leads: "DSL leads only",
  management_and_dsl: "Management & DSL",
  all_permitted: "All permitted",
};

export const PERMISSIONS_PAGE_KEY = "staff.permissions";
export const STAFF_ROLES_PAGE_KEY = "staff.staff-roles";
export const MANAGEMENT_ROLE_SLUG = "management";
export const ADMINISTRATOR_ROLE_SLUG = "administrator";
export const TUTOR_ROLE_SLUG = "tutor";
