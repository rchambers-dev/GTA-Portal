import { pagesInCategory, portalPage, PORTAL_PAGES } from "./catalog";
import type {
  AccessPolicy,
  DeletionPolicy,
  EffectivePageAccess,
  OverrideMode,
  PageAccessMap,
  PolicyGrant,
  RecordScope,
  StaffOverride,
} from "./types";
import { PERMISSIONS_PAGE_KEY, STAFF_ROLES_PAGE_KEY } from "./types";

export type GrantBits = {
  canView: boolean;
  canEdit: boolean;
  canDelete: boolean;
  scopeOverride: string | null;
  deletionOverride: string | null;
};

const EMPTY_GRANT: GrantBits = {
  canView: false,
  canEdit: false,
  canDelete: false,
  scopeOverride: null,
  deletionOverride: null,
};

const SCOPE_RANK: Record<RecordScope, number> = { own: 1, assigned: 2, all: 3 };

export function isOverrideActive(override: StaffOverride, asOf: Date = new Date()): boolean {
  if (!override.expiresAt) return true;
  return new Date(override.expiresAt).getTime() > asOf.getTime();
}

export function grantForTarget(
  grants: PolicyGrant[],
  policyId: string,
  targetType: "category" | "page",
  targetKey: string,
): GrantBits {
  const match = grants.find(
    (grant) =>
      grant.policyId === policyId && grant.targetType === targetType && grant.targetKey === targetKey,
  );
  if (!match) return EMPTY_GRANT;
  return {
    canView: match.canView,
    canEdit: match.canEdit,
    canDelete: match.canDelete,
    scopeOverride: match.scopeOverride,
    deletionOverride: match.deletionOverride,
  };
}

function pageGrantOrCategory(grants: PolicyGrant[], policyId: string, pageKey: string, categoryKey: string): GrantBits {
  const page = grants.find(
    (grant) => grant.policyId === policyId && grant.targetType === "page" && grant.targetKey === pageKey,
  );
  if (page) {
    return {
      canView: page.canView,
      canEdit: page.canEdit,
      canDelete: page.canDelete,
      scopeOverride: page.scopeOverride,
      deletionOverride: page.deletionOverride,
    };
  }
  return grantForTarget(grants, policyId, "category", categoryKey);
}

function asScope(value: string | null | undefined, fallback: RecordScope): RecordScope {
  if (value === "all" || value === "assigned" || value === "own") return value;
  return fallback;
}

function asDeletion(value: string | null | undefined, fallback: DeletionPolicy): DeletionPolicy {
  if (value === "soft_delete" || value === "require_approval" || value === "permanent" || value === "block") {
    return value;
  }
  if (value === "require_approval" || value === "requires_approval") return "require_approval";
  return fallback;
}

function widerScope(left: RecordScope, right: RecordScope): RecordScope {
  return SCOPE_RANK[left] >= SCOPE_RANK[right] ? left : right;
}

function applyMode(current: boolean, mode: OverrideMode): boolean {
  if (mode === "allow") return true;
  if (mode === "deny") return false;
  return current;
}

function overrideFor(
  overrides: StaffOverride[],
  targetType: "category" | "page",
  targetKey: string,
  asOf: Date,
): StaffOverride | undefined {
  return overrides.find(
    (override) =>
      override.targetType === targetType &&
      override.targetKey === targetKey &&
      isOverrideActive(override, asOf),
  );
}

export function resolvePageAccess(input: {
  pageKey: string;
  rolePolicy: AccessPolicy;
  roleGrants: PolicyGrant[];
  customPolicies: Array<{ policy: AccessPolicy; grants: PolicyGrant[] }>;
  overrides: StaffOverride[];
  asOf?: Date;
}): EffectivePageAccess {
  const page = portalPage(input.pageKey);
  const asOf = input.asOf ?? new Date();
  if (!page) {
    return {
      pageKey: input.pageKey,
      view: false,
      edit: false,
      delete: false,
      scope: input.rolePolicy.recordScope,
      deletionPolicy: input.rolePolicy.deletionPolicy,
    };
  }

  const roleBits = pageGrantOrCategory(input.roleGrants, input.rolePolicy.id, page.key, page.categoryKey);
  let view = roleBits.canView;
  let edit = roleBits.canEdit;
  let del = roleBits.canDelete;
  let scope = asScope(roleBits.scopeOverride, input.rolePolicy.recordScope);
  let deletionPolicy = asDeletion(roleBits.deletionOverride, input.rolePolicy.deletionPolicy);

  for (const custom of input.customPolicies) {
    const bits = pageGrantOrCategory(custom.grants, custom.policy.id, page.key, page.categoryKey);
    view = view || bits.canView;
    edit = edit || bits.canEdit;
    del = del || bits.canDelete;
    if (bits.canView) {
      scope = widerScope(scope, asScope(bits.scopeOverride, custom.policy.recordScope));
    }
    if (bits.deletionOverride) {
      deletionPolicy = asDeletion(bits.deletionOverride, custom.policy.deletionPolicy);
    }
  }

  const categoryOverride = overrideFor(input.overrides, "category", page.categoryKey, asOf);
  const pageOverride = overrideFor(input.overrides, "page", page.key, asOf);
  if (categoryOverride) {
    view = applyMode(view, categoryOverride.viewMode);
    edit = applyMode(edit, categoryOverride.editMode);
    del = applyMode(del, categoryOverride.deleteMode);
  }
  if (pageOverride) {
    view = applyMode(view, pageOverride.viewMode);
    edit = applyMode(edit, pageOverride.editMode);
    del = applyMode(del, pageOverride.deleteMode);
  }

  if (!view) {
    edit = false;
    del = false;
  }
  if (!page.supportsEdit) edit = false;
  if (!page.supportsDelete) del = false;
  if (edit && !view) edit = false;
  if (del && !view) del = false;

  return {
    pageKey: page.key,
    view,
    edit,
    delete: del,
    scope,
    deletionPolicy,
  };
}

