/** @vitest-environment happy-dom */

import { readFileSync } from "node:fs";
import path from "node:path";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PermissionsEditor } from "./PermissionsEditor";
import type { AccessPolicy, PolicyGrant, StaffMember } from "../domain/types";
import { PORTAL_PAGES } from "../domain/catalog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("./permissions-actions", () => ({
  savePolicyAction: vi.fn(async () => ({ ok: true, version: 2 })),
  createCustomPolicyAction: vi.fn(async () => ({ ok: true, policyId: "new" })),
  copyPolicyGrantsAction: vi.fn(async () => ({ ok: true, grants: [] })),
  setStaffPolicyAssignmentAction: vi.fn(async () => ({ ok: true })),
  saveStaffOverrideAction: vi.fn(async () => ({ ok: true, id: "ov" })),
  deleteStaffOverrideAction: vi.fn(async () => ({ ok: true })),
}));

const policies: AccessPolicy[] = [
  {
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
  },
  {
    id: "admin",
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
    id: "tutor",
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

function grantsFor(policyId: string, view: boolean): PolicyGrant[] {
  return PORTAL_PAGES.map((page) => ({
    policyId,
    targetType: "page" as const,
    targetKey: page.key,
    canView: view,
    canEdit: view && page.supportsEdit,
    canDelete: false,
    scopeOverride: null,
    deletionOverride: null,
  }));
}

const staff: StaffMember[] = [
  { id: "1", name: "Anne-Marie Sanderson", initials: "AS", baseRole: "Administrator", status: "Active", customPolicyIds: [], overrideCount: 0 },
  { id: "2", name: "Charlotte McLaughlin", initials: "CM", baseRole: "Administrator", status: "Invited", customPolicyIds: [], overrideCount: 0 },
  { id: "3", name: "Neil Corfield", initials: "NR", baseRole: "Administrator", status: "Invited", customPolicyIds: [], overrideCount: 0 },
  { id: "4", name: "Rob Ruston", initials: "RR", baseRole: "Administrator", status: "Invited", customPolicyIds: [], overrideCount: 0 },
];

function renderClient(element: React.ReactElement) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(element);
  });
  return { host, root };
}

