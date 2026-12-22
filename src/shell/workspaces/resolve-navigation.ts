import type { EffectiveSession, NavGroupId, NavSection } from "@/lib/portal/types";
import { hasPermission } from "@/lib/permissions/effective-permissions";
import { PERMISSIONS } from "@/lib/permissions/capabilities";
import { STAFF_BASE_NAV, MENTOR_NAV_SECTIONS, CURRICULUM_NAV } from "./nav-manifests";
import { isMentorStaffSession } from "@/lib/permissions/workspace";
import { pageKeyForHref } from "@/features/permissions/domain/catalog";
import { sessionCanViewPage } from "@/features/permissions/domain/fallback";
import { PERMISSIONS_PAGE_KEY, STAFF_ROLES_PAGE_KEY } from "@/features/permissions/domain/types";

function marketingSection(workspace: "administration" | "management") {
  const records = PERMISSIONS.ADMIN_RECORDS_MANAGE;
  const base = `/${workspace}/marketing`;
  return {
    title: "Marketing & Recruitment",
    items: [
      { href: base, label: "Overview", permission: records },
      { href: `${base}/open-days`, label: "Open days", permission: records },
      { href: `${base}/employers`, label: "Employers & vacancies", permission: records },
      { href: `${base}/calendar`, label: "Activity calendar", permission: records },
      { href: `${base}/actions`, label: "Actions", permission: records },
      {
        href: `/reports?from=${workspace}-marketing`,
        label: "Reports",
        permission: PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW,
      },
      { href: `${base}/settings`, label: "Settings", permission: PERMISSIONS.ADMIN_USERS_MANAGE },
    ],
  };
}

function reviewsSection(workspace: "administration" | "management") {
  const base = `/${workspace}/reviews`;
  const records = PERMISSIONS.ADMIN_RECORDS_MANAGE;
  return {
    title: "Reviews",
    items: [
      { href: `${base}/plan`, label: "Plan", permission: records },
      { href: `${base}/cycle`, label: "Review cycle", permission: records },
      { href: `${base}/out`, label: "Out", permission: records },
      { href: `${base}/archive`, label: "Archive", permission: records },
      { href: `${base}/analytics`, label: "Analytics", permission: records },
      { href: `${base}/log`, label: "Review log", permission: records },
      { href: `${base}/tutor-reviews`, label: "Tutor reviews", permission: records },
      { href: `${base}/settings`, label: "Settings", permission: records },
      {
        href: `/reviews?from=${workspace}`,
        label: "Review queue",
        permission: PERMISSIONS.REVIEWS_MANAGE,
      },
    ],
  };
}

function apprenticeSection() {
  return {
    title: "Apprentice",
    items: [
      {
        href: "/management/apprentice-brag",
        label: "Apprentice progression BRAG",
        permission: PERMISSIONS.MANAGEMENT_PROGRAMME_SETUP,
      },
    ],
  };
}

function apprenticeshipManagementSection(workspace: "administration" | "management") {
  const records = PERMISSIONS.ADMIN_RECORDS_MANAGE;
  const setup = PERMISSIONS.MANAGEMENT_PROGRAMME_SETUP;
  const items =
    workspace === "administration"
      ? [
          { href: "/administration/programmes", label: "Apprenticeships", permission: records },
          { href: "/administration/cohorts", label: "Cohorts", permission: records },
          { href: "/administration/teaching-groups", label: "Teaching Groups", permission: records },
          { href: "/administration/enrolments", label: "Apprentice Enrolments", permission: records },
          { href: "/administration/apprentices/new", label: "Add apprentice", permission: records },
          { href: "/administration/employers/new", label: "Add garage", permission: records },
        ]
      : [
          { href: "/management/programmes-records", label: "Apprenticeships", permission: records },
          { href: "/management/cohorts", label: "Cohorts", permission: records },
          { href: "/management/teaching-groups", label: "Teaching Groups", permission: records },
          { href: "/management/enrolments", label: "Apprentice Enrolments", permission: records },
          { href: "/management/apprentices/new", label: "Add apprentice", permission: records },
          { href: "/management/employers/new", label: "Add garage", permission: records },
          { href: "/management/programme-builder", label: "Programme Builder", permission: setup },
          { href: "/management/course-builder", label: "Course Builder", permission: setup },
          { href: "/management/apprentice-funding", label: "Apprentice funding (RPL / KSB)", permission: setup },
          { href: "/management/apprentice-tnp", label: "Apprentice TNP1", permission: setup },
        ];
  return { title: "Apprenticeship Management", items };
}