export function resolveAllPageAccess(input: {
  rolePolicy: AccessPolicy;
  roleGrants: PolicyGrant[];
  customPolicies: Array<{ policy: AccessPolicy; grants: PolicyGrant[] }>;
  overrides: StaffOverride[];
  asOf?: Date;
}): PageAccessMap {
  const map: PageAccessMap = {};
  for (const page of PORTAL_PAGES) {
    map[page.key] = resolvePageAccess({ ...input, pageKey: page.key });
  }
  return map;
}

export function canPerform(
  access: PageAccessMap | undefined,
  pageKey: string,
  action: "view" | "edit" | "delete",
): boolean {
  const page = access?.[pageKey];
  if (!page) return false;
  if (action === "view") return page.view;
  if (action === "edit") return page.view && page.edit;
  return page.view && page.delete;
}

export function categoryGrantState(
  grants: PolicyGrant[],
  policyId: string,
  categoryKey: string,
  action: "view" | "edit" | "delete",
): "on" | "off" | "mix" | "na" {
  const pages = pagesInCategory(categoryKey);
  const applicable = pages.filter((page) => {
    if (action === "edit") return page.supportsEdit;
    if (action === "delete") return page.supportsDelete;
    return true;
  });
  if (applicable.length === 0) return "na";
  const values = applicable.map((page) => {
    const bits = pageGrantOrCategory(grants, policyId, page.key, categoryKey);
    if (action === "view") return bits.canView;
    if (action === "edit") return bits.canView && bits.canEdit;
    return bits.canView && bits.canDelete;
  });
  if (values.every(Boolean)) return "on";
  if (values.every((value) => !value)) return "off";
  return "mix";
}

export function applyToggle(input: {
  grants: PolicyGrant[];
  policyId: string;
  targetType: "category" | "page";
  targetKey: string;
  action: "view" | "edit" | "delete";
  next: boolean;
  lockedPermissions?: boolean;
}): PolicyGrant[] {
  const nextGrants = input.grants.map((grant) => ({ ...grant }));

  function upsert(targetType: "category" | "page", targetKey: string, mutate: (bits: GrantBits) => GrantBits) {
    const index = nextGrants.findIndex(
      (grant) =>
        grant.policyId === input.policyId && grant.targetType === targetType && grant.targetKey === targetKey,
    );
    const current =
      index >= 0
        ? {
            canView: nextGrants[index].canView,
            canEdit: nextGrants[index].canEdit,
            canDelete: nextGrants[index].canDelete,
            scopeOverride: nextGrants[index].scopeOverride,
            deletionOverride: nextGrants[index].deletionOverride,
          }
        : targetType === "page"
          ? pageGrantOrCategory(nextGrants, input.policyId, targetKey, portalPage(targetKey)?.categoryKey ?? "")
          : EMPTY_GRANT;
    const updated = mutate({ ...current });
    if (!updated.canView) {
      updated.canEdit = false;
      updated.canDelete = false;
    }
    if (updated.canEdit || updated.canDelete) updated.canView = true;
    const page = targetType === "page" ? portalPage(targetKey) : undefined;
    if (page && !page.supportsEdit) updated.canEdit = false;
    if (page && !page.supportsDelete) updated.canDelete = false;
    if (
      input.lockedPermissions &&
      targetType === "page" &&
      (targetKey === PERMISSIONS_PAGE_KEY || targetKey === STAFF_ROLES_PAGE_KEY)
    ) {
      updated.canView = true;
      updated.canEdit = true;
    }
    const row: PolicyGrant = {
      policyId: input.policyId,
      targetType,
      targetKey,
      canView: updated.canView,
      canEdit: updated.canEdit,
      canDelete: updated.canDelete,
      scopeOverride: updated.scopeOverride,
      deletionOverride: updated.deletionOverride,
    };
    if (index >= 0) nextGrants[index] = row;
    else nextGrants.push(row);
  }

  if (input.targetType === "page") {
    upsert("page", input.targetKey, (bits) => {
      if (input.action === "view") bits.canView = input.next;
      if (input.action === "edit") bits.canEdit = input.next;
      if (input.action === "delete") bits.canDelete = input.next;
      return bits;
    });
    return nextGrants;
  }

  const pages = pagesInCategory(input.targetKey);
  upsert("category", input.targetKey, (bits) => {
    if (input.action === "view") bits.canView = input.next;
    if (input.action === "edit") bits.canEdit = input.next;
    if (input.action === "delete") bits.canDelete = input.next;
    return bits;
  });
  for (const page of pages) {
    upsert("page", page.key, (bits) => {
      if (input.action === "view") bits.canView = input.next;
      if (input.action === "edit" && page.supportsEdit) bits.canEdit = input.next;
      if (input.action === "delete" && page.supportsDelete) bits.canDelete = input.next;
      if (!input.next && input.action === "view") {
        bits.canView = false;
        bits.canEdit = false;
        bits.canDelete = false;
      }
      return bits;
    });
  }
  return nextGrants;
}

