import type { PortalCategory, PortalPage } from "./types";

type PageDraft = Omit<PortalPage, "sortOrder" | "categoryKey" | "categoryLabel"> & {
  categoryKey: string;
  categoryLabel: string;
};

function page(
  categoryKey: string,
  categoryLabel: string,
  key: string,
  label: string,
  route: string,
  options: Partial<Pick<PortalPage, "aliases" | "supportsEdit" | "supportsDelete" | "isNew" | "lockedPolicy">> = {},
): PageDraft {
  return {
    key,
    categoryKey,
    categoryLabel,
    label,
    route,
    aliases: options.aliases ?? [],
    supportsEdit: options.supportsEdit ?? true,
    supportsDelete: options.supportsDelete ?? false,
    isNew: options.isNew,
    lockedPolicy: options.lockedPolicy,
  };
}

const DRAFTS: PageDraft[] = [
  page("general", "General", "general.management-dashboard", "Management Dashboard", "/management/dashboard", {
    aliases: ["/administration/dashboard"],
    supportsEdit: false,
  }),
  page("general", "General", "general.directory", "Directory", "/management/search", {
    aliases: ["/administration/search"],
    supportsEdit: false,
  }),
  page("general", "General", "general.accounts", "Apprentice Account Setup", "/administration/accounts"),
  page("general", "General", "general.shared-drive", "Shared Drive", "/management/shared-drive", {
    aliases: ["/administration/shared-drive", "/staff/shared-drive", "/quality/shared-drive"],
  }),
  page("general", "General", "general.messages", "Messages", "/management/messages", {
    aliases: ["/administration/messages", "/staff/messages"],
  }),
  page("general", "General", "general.safeguarding", "Safeguarding", "/management/safeguarding", {
    aliases: ["/administration/safeguarding", "/safeguarding/dashboard"],
  }),

  page("apprentice", "Apprentice", "apprentice.brag", "Apprentice progression BRAG", "/management/apprentice-brag", {
    supportsDelete: false,
  }),

  page("apprenticeship", "Apprenticeship Management", "apprenticeship.programmes", "Apprenticeships", "/management/programmes-records", {
    aliases: ["/administration/programmes"],
    supportsDelete: true,
  }),
  page("apprenticeship", "Apprenticeship Management", "apprenticeship.cohorts", "Cohorts", "/management/cohorts", {
    aliases: ["/administration/cohorts"],
    supportsDelete: true,
  }),
  page("apprenticeship", "Apprenticeship Management", "apprenticeship.teaching-groups", "Teaching Groups", "/management/teaching-groups", {
    aliases: ["/administration/teaching-groups"],
    supportsDelete: true,
  }),
  page("apprenticeship", "Apprenticeship Management", "apprenticeship.enrolments", "Apprentice Enrolments", "/management/enrolments", {
    aliases: ["/administration/enrolments"],
    supportsDelete: true,
  }),
  page("apprenticeship", "Apprenticeship Management", "apprenticeship.add-apprentice", "Add apprentice", "/management/apprentices/new", {
    aliases: ["/administration/apprentices/new"],
  }),
  page("apprenticeship", "Apprenticeship Management", "apprenticeship.add-garage", "Add garage", "/management/employers/new", {
    aliases: ["/administration/employers/new"],
  }),
  page("apprenticeship", "Apprenticeship Management", "apprenticeship.programme-builder", "Programme Builder", "/management/programme-builder"),
  page("apprenticeship", "Apprenticeship Management", "apprenticeship.course-builder", "Course Builder", "/management/course-builder"),
  page("apprenticeship", "Apprenticeship Management", "apprenticeship.funding", "Apprentice funding (RPL / KSB)", "/management/apprentice-funding"),
  page("apprenticeship", "Apprenticeship Management", "apprenticeship.tnp", "Apprentice TNP1", "/management/apprentice-tnp"),

  page("staff", "Staff Management", "staff.records", "Staff Records", "/staff-records", {
    supportsDelete: true,
  }),
  page("staff", "Staff Management", "staff.closed-days", "Closed days", "/management/settings/closed-days", {
    supportsDelete: true,
  }),
  page("staff", "Staff Management", "staff.staff-roles", "Staff roles", "/management/staff-roles", {
    supportsDelete: false,
    isNew: true,
    lockedPolicy: true,
  }),
  page("staff", "Staff Management", "staff.permissions", "Permissions", "/management/permissions", {
    supportsDelete: false,
    isNew: true,
    lockedPolicy: true,
  }),

  page("marketing", "Marketing & Recruitment", "marketing.overview", "Overview", "/management/marketing", {
    aliases: ["/administration/marketing"],
    supportsEdit: false,
  }),
  page("marketing", "Marketing & Recruitment", "marketing.open-days", "Open days", "/management/marketing/open-days", {
    aliases: ["/administration/marketing/open-days"],
    supportsDelete: true,
  }),
  page("marketing", "Marketing & Recruitment", "marketing.employers", "Employers & vacancies", "/management/marketing/employers", {
    aliases: ["/administration/marketing/employers"],
    supportsDelete: true,
  }),
  page("marketing", "Marketing & Recruitment", "marketing.calendar", "Activity calendar", "/management/marketing/calendar", {
    aliases: ["/administration/marketing/calendar"],
    supportsEdit: false,
  }),
  page("marketing", "Marketing & Recruitment", "marketing.actions", "Actions", "/management/marketing/actions", {
    aliases: ["/administration/marketing/actions"],
    supportsDelete: true,
  }),
  page("marketing", "Marketing & Recruitment", "marketing.reports", "Reports", "/reports", {
    supportsEdit: false,
  }),
  page("marketing", "Marketing & Recruitment", "marketing.settings", "Settings", "/management/marketing/settings", {
    aliases: ["/administration/marketing/settings"],
  }),

  page("onboarding", "Onboarding", "onboarding.overview", "Overview", "/management/onboarding", {
    aliases: ["/administration/onboarding"],
    supportsDelete: false,
  }),
  page("onboarding", "Onboarding", "onboarding.applicants", "Applicants", "/management/onboarding/candidates", {
    aliases: ["/administration/onboarding/candidates"],
    supportsDelete: true,
  }),
  page("onboarding", "Onboarding", "onboarding.interviews", "Interviews", "/management/onboarding/interviews", {
    aliases: ["/administration/onboarding/interviews"],
    supportsDelete: true,
  }),
  page("onboarding", "Onboarding", "onboarding.inductions", "Inductions", "/management/onboarding/inductions", {
    aliases: ["/administration/onboarding/inductions"],
  }),
  page("onboarding", "Onboarding", "onboarding.employers", "Employers & vacancies", "/management/onboarding/employers", {
    aliases: ["/administration/onboarding/employers"],
    supportsDelete: true,
  }),
  page("onboarding", "Onboarding", "onboarding.calendar", "Activity calendar", "/management/onboarding/calendar", {
    aliases: ["/administration/onboarding/calendar"],
  }),
  page("onboarding", "Onboarding", "onboarding.actions", "Actions", "/management/onboarding/actions", {
    aliases: ["/administration/onboarding/actions"],
    supportsDelete: true,
  }),
  page("onboarding", "Onboarding", "onboarding.reports", "Reports", "/management/onboarding/reports", {
    aliases: ["/administration/onboarding/reports"],
    supportsEdit: false,
  }),

  page("reviews", "Reviews", "reviews.plan", "Plan", "/management/reviews/plan", {
    aliases: ["/administration/reviews/plan"],
    supportsDelete: true,
  }),
  page("reviews", "Reviews", "reviews.cycle", "Review cycle", "/management/reviews/cycle", {
    aliases: ["/administration/reviews/cycle"],
  }),
  page("reviews", "Reviews", "reviews.out", "Out", "/management/reviews/out", {
    aliases: ["/administration/reviews/out"],
  }),
  page("reviews", "Reviews", "reviews.archive", "Archive", "/management/reviews/archive", {
    aliases: ["/administration/reviews/archive"],
  }),
  page("reviews", "Reviews", "reviews.analytics", "Analytics", "/management/reviews/analytics", {
    aliases: ["/administration/reviews/analytics"],
    supportsEdit: false,
  }),
  page("reviews", "Reviews", "reviews.log", "Review log", "/management/reviews/log", {
    aliases: ["/administration/reviews/log"],
    supportsEdit: false,
  }),
  page("reviews", "Reviews", "reviews.tutor-reviews", "Tutor reviews", "/management/reviews/tutor-reviews", {
    aliases: ["/administration/reviews/tutor-reviews"],
  }),
  page("reviews", "Reviews", "reviews.settings", "Settings", "/management/reviews/settings", {
    aliases: ["/administration/reviews/settings"],
  }),
  page("reviews", "Reviews", "reviews.queue", "Review queue", "/reviews", {
    supportsDelete: true,
  }),

  page("staff-workspace", "Staff Workspace", "staff-workspace.dashboard", "Dashboard", "/staff/dashboard", {
    aliases: ["/dashboard"],
    supportsEdit: false,
  }),
  page("staff-workspace", "Staff Workspace", "staff-workspace.directory", "Directory", "/staff/search", {
    supportsEdit: false,
  }),
  page("staff-workspace", "Staff Workspace", "staff-workspace.apprentices", "My Apprentices", "/apprentices/lifecycle", {
    aliases: ["/apprentices"],
  }),
  page("staff-workspace", "Staff Workspace", "staff-workspace.schedule", "Teaching Schedule", "/staff/schedule"),
  page("staff-workspace", "Staff Workspace", "staff-workspace.delivery", "Programme delivery", "/staff/programme-delivery"),
  page("staff-workspace", "Staff Workspace", "staff-workspace.otj", "OTJ hours", "/staff/otj-approvals"),
  page("staff-workspace", "Staff Workspace", "staff-workspace.reviews", "Reviews", "/reviews?from=tutor"),

  page("mentor", "Progress Mentor", "mentor.progress", "Progress Monitoring", "/workspaces/progress-mentor/progress-monitoring"),
  page("mentor", "Progress Mentor", "mentor.reviews", "Mentor reviews", "/workspaces/progress-mentor/reviews"),
  page("mentor", "Progress Mentor", "mentor.training-plans", "Training Plans", "/workspaces/progress-mentor/training-plans"),
  page("mentor", "Progress Mentor", "mentor.actions", "Action Centre", "/workspaces/progress-mentor/actions", {
    aliases: ["/actions"],
    supportsDelete: true,
  }),
  page("mentor", "Progress Mentor", "mentor.employers", "Employer Relationships", "/workspaces/progress-mentor/employers", {
    aliases: ["/employers"],
  }),
  page("mentor", "Progress Mentor", "mentor.concerns", "Employer Concerns", "/workspaces/progress-mentor/employer-concerns", {
    aliases: ["/employer-concerns"],
  }),
  page("mentor", "Progress Mentor", "mentor.interventions", "Interventions", "/workspaces/progress-mentor/interventions", {
    aliases: ["/interventions"],
  }),
  page("mentor", "Progress Mentor", "mentor.messages", "Mentor messages", "/workspaces/progress-mentor/messages"),

  page("curriculum", "Curriculum Management", "curriculum.overview", "Curriculum Overview", "/curriculum/overview", {
    supportsEdit: false,
  }),
  page("curriculum", "Curriculum Management", "curriculum.course-builder", "Course Builder", "/curriculum/course-builder"),
  page("curriculum", "Curriculum Management", "curriculum.programme", "Programme Editor", "/curriculum/programme"),
  page("curriculum", "Curriculum Management", "curriculum.modules", "Module Editor", "/curriculum/modules"),
  page("curriculum", "Curriculum Management", "curriculum.resources", "Resource Editor", "/curriculum/resources"),
  page("curriculum", "Curriculum Management", "curriculum.assessments", "Assessment & Answer Editor", "/curriculum/assessments"),
  page("curriculum", "Curriculum Management", "curriculum.ksb", "KSB Mapping", "/curriculum/ksb"),
  page("curriculum", "Curriculum Management", "curriculum.feedback", "Feedback Centre", "/curriculum/feedback"),
  page("curriculum", "Curriculum Management", "curriculum.versions", "Version Management", "/curriculum/versions"),
  page("curriculum", "Curriculum Management", "curriculum.history", "Publishing & Change History", "/curriculum/history", {
    supportsEdit: false,
  }),

  page("quality", "Quality", "quality.dashboard", "Quality Dashboard", "/quality/dashboard", { supportsEdit: false }),
  page("quality", "Quality", "quality.audits", "Curriculum Audits", "/quality/audits"),
  page("quality", "Quality", "quality.observations", "Teaching Observations", "/quality/observations"),
  page("quality", "Quality", "quality.sampling", "Assessment Sampling", "/quality/sampling"),
  page("quality", "Quality", "quality.compliance", "Compliance Checks", "/quality/compliance"),
  page("quality", "Quality", "quality.findings", "Findings", "/quality/findings"),
  page("quality", "Quality", "quality.improvements", "Improvement Actions", "/quality/improvements"),
  page("quality", "Quality", "quality.feedback-trends", "Curriculum Feedback Trends", "/quality/feedback-trends", {
    supportsEdit: false,
  }),
  page("quality", "Quality", "quality.history", "Version & Change History", "/quality/history", { supportsEdit: false }),
];