function staffSection(workspace: "administration" | "management") {
  const items: NavSection["items"] = [
    {
      href: `/staff-records?from=${workspace}`,
      label: "Staff Records",
      permission: PERMISSIONS.ADMIN_USERS_MANAGE,
    },
  ];
  if (workspace === "management") {
    items.push({
      href: "/management/settings/closed-days",
      label: "Closed days",
      permission: PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW,
    });
    items.push({
      href: "/management/staff-roles",
      label: "Staff roles",
      permission: PERMISSIONS.MANAGEMENT_ROLES_ASSIGN,
    });
    items.push({
      href: "/management/permissions",
      label: "Permissions",
      permission: PERMISSIONS.MANAGEMENT_ROLES_ASSIGN,
    });
  }
  // Shown whenever at least one child is allowed. Closed days stays available
  // without the staff-records permission.
  return { title: "Staff Management", items };
}

function onboardingSection(workspace: "administration" | "management") {
  const base = `/${workspace}/onboarding`;
  return {
    title: "Onboarding",
    items: [
      { href: base, label: "Overview", permission: PERMISSIONS.ADMIN_RECORDS_MANAGE },
      { href: `${base}/candidates`, label: "Applicants", permission: PERMISSIONS.ADMIN_RECORDS_MANAGE },
      { href: `${base}/interviews`, label: "Interviews", permission: PERMISSIONS.ADMIN_RECORDS_MANAGE },
      { href: `${base}/inductions`, label: "Inductions", permission: PERMISSIONS.ADMIN_RECORDS_MANAGE },
      { href: `${base}/employers`, label: "Employers & vacancies", permission: PERMISSIONS.ADMIN_RECORDS_MANAGE },
      { href: `${base}/calendar`, label: "Activity calendar", permission: PERMISSIONS.ADMIN_RECORDS_MANAGE },
      { href: `${base}/actions`, label: "Actions", permission: PERMISSIONS.ADMIN_RECORDS_MANAGE },
      { href: `${base}/reports`, label: "Reports", permission: PERMISSIONS.ADMIN_RECORDS_MANAGE },
    ],
  };
}

function canSeeNavItem(session: EffectiveSession, item: NavSection["items"][number]): boolean {
  const pageKey = pageKeyForHref(item.href);
  if (pageKey === PERMISSIONS_PAGE_KEY || pageKey === STAFF_ROLES_PAGE_KEY) {
    return session.account.baseRole === "Management" && sessionCanViewPage(session, pageKey);
  }
  if (session.pageAccess && pageKey) {
    return sessionCanViewPage(session, pageKey);
  }
  return hasPermission(session, item.permission);
}

function filterSection(
  session: EffectiveSession,
  section: NavSection,
): NavSection | null {
  const items = section.items.filter((item) => canSeeNavItem(session, item));
  if (items.length === 0) return null;
  return { ...section, items };
}

function filterSections(
  session: EffectiveSession,
  sections: NavSection[],
): NavSection[] {
  return sections
    .map((s) => filterSection(session, s))
    .filter((s): s is NavSection => s !== null);
}

function grouped(group: NavGroupId, section: NavSection): NavSection {
  return { ...section, group };
}