export function scopeSelectValue(
  grants: PolicyGrant[],
  policyId: string,
  targetType: "category" | "page",
  targetKey: string,
  policy: AccessPolicy,
): string {
  if (targetType === "page" && (targetKey === PERMISSIONS_PAGE_KEY || targetKey === STAFF_ROLES_PAGE_KEY)) {
    return "management_only";
  }
  const page = targetType === "page" ? portalPage(targetKey) : undefined;
  if (page && !page.supportsEdit && !page.supportsDelete) return "view_only";

  if (targetType === "category") {
    const children = pagesInCategory(targetKey);
    const values = new Set(
      children.map((child) => scopeSelectValue(grants, policyId, "page", child.key, policy)),
    );
    if (values.size > 1) return "custom_per_page";
  }

  const bits =
    targetType === "page"
      ? pageGrantOrCategory(grants, policyId, targetKey, page?.categoryKey ?? "")
      : grantForTarget(grants, policyId, "category", targetKey);
  if (bits.deletionOverride === "require_approval") return "require_approval";
  if (bits.deletionOverride === "soft_delete") return "soft_delete";
  if (bits.deletionOverride === "permanent") return "permanent";
  if (bits.deletionOverride === "block") return "block";
  if (bits.scopeOverride === "all" || bits.scopeOverride === "assigned" || bits.scopeOverride === "own") {
    return bits.scopeOverride;
  }
  if (targetType === "category") return "custom_per_page";
  return policy.recordScope;
}

export function applyScopeValue(input: {
  grants: PolicyGrant[];
  policyId: string;
  targetType: "category" | "page";
  targetKey: string;
  value: string;
}): PolicyGrant[] {
  if (
    input.targetKey === PERMISSIONS_PAGE_KEY ||
    input.targetKey === STAFF_ROLES_PAGE_KEY ||
    input.value === "management_only" ||
    input.value === "view_only"
  ) {
    return input.grants;
  }
  const next = input.grants.map((grant) => ({ ...grant }));
  const scopeOverride =
    input.value === "all" || input.value === "assigned" || input.value === "own" ? input.value : null;
  const deletionOverride =
    input.value === "soft_delete" ||
    input.value === "require_approval" ||
    input.value === "permanent" ||
    input.value === "block"
      ? input.value
      : null;

  function write(targetType: "category" | "page", targetKey: string) {
    const index = next.findIndex(
      (grant) =>
        grant.policyId === input.policyId && grant.targetType === targetType && grant.targetKey === targetKey,
    );
    if (index >= 0) {
      next[index] = {
        ...next[index],
        scopeOverride: input.value === "custom_per_page" ? null : scopeOverride,
        deletionOverride: input.value === "custom_per_page" ? null : deletionOverride,
      };
      return;
    }
    next.push({
      policyId: input.policyId,
      targetType,
      targetKey,
      canView: false,
      canEdit: false,
      canDelete: false,
      scopeOverride: input.value === "custom_per_page" ? null : scopeOverride,
      deletionOverride: input.value === "custom_per_page" ? null : deletionOverride,
    });
  }

  write(input.targetType, input.targetKey);
  if (input.targetType === "category" && input.value !== "custom_per_page") {
    for (const page of pagesInCategory(input.targetKey)) write("page", page.key);
  }
  return next;
}