describe("Permissions screen", () => {
  let roots: Array<{ host: HTMLDivElement; root: Root }> = [];

  afterEach(() => {
    for (const item of roots) {
      act(() => item.root.unmount());
      item.host.remove();
    }
    roots = [];
    document.body.innerHTML = "";
  });

  function mount() {
    const rendered = renderClient(
      createElement(PermissionsEditor, {
        policies,
        grants: [...grantsFor("mgmt", true), ...grantsFor("admin", true), ...grantsFor("tutor", false)],
        staff,
        overrides: [],
        changeLog: [
          {
            id: "log-1",
            occurredAt: "2026-12-21T10:00:00.000Z",
            actorName: "Reiss Chambers",
            action: "save",
            summary: "Updated Administrator permissions",
            entityType: "access_policy",
          },
        ],
        loadError: null,
        migrated: true,
      }),
    );
    roots.push(rendered);
    return rendered.host;
  }

  it("shows the approved header, role strip, and Administrator matrix", () => {
    const host = mount();
    expect(host.textContent).toContain("Staff Management › Permissions");
    expect(host.textContent).toContain("Roles & policies");
    expect(host.textContent).toContain("None yet");
    expect(host.textContent).toContain("Administrator");
    expect(host.textContent).toContain("Save changes");
    expect(host.textContent).toContain("Policy rules");
    expect(host.textContent).toContain("Soft delete only");
    expect(host.textContent).toContain("Staff on this role");
    expect(host.textContent).toContain("Anne-Marie Sanderson");
  });

  it("switches roles and expands a category with mixed child access", () => {
    const host = mount();
    const tutor = [...host.querySelectorAll("button")].find((button) => button.textContent?.includes("Tutor"));
    act(() => tutor?.click());
    expect(host.textContent).toContain("Tutor");

    const admin = [...host.querySelectorAll("button")].find((button) => button.textContent?.includes("Administrator"));
    act(() => admin?.click());
    expect(host.textContent).toContain("Staff Records");
    expect(host.textContent).toContain("Permissions");
    expect(host.textContent).toContain("New");
  });

  it("cascades a category view toggle and keeps policy rules interactive", () => {
    const host = mount();
    const view = host.querySelector('button[aria-label="Onboarding view"]') as HTMLButtonElement;
    act(() => view.click());
    const applicants = host.querySelector('button[aria-label="Applicants view"]') as HTMLButtonElement;
    expect(applicants.getAttribute("aria-pressed")).toBe("false");

    const own = [...host.querySelectorAll("button")].find((button) => button.textContent === "Own records only");
    act(() => own?.click());
    expect(own?.className).toMatch(/optOn/);
  });

  it("opens staff overrides and the change log tabs", () => {
    const host = mount();
    const overrides = [...host.querySelectorAll("button")].find((button) => button.textContent === "Staff overrides");
    act(() => overrides?.click());
    expect(host.querySelector('input[aria-label="Search staff"]')).toBeTruthy();
    expect(host.textContent).toContain("Anne-Marie Sanderson");

    const log = [...host.querySelectorAll("button")].find((button) => button.textContent === "Change log");
    act(() => log?.click());
    expect(host.textContent).toContain("Updated Administrator permissions");
  });

  it("keeps staff overrides and the change log in scrollable fill panels", () => {
    const host = mount();
    const overrides = [...host.querySelectorAll("button")].find((button) => button.textContent === "Staff overrides");
    act(() => overrides?.click());

    const panel = host.querySelector('[data-testid="staff-overrides-panel"]');
    const search = host.querySelector('input[aria-label="Search staff"]');
    const staffScroll = host.querySelector('[data-testid="staff-list-scroll"]');
    expect(panel).toBeTruthy();
    expect(search).toBeTruthy();
    expect(staffScroll).toBeTruthy();
    expect(panel?.contains(search)).toBe(true);
    expect(panel?.contains(staffScroll)).toBe(true);
    expect(staffScroll?.contains(search)).toBe(false);
    expect(staffScroll?.textContent).toContain("Anne-Marie Sanderson");
    expect(staffScroll?.textContent).toContain("Rob Ruston");

    const staffRow = [...(staffScroll?.querySelectorAll("button") ?? [])].find((button) =>
      button.textContent?.includes("Charlotte McLaughlin"),
    );
    act(() => staffRow?.click());
    expect(host.querySelector('input[aria-label="Search staff"]')).toBeNull();
    expect(host.textContent).toContain("Back");
    expect(host.textContent).toContain("Save override");
    expect(host.textContent).toContain("Charlotte McLaughlin");
    const overrideScroll = host.querySelector('[data-testid="staff-override-scroll"]');
    expect(overrideScroll).toBeTruthy();
    expect(overrideScroll?.textContent).toContain("Overrides");
    expect(host.querySelector('[data-testid="staff-overrides-panel"]')?.contains(overrideScroll)).toBe(true);

    const back = [...host.querySelectorAll("button")].find((button) => button.textContent === "Back");
    act(() => back?.click());
    expect(host.querySelector('input[aria-label="Search staff"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="staff-list-scroll"]')).toBeTruthy();

    const log = [...host.querySelectorAll("button")].find((button) => button.textContent === "Change log");
    act(() => log?.click());
    const logPanel = host.querySelector('[data-testid="change-log-panel"]');
    const logScroll = host.querySelector('[data-testid="change-log-scroll"]');
    expect(logPanel).toBeTruthy();
    expect(logScroll).toBeTruthy();
    expect(logPanel?.contains(logScroll)).toBe(true);
    expect(logScroll?.textContent).toContain("Updated Administrator permissions");
  });

  it("lets the policy rules card scroll inside the roles layout", () => {
    const host = mount();
    const rulesScroll = host.querySelector('[data-testid="policy-rules-scroll"]');
    expect(rulesScroll).toBeTruthy();
    expect(rulesScroll?.textContent).toContain("Record scope");
    expect(rulesScroll?.textContent).toContain("Staff on this role");
  });

  it("defines fill-and-scroll rules for staff overrides, the change log, and policy rules", () => {
    const css = readFileSync(path.join(process.cwd(), "src/features/permissions/screens/permissions.module.css"), "utf8");
    expect(css).toMatch(/\.panel\s*\{[^}]*flex:\s*1;[^}]*min-height:\s*0;[^}]*display:\s*flex;[^}]*flex-direction:\s*column;[^}]*overflow:\s*hidden;/s);
    expect(css).toMatch(/\.panelScroll\s*\{[^}]*flex:\s*1;[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto;/s);
    expect(css).toMatch(/\.rpBody\s*\{[^}]*flex:\s*1;[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto;/s);
    expect(css).toMatch(/\.search\s*\{[^}]*flex:\s*none;/s);
    expect(css).toMatch(/\.panelHead\s*\{[^}]*flex:\s*none;/s);
  });
});
