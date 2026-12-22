import { describe, expect, it } from "vitest";
import { PORTAL_PAGES } from "./catalog";
import { fallbackPageAccess, sessionCanViewPage } from "./fallback";
import { assertManagementPermissionsAccess, overrideWouldLockOutManagement } from "./lockout";
import { applyToggle, categoryGrantState, resolvePageAccess } from "./resolve";
import type { AccessPolicy, PolicyGrant, StaffOverride } from "./types";
import type { EffectiveSession } from "@/lib/portal/types";
import { readFileSync } from "node:fs";
import path from "node:path";

const managementPolicy: AccessPolicy = {
  id: "mgmt",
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
};

const adminPolicy: AccessPolicy = {
  ...managementPolicy,
  id: "admin",
  slug: "administrator",
  name: "Administrator",
  baseRole: "Administrator",
  safeguardingScope: "dsl_leads",
};

function grant(
  policyId: string,
  targetKey: string,
  bits: Partial<PolicyGrant> & Pick<PolicyGrant, "canView" | "canEdit" | "canDelete">,
  targetType: PolicyGrant["targetType"] = "page",
): PolicyGrant {
  return {
    policyId,
    targetType,
    targetKey,
    scopeOverride: bits.scopeOverride ?? null,
    deletionOverride: bits.deletionOverride ?? null,
    canView: bits.canView,
    canEdit: bits.canEdit,
    canDelete: bits.canDelete,
  };
}

describe("effective permission resolution", () => {
  it("unions custom policy allows on top of the base role", () => {
    const access = resolvePageAccess({
      pageKey: "onboarding.applicants",
      rolePolicy: adminPolicy,
      roleGrants: [grant("admin", "onboarding.applicants", { canView: true, canEdit: false, canDelete: false })],
      customPolicies: [
        {
          policy: { ...adminPolicy, id: "custom", kind: "custom", slug: "custom", name: "Extra" },
          grants: [grant("custom", "onboarding.applicants", { canView: true, canEdit: true, canDelete: true })],
        },
      ],
      overrides: [],
    });
    expect(access.view).toBe(true);
    expect(access.edit).toBe(true);
    expect(access.delete).toBe(true);
  });

  it("lets an explicit staff deny win, including over a custom allow", () => {
    const overrides: StaffOverride[] = [
      {
        id: "o1",
        profileId: "p1",
        targetType: "page",
        targetKey: "staff.records",
        viewMode: "deny",
        editMode: "inherit",
        deleteMode: "inherit",
        reason: "Leave cover ended",
        expiresAt: null,
      },
    ];
    const access = resolvePageAccess({
      pageKey: "staff.records",
      rolePolicy: adminPolicy,
      roleGrants: [grant("admin", "staff.records", { canView: true, canEdit: true, canDelete: false })],
      customPolicies: [],
      overrides,
    });
    expect(access.view).toBe(false);
    expect(access.edit).toBe(false);
  });

  it("ignores expired overrides", () => {
    const access = resolvePageAccess({
      pageKey: "staff.records",
      rolePolicy: adminPolicy,
      roleGrants: [grant("admin", "staff.records", { canView: true, canEdit: true, canDelete: false })],
      customPolicies: [],
      overrides: [
        {
          id: "o1",
          profileId: "p1",
          targetType: "page",
          targetKey: "staff.records",
          viewMode: "deny",
          editMode: "deny",
          deleteMode: "deny",
          reason: "Temporary",
          expiresAt: "2020-01-01T00:00:00.000Z",
        },
      ],
      asOf: new Date("2026-12-21T00:00:00.000Z"),
    });
    expect(access.view).toBe(true);
    expect(access.edit).toBe(true);
  });

  it("inherits category grants and lets a page grant override the category", () => {
    const inherited = resolvePageAccess({
      pageKey: "onboarding.interviews",
      rolePolicy: adminPolicy,
      roleGrants: [grant("admin", "onboarding", { canView: true, canEdit: true, canDelete: false }, "category")],
      customPolicies: [],
      overrides: [],
    });
    expect(inherited.view).toBe(true);
    expect(inherited.edit).toBe(true);

    const overridden = resolvePageAccess({
      pageKey: "onboarding.interviews",
      rolePolicy: adminPolicy,
      roleGrants: [
        grant("admin", "onboarding", { canView: true, canEdit: true, canDelete: false }, "category"),
        grant("admin", "onboarding.interviews", { canView: true, canEdit: false, canDelete: false }),
      ],
      customPolicies: [],
      overrides: [],
    });
    expect(overridden.edit).toBe(false);
  });

  it("lets a page override beat a category override", () => {
    const access = resolvePageAccess({
      pageKey: "staff.records",
      rolePolicy: adminPolicy,
      roleGrants: [grant("admin", "staff.records", { canView: true, canEdit: true, canDelete: false })],
      customPolicies: [],
      overrides: [
        {
          id: "c1",
          profileId: "p1",
          targetType: "category",
          targetKey: "staff",
          viewMode: "deny",
          editMode: "deny",
          deleteMode: "deny",
          reason: "Category deny",
          expiresAt: null,
        },
        {
          id: "p1",
          profileId: "p1",
          targetType: "page",
          targetKey: "staff.records",
          viewMode: "allow",
          editMode: "allow",
          deleteMode: "inherit",
          reason: "Page allow",
          expiresAt: null,
        },
      ],
    });
    expect(access.view).toBe(true);
    expect(access.edit).toBe(true);
  });

  it("requires View before Edit or Delete", () => {
    const access = resolvePageAccess({
      pageKey: "onboarding.applicants",
      rolePolicy: adminPolicy,
      roleGrants: [grant("admin", "onboarding.applicants", { canView: false, canEdit: true, canDelete: true })],
      customPolicies: [],
      overrides: [],
    });
    expect(access.view).toBe(false);
    expect(access.edit).toBe(false);
    expect(access.delete).toBe(false);
  });

  it("cascades a category toggle onto child pages and reports mixed state", () => {
    const start = [
      grant("admin", "onboarding.overview", { canView: true, canEdit: true, canDelete: false }),
      grant("admin", "onboarding.applicants", { canView: false, canEdit: false, canDelete: false }),
    ];
    expect(categoryGrantState(start, "admin", "onboarding", "view")).toBe("mix");
    const next = applyToggle({
      grants: start,
      policyId: "admin",
      targetType: "category",
      targetKey: "onboarding",
      action: "view",
      next: true,
    });
    expect(categoryGrantState(next, "admin", "onboarding", "view")).toBe("on");
    const off = applyToggle({
      grants: next,
      policyId: "admin",
      targetType: "page",
      targetKey: "onboarding.applicants",
      action: "view",
      next: false,
    });
    const applicant = off.find((item) => item.targetKey === "onboarding.applicants" && item.targetType === "page");
    expect(applicant?.canView).toBe(false);
    expect(applicant?.canEdit).toBe(false);
  });
});

