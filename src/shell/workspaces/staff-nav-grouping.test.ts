import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PERMISSIONS } from "@/lib/permissions/capabilities";
import type { EffectiveSession, WorkspaceId } from "@/lib/portal/types";
import { MENTOR_NAV_SECTIONS, STAFF_BASE_NAV } from "./nav-manifests";
import { resolveNavigation } from "./resolve-navigation";

function session(workspace: WorkspaceId, permissions: string[]): EffectiveSession {
  return {
    account: {
      id: "example",
      name: "Example",
      initials: "EX",
      email: "example@example.test",
      baseRole: "Administrator",
      responsibilities: [],
      workspace,
      permissions,
    },
    permissions,
    activeTemporaryAssignments: [],
    temporaryAccessLabels: [],
  };
}

function labels(workspace: "administration" | "management") {
  return resolveNavigation(
    session(workspace, [
      PERMISSIONS.ADMIN_WORKSPACE_VIEW,
      PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW,
      PERMISSIONS.ADMIN_RECORDS_MANAGE,
      PERMISSIONS.ADMIN_USERS_MANAGE,
      PERMISSIONS.MANAGEMENT_PROGRAMME_SETUP,
      PERMISSIONS.MESSAGES_VIEW,
    ]),
  );
}

describe("sidebar grouping", () => {
  it("places Staff Records under Staff Management and keeps Onboarding and Marketing", () => {
    for (const workspace of ["administration", "management"] as const) {
      const sections = labels(workspace);
      const staff = sections.find((section) => section.title === "Staff Management");
      const onboarding = sections.find((section) => section.title === "Onboarding");
      const marketing = sections.find((section) => section.title === "Marketing & Recruitment");
      const reviews = sections.find((section) => section.title === "Reviews");
      expect(staff?.items.map((item) => item.label)).toEqual(
        workspace === "administration" ? ["Staff Records"] : ["Staff Records", "Closed days"],
      );
      expect(staff?.items[0]?.href).toBe(`/staff-records?from=${workspace}`);
      expect(staff?.items[0]?.permission).toBe(PERMISSIONS.ADMIN_USERS_MANAGE);
      if (workspace === "management") {
        expect(staff?.items[1]?.href).toBe("/management/settings/closed-days");
        expect(staff?.items[1]?.permission).toBe(PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW);
      }
      expect(onboarding?.items.map((item) => item.label)).toEqual([
        "Overview",
        "Applicants",
        "Interviews",
        "Inductions",
        "Employers & vacancies",
        "Activity calendar",
        "Actions",
        "Reports",
      ]);
      expect(onboarding?.items.map((item) => item.href)).toEqual([
        `/${workspace}/onboarding`,
        `/${workspace}/onboarding/candidates`,
        `/${workspace}/onboarding/interviews`,
        `/${workspace}/onboarding/inductions`,
        `/${workspace}/onboarding/employers`,
        `/${workspace}/onboarding/calendar`,
        `/${workspace}/onboarding/actions`,
        `/${workspace}/onboarding/reports`,
      ]);
      const top = sections.find((section) => !section.title);
      expect(top?.items.map((item) => item.label)).not.toContain("Add apprentice");
      expect(top?.items.map((item) => item.label)).not.toContain("Closed days");
      expect(top?.items.map((item) => item.label)).not.toContain("Apprentice progression BRAG");
      expect(top?.items.find((item) => item.href === `/${workspace}/search`)?.label).toBe("Directory");
      const apprentice = sections.find((section) => section.title === "Apprentice");
      if (workspace === "management") {
        expect(apprentice?.items).toEqual([
          {
            href: "/management/apprentice-brag",
            label: "Apprentice progression BRAG",
            permission: PERMISSIONS.MANAGEMENT_PROGRAMME_SETUP,
          },
        ]);
        const apprenticeIndex = sections.findIndex((section) => section.title === "Apprentice");
        const apprenticeshipIndex = sections.findIndex(
          (section) => section.title === "Apprenticeship Management",
        );
        expect(apprenticeIndex).toBeGreaterThan(0);
        expect(apprenticeIndex).toBeLessThan(apprenticeshipIndex);
      } else {
        expect(apprentice).toBeUndefined();
      }
      expect(marketing?.items.map((item) => item.label)).toEqual([
        "Overview",
        "Open days",
        "Employers & vacancies",
        "Activity calendar",
        "Actions",
        "Reports",
        "Settings",
      ]);
      expect(marketing?.items.map((item) => item.href)).toEqual([
        `/${workspace}/marketing`,
        `/${workspace}/marketing/open-days`,
        `/${workspace}/marketing/employers`,
        `/${workspace}/marketing/calendar`,
        `/${workspace}/marketing/actions`,
        `/reports?from=${workspace}-marketing`,
        `/${workspace}/marketing/settings`,
      ]);
      expect(marketing?.items.map((item) => item.permission)).toEqual([
        PERMISSIONS.ADMIN_RECORDS_MANAGE,
        PERMISSIONS.ADMIN_RECORDS_MANAGE,
        PERMISSIONS.ADMIN_RECORDS_MANAGE,
        PERMISSIONS.ADMIN_RECORDS_MANAGE,
        PERMISSIONS.ADMIN_RECORDS_MANAGE,
        PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW,
        PERMISSIONS.ADMIN_USERS_MANAGE,
      ]);
      expect(reviews?.items.map((item) => item.label)).toEqual([
        "Plan",
        "Review cycle",
        "Out",
        "Archive",
        "Analytics",
        "Review log",
        "Tutor reviews",
        "Settings",
      ]);
      const apprenticeship = sections.find((section) => section.title === "Apprenticeship Management");
      const expected =
        workspace === "administration"
          ? [
              "Apprenticeships",
              "Cohorts",
              "Teaching Groups",
              "Apprentice Enrolments",
              "Add apprentice",
              "Add garage",
            ]
          : [
              "Apprenticeships",
              "Cohorts",
              "Teaching Groups",
              "Apprentice Enrolments",
              "Add apprentice",
              "Add garage",
              "Programme Builder",
              "Course Builder",
              "Apprentice funding (RPL / KSB)",
              "Apprentice TNP1",
            ];
      expect(apprenticeship?.items.map((item) => item.label)).toEqual(expected);
      expect(apprenticeship?.items.find((item) => item.label === "Add apprentice")?.href).toBe(
        `/${workspace}/apprentices/new`,
      );
      expect(apprenticeship?.items.find((item) => item.label === "Add garage")?.href).toBe(
        `/${workspace}/employers/new`,
      );
      expect(apprenticeship?.items.map((item) => item.permission)).toEqual(
        workspace === "administration"
          ? Array(6).fill(PERMISSIONS.ADMIN_RECORDS_MANAGE)
          : [
              PERMISSIONS.ADMIN_RECORDS_MANAGE,
              PERMISSIONS.ADMIN_RECORDS_MANAGE,
              PERMISSIONS.ADMIN_RECORDS_MANAGE,
              PERMISSIONS.ADMIN_RECORDS_MANAGE,
              PERMISSIONS.ADMIN_RECORDS_MANAGE,
              PERMISSIONS.ADMIN_RECORDS_MANAGE,
              PERMISSIONS.MANAGEMENT_PROGRAMME_SETUP,
              PERMISSIONS.MANAGEMENT_PROGRAMME_SETUP,
              PERMISSIONS.MANAGEMENT_PROGRAMME_SETUP,
              PERMISSIONS.MANAGEMENT_PROGRAMME_SETUP,
            ],
      );
      const leaves = sections.flatMap((section) => section.items.map((item) => item.href));
      expect(leaves.filter((href) => href === `/${workspace}/staff`)).toEqual([]);
      expect(new Set(leaves).size).toBe(leaves.length);
    }
  });

  it("shows the existing review queue only to reviews.manage", () => {
    const hidden = resolveNavigation(
      session("management", [PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW, PERMISSIONS.ADMIN_RECORDS_MANAGE]),
    );
    expect(hidden.find((section) => section.title === "Reviews")?.items.map((item) => item.label)).toEqual([
      "Plan",
      "Review cycle",
      "Out",
      "Archive",
      "Analytics",
      "Review log",
      "Tutor reviews",
      "Settings",
    ]);
    const shown = resolveNavigation(
      session("administration", [
        PERMISSIONS.ADMIN_WORKSPACE_VIEW,
        PERMISSIONS.REVIEWS_MANAGE,
      ]),
    );
    const reviews = shown.find((section) => section.title === "Reviews");
    expect(reviews?.items.map((item) => item.label)).toEqual(["Review queue"]);
    expect(reviews?.items[0]?.href).toBe("/reviews?from=administration");
    expect(reviews?.items[0]?.permission).toBe(PERMISSIONS.REVIEWS_MANAGE);
  });

  it("hides Staff Management when none of its pages are allowed", () => {
    const sections = resolveNavigation(
      session("administration", [PERMISSIONS.ADMIN_WORKSPACE_VIEW, PERMISSIONS.ADMIN_RECORDS_MANAGE]),
    );
    expect(sections.some((section) => section.title === "Staff Management")).toBe(false);
    expect(sections.some((section) => section.title === "Onboarding")).toBe(true);
    const recordsOnly = resolveNavigation(
      session("management", [PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW, PERMISSIONS.ADMIN_RECORDS_MANAGE]),
    );
    expect(
      recordsOnly.find((section) => section.title === "Apprenticeship Management")?.items.map((item) => item.label),
    ).toEqual([
      "Apprenticeships",
      "Cohorts",
      "Teaching Groups",
      "Apprentice Enrolments",
      "Add apprentice",
      "Add garage",
    ]);
    const setupOnly = resolveNavigation(
      session("management", [PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW, PERMISSIONS.MANAGEMENT_PROGRAMME_SETUP]),
    );
    expect(
      setupOnly.find((section) => section.title === "Apprenticeship Management")?.items.map((item) => item.label),
    ).toEqual([
      "Programme Builder",
      "Course Builder",
      "Apprentice funding (RPL / KSB)",
      "Apprentice TNP1",
    ]);
    const neither = resolveNavigation(session("management", [PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW]));
    expect(neither.some((section) => section.title === "Apprenticeship Management")).toBe(false);
  });

  it("keeps the Staff page route and renders headings as text, not links", () => {
    const routes = readFileSync(
      path.join(process.cwd(), "src/shell/workspaces/render-workspace-page.tsx"),
      "utf8",
    );
    expect(routes).toContain('case "staff"');
    expect(routes).toContain("return <AdminStaffScreen");
    const sidebar = readFileSync(
      path.join(process.cwd(), "src/shell/SidebarNavigation.tsx"),
      "utf8",
    );
    expect(sidebar).toContain("<p className={styles.sectionTitle}>{section.title}</p>");
    expect(sidebar).not.toContain("drill");
  });

  it("keeps Closed days inside Staff Management for management workspace access alone", () => {
    const closedDaysOnly = resolveNavigation(
      session("management", [PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW]),
    );
    const staff = closedDaysOnly.find((section) => section.title === "Staff Management");
    expect(staff?.items.map((item) => ({ label: item.label, href: item.href, permission: item.permission }))).toEqual([
      {
        label: "Closed days",
        href: "/management/settings/closed-days",
        permission: PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW,
      },
    ]);
    expect(closedDaysOnly.find((section) => !section.title)?.items.map((item) => item.label)).not.toContain(
      "Closed days",
    );

    const withRecords = resolveNavigation(
      session("management", [PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW, PERMISSIONS.ADMIN_USERS_MANAGE]),
    );
    expect(
      withRecords.find((section) => section.title === "Staff Management")?.items.map((item) => item.label),
    ).toEqual(["Staff Records", "Closed days"]);

    const management = resolveNavigation({
      ...session("management", [
        PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW,
        PERMISSIONS.ADMIN_USERS_MANAGE,
        PERMISSIONS.MANAGEMENT_ROLES_ASSIGN,
      ]),
      account: {
        ...session("management", []).account,
        baseRole: "Management",
      },
    });
    expect(
      management.find((section) => section.title === "Staff Management")?.items.map((item) => item.label),
    ).toEqual(["Staff Records", "Closed days", "Staff roles", "Permissions"]);

    const recordsWithoutWorkspace = resolveNavigation(
      session("management", [PERMISSIONS.ADMIN_USERS_MANAGE]),
    );
    expect(
      recordsWithoutWorkspace.find((section) => section.title === "Staff Management")?.items.map((item) => item.label),
    ).toEqual(["Staff Records"]);
  });

  it("shows the Apprentice category only when progression BRAG is allowed", () => {
    const hidden = resolveNavigation(session("management", [PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW]));
    expect(hidden.some((section) => section.title === "Apprentice")).toBe(false);
    const shown = resolveNavigation(
      session("management", [PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW, PERMISSIONS.MANAGEMENT_PROGRAMME_SETUP]),
    );
    expect(shown.find((section) => section.title === "Apprentice")?.items.map((item) => item.label)).toEqual([
      "Apprentice progression BRAG",
    ]);
    const administration = resolveNavigation(
      session("administration", [PERMISSIONS.ADMIN_WORKSPACE_VIEW, PERMISSIONS.MANAGEMENT_PROGRAMME_SETUP]),
    );
    expect(administration.some((section) => section.title === "Apprentice")).toBe(false);
    const screen = readFileSync(
      path.join(process.cwd(), "src/features/programme-delivery/screens/ManagementApprenticeBragScreen.tsx"),
      "utf8",
    );
    expect(screen).toContain('eyebrow="Apprentice › Apprentice progression BRAG"');
  });

  it("names the search route Directory in every workspace that lists it", () => {
    const staffNav = resolveNavigation(session("staff", [PERMISSIONS.STAFF_WORKSPACE_VIEW]));
    expect(staffNav.flatMap((section) => section.items).find((item) => item.href === "/staff/search")?.label).toBe(
      "Directory",
    );
    expect(STAFF_BASE_NAV.find((item) => item.href === "/staff/search")?.label).toBe("Directory");
    expect(
      MENTOR_NAV_SECTIONS.flatMap((section) => section.items).find((item) => item.href === "/staff/search")?.label,
    ).toBe("Directory");
    const mentor = resolveNavigation(
      session("staff", [
        PERMISSIONS.STAFF_WORKSPACE_VIEW,
        PERMISSIONS.APPRENTICE_CASELOAD_VIEW,
        PERMISSIONS.PROGRESS_MONITOR,
      ]),
    );
    expect(mentor.flatMap((section) => section.items).find((item) => item.href === "/staff/search")?.label).toBe(
      "Directory",
    );
  });
});