export const PORTAL_PAGES: PortalPage[] = DRAFTS.map((draft, index) => ({
  ...draft,
  sortOrder: (index + 1) * 10,
}));

export const PORTAL_CATEGORIES: PortalCategory[] = (() => {
  const categories: PortalCategory[] = [];
  for (const item of PORTAL_PAGES) {
    const existing = categories.find((category) => category.key === item.categoryKey);
    if (existing) existing.pages.push(item);
    else categories.push({ key: item.categoryKey, label: item.categoryLabel, pages: [item] });
  }
  return categories;
})();

const PAGE_BY_KEY = new Map(PORTAL_PAGES.map((item) => [item.key, item]));

export function portalPage(key: string): PortalPage | undefined {
  return PAGE_BY_KEY.get(key);
}

export function pagesInCategory(categoryKey: string): PortalPage[] {
  return PORTAL_PAGES.filter((item) => item.categoryKey === categoryKey);
}

function normalisePath(pathname: string): string {
  const path = pathname.split("?")[0]?.replace(/\/+$/, "") || "/";
  return path === "" ? "/" : path;
}

const ROUTE_INDEX: Array<{ prefix: string; key: string }> = PORTAL_PAGES.flatMap((item) =>
  [item.route, ...item.aliases].map((route) => ({ prefix: normalisePath(route), key: item.key })),
).sort((a, b) => b.prefix.length - a.prefix.length);

export function pageKeyForPath(pathname: string): string | null {
  const path = normalisePath(pathname);
  if (pathname.includes("from=tutor") && (path === "/reviews" || path.startsWith("/reviews/"))) {
    return "staff-workspace.reviews";
  }
  if (path === "/reviews" || path.startsWith("/reviews/")) {
    return "reviews.queue";
  }
  for (const entry of ROUTE_INDEX) {
    if (path === entry.prefix || path.startsWith(`${entry.prefix}/`)) return entry.key;
  }
  return null;
}

export function pageKeyForHref(href: string): string | null {
  if (href.startsWith("/reviews?from=tutor")) return "staff-workspace.reviews";
  if (href.startsWith("/reviews")) return "reviews.queue";
  return pageKeyForPath(href);
}

export function catalogRoutes(): string[] {
  return PORTAL_PAGES.flatMap((item) => [item.route, ...item.aliases]);
}