describe("Management permissions lockout", () => {
  it("refuses to remove Management view or edit on Permissions", () => {
    const grants = [grant("mgmt", "staff.permissions", { canView: true, canEdit: false, canDelete: false })];
    expect(assertManagementPermissionsAccess({ policy: managementPolicy, grants })).toMatch(/Permissions/);
    const kept = applyToggle({
      grants: [grant("mgmt", "staff.permissions", { canView: true, canEdit: true, canDelete: false })],
      policyId: "mgmt",
      targetType: "page",
      targetKey: "staff.permissions",
      action: "view",
      next: false,
      lockedPermissions: true,
    });
    expect(kept.find((item) => item.targetKey === "staff.permissions")?.canView).toBe(true);
    expect(kept.find((item) => item.targetKey === "staff.permissions")?.canEdit).toBe(true);
  });

  it("blocks a Management override that would deny another Management user Permissions", () => {
    expect(
      overrideWouldLockOutManagement({
        actorRole: "Management",
        targetRole: "Management",
        override: {
          targetType: "page",
          targetKey: "staff.permissions",
          viewMode: "deny",
          editMode: "inherit",
        },
      }),
    ).toBe(true);
  });
});

describe("fallback and catalog", () => {
  it("keeps Management on Permissions before the migration is applied", () => {
    const session: EffectiveSession = {
      account: {
        id: "reiss",
        name: "Reiss Chambers",
        initials: "RC",
        email: "reiss@example.test",
        baseRole: "Management",
        responsibilities: [],
        workspace: "management",
        permissions: ["management.workspace.view"],
      },
      permissions: ["management.workspace.view"],
      activeTemporaryAssignments: [],
      temporaryAccessLabels: [],
    };
    expect(sessionCanViewPage(session, "staff.permissions")).toBe(true);
    expect(fallbackPageAccess({ ...session, account: { ...session.account, baseRole: "Administrator" } })["staff.permissions"].view).toBe(
      false,
    );
    expect(sessionCanViewPage(session, "staff.staff-roles")).toBe(true);
    expect(
      sessionCanViewPage(
        { ...session, pageAccess: {}, pageAccessMigrated: true },
        "staff.staff-roles",
      ),
    ).toBe(true);
    expect(fallbackPageAccess({ ...session, account: { ...session.account, baseRole: "Administrator" } })["staff.staff-roles"].view).toBe(
      false,
    );
  });

  it("seeds every catalog page in the migration", () => {
    const sql = readFileSync(
      path.join(process.cwd(), "supabase/migrations/20261221153219_staff_permissions_policies.sql"),
      "utf8",
    );
    expect(sql).not.toMatch(/drop table[\s\S]*staff_page_access/i);
    for (const page of PORTAL_PAGES) {
      if (page.key === "staff.staff-roles") continue;
      expect(sql).toContain(`'${page.key}'`);
    }
    expect(sql).toContain("has_page_access");
    expect(sql).toContain("page_scope");
  });
});