export function resolveNavigation(session: EffectiveSession): NavSection[] {
  const { workspace } = session.account;

  if (workspace === "apprentice") {
    return filterSections(session, [
      {
        items: [
          { href: "/apprentice/dashboard", label: "Dashboard", permission: PERMISSIONS.APPRENTICE_WORKSPACE_OWN },
          { href: "/apprentice/learning", label: "My Learning", permission: PERMISSIONS.APPRENTICE_MODULES_VIEW },
          { href: "/apprentice/progress", label: "Progress", permission: PERMISSIONS.APPRENTICE_WORKSPACE_OWN },
          {
            href: "/apprentice/tracking",
            label: "Tasks & evidence",
            permission: PERMISSIONS.APPRENTICE_MODULES_VIEW,
          },
          { href: "/apprentice/otj", label: "OTJ hours", permission: PERMISSIONS.APPRENTICE_OTJ_VIEW },
          { href: "/apprentice/documents", label: "Documents", permission: PERMISSIONS.APPRENTICE_WORKSPACE_OWN },
          { href: "/apprentice/attendance", label: "Attendance", permission: PERMISSIONS.APPRENTICE_WORKSPACE_OWN },
          { href: "/apprentice/reviews", label: "Reviews", permission: PERMISSIONS.APPRENTICE_WORKSPACE_OWN },
          { href: "/apprentice/cv", label: "CV builder", permission: PERMISSIONS.APPRENTICE_WORKSPACE_OWN },
          { href: "/apprentice/messages", label: "Messages", permission: PERMISSIONS.MESSAGES_VIEW },
          { href: "/apprentice/support", label: "Support", permission: PERMISSIONS.APPRENTICE_WORKSPACE_OWN },
        ],
      },
    ]);
  }

  if (workspace === "employer") {
    return filterSections(session, [
      {
        items: [
          { href: "/employer/dashboard", label: "Dashboard", permission: PERMISSIONS.EMPLOYER_WORKSPACE_VIEW },
          { href: "/employer/apprentice", label: "Apprentice Overview", permission: PERMISSIONS.EMPLOYER_APPRENTICE_VIEW },
          { href: "/employer/progress", label: "Progress", permission: PERMISSIONS.EMPLOYER_APPRENTICE_VIEW },
          { href: "/employer/attendance", label: "Attendance", permission: PERMISSIONS.EMPLOYER_APPRENTICE_VIEW },
          { href: "/employer/otj", label: "OTJ hours", permission: PERMISSIONS.EMPLOYER_APPRENTICE_VIEW },
          { href: "/employer/reviews", label: "Reviews", permission: PERMISSIONS.EMPLOYER_APPRENTICE_VIEW },
          { href: "/employer/documents", label: "Documents", permission: PERMISSIONS.EMPLOYER_APPRENTICE_VIEW },
          { href: "/employer/messages", label: "Messages", permission: PERMISSIONS.MESSAGES_VIEW },
          { href: "/employer/support", label: "Support & Concerns", permission: PERMISSIONS.EMPLOYER_ASK_GTA },
        ],
      },
    ]);
  }

  if (workspace === "staff") {
    const sections: NavSection[] = [];

    if (isMentorStaffSession(session)) {
      sections.push(...MENTOR_NAV_SECTIONS);
    } else {
      sections.push({
        title: "Staff Workspace",
        items: STAFF_BASE_NAV,
      });
    }

    if (hasPermission(session, PERMISSIONS.CURRICULUM_MANAGEMENT_VIEW)) {
      sections.push({ title: "Curriculum Management", items: CURRICULUM_NAV });
    }

    return filterSections(session, sections);
  }

  if (workspace === "quality") {
    return filterSections(session, [
      {
        items: [
          { href: "/quality/dashboard", label: "Quality Dashboard", permission: PERMISSIONS.QUALITY_WORKSPACE_VIEW },
          { href: "/quality/audits", label: "Curriculum Audits", permission: PERMISSIONS.QUALITY_AUDITS_VIEW },
          { href: "/quality/observations", label: "Teaching Observations", permission: PERMISSIONS.QUALITY_AUDITS_VIEW },
          { href: "/quality/sampling", label: "Assessment Sampling", permission: PERMISSIONS.QUALITY_AUDITS_VIEW },
          { href: "/quality/compliance", label: "Compliance Checks", permission: PERMISSIONS.QUALITY_FINDINGS_VIEW },
          { href: "/quality/findings", label: "Findings", permission: PERMISSIONS.QUALITY_FINDINGS_VIEW },
          { href: "/quality/improvements", label: "Improvement Actions", permission: PERMISSIONS.QUALITY_FINDINGS_VIEW },
          { href: "/quality/feedback-trends", label: "Curriculum Feedback Trends", permission: PERMISSIONS.CURRICULUM_FEEDBACK_MANAGE },
          { href: "/quality/history", label: "Version & Change History", permission: PERMISSIONS.CURRICULUM_HISTORY_VIEW },
          { href: "/quality/shared-drive", label: "Shared Drive", permission: PERMISSIONS.QUALITY_WORKSPACE_VIEW },
          { href: "/apprentices/lifecycle", label: "Apprentice Lifecycle", permission: PERMISSIONS.LIFECYCLE_KANBAN_VIEW },
        ],
      },
    ]);
  }

  if (workspace === "management") {
    return filterSections(session, [
      grouped("workspace", {
        items: [
          { href: "/management/dashboard", label: "Management Dashboard", permission: PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW },
          { href: "/management/search", label: "Directory", permission: PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW },
          { href: "/management/shared-drive", label: "Shared Drive", permission: PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW },
          { href: "/management/messages", label: "Messages", permission: PERMISSIONS.MESSAGES_VIEW },
        ],
      }),
      grouped("journey", marketingSection("management")),
      grouped("journey", onboardingSection("management")),
      grouped("journey", apprenticeshipManagementSection("management")),
      grouped("journey", apprenticeSection()),
      grouped("journey", reviewsSection("management")),
      grouped("governance", {
        items: [
          { href: "/management/safeguarding", label: "Safeguarding", permission: PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW },
        ],
      }),
      grouped("governance", staffSection("management")),
    ]);
  }

  if (workspace === "administration") {
    return filterSections(session, [
      grouped("workspace", {
        items: [
          { href: "/administration/dashboard", label: "Administration Dashboard", permission: PERMISSIONS.ADMIN_WORKSPACE_VIEW },
          { href: "/administration/search", label: "Directory", permission: PERMISSIONS.ADMIN_WORKSPACE_VIEW },
          { href: "/administration/accounts", label: "Apprentice Account Setup", permission: PERMISSIONS.ADMIN_USERS_MANAGE },
          { href: "/administration/shared-drive", label: "Shared Drive", permission: PERMISSIONS.ADMIN_RECORDS_MANAGE },
          { href: "/administration/messages", label: "Messages", permission: PERMISSIONS.MESSAGES_VIEW },
        ],
      }),
      grouped("journey", marketingSection("administration")),
      grouped("journey", onboardingSection("administration")),
      grouped("journey", apprenticeshipManagementSection("administration")),
      grouped("journey", reviewsSection("administration")),
      grouped("governance", {
        items: [
          { href: "/administration/safeguarding", label: "Safeguarding", permission: PERMISSIONS.ADMIN_WORKSPACE_VIEW },
        ],
      }),
      grouped("governance", staffSection("administration")),
    ]);
  }

  if (workspace === "safeguarding") {
    return filterSections(session, [
      {
        items: [
          {
            href: "/safeguarding/dashboard",
            label: "Safeguarding",
            permission: PERMISSIONS.SAFEGUARDING_WORKSPACE_VIEW,
          },
        ],
      },
    ]);
  }

  return [];
}
