import type { EffectiveSession } from "@/lib/portal/types";
import { hasPermission } from "@/lib/permissions/effective-permissions";
import { PERMISSIONS } from "@/lib/permissions/capabilities";
import { PORTAL_PAGES, pageKeyForHref } from "./catalog";
import type { EffectivePageAccess, PageAccessMap } from "./types";
import { PERMISSIONS_PAGE_KEY, STAFF_ROLES_PAGE_KEY } from "./types";

function isManagementOnlyPage(pageKey: string): boolean {
  return pageKey === PERMISSIONS_PAGE_KEY || pageKey === STAFF_ROLES_PAGE_KEY;
}

function fallbackAccess(session: EffectiveSession, pageKey: string): EffectivePageAccess {
  const page = PORTAL_PAGES.find((item) => item.key === pageKey);
  const role = session.account.baseRole;
  let view = false;

  if (isManagementOnlyPage(pageKey)) {
    view = role === "Management";
  } else if (page) {
    const hrefs = [page.route, ...page.aliases];
    view = hrefs.some((href) => fallbackHrefAllowed(session, href, pageKey));
  }

  return {
    pageKey,
    view,
    edit: view && Boolean(page?.supportsEdit) && role !== "Tutor",
    delete: view && Boolean(page?.supportsDelete) && (role === "Management" || role === "Administrator"),
    scope: role === "Tutor" ? "assigned" : "all",
    deletionPolicy: "soft_delete",
  };
}

function fallbackHrefAllowed(session: EffectiveSession, href: string, pageKey: string): boolean {
  if (isManagementOnlyPage(pageKey)) return session.account.baseRole === "Management";
  if (href.startsWith("/management") || href.startsWith("/reports")) {
    if (!hasPermission(session, PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW) && session.account.workspace !== "management") {
      if (session.account.workspace !== "administration") return false;
    }
  }
  if (pageKey.startsWith("staff.") && pageKey !== "staff.closed-days") {
    return hasPermission(session, PERMISSIONS.ADMIN_USERS_MANAGE) || session.account.baseRole === "Management";
  }
  if (pageKey === "staff.closed-days") {
    return session.account.workspace === "management" && hasPermission(session, PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW);
  }
  if (pageKey.startsWith("staff-workspace.")) {
    return (
      hasPermission(session, PERMISSIONS.STAFF_WORKSPACE_VIEW) ||
      session.account.workspace === "staff" ||
      session.account.baseRole === "Tutor"
    );
  }
  if (pageKey.startsWith("curriculum.")) {
    return hasPermission(session, PERMISSIONS.CURRICULUM_MANAGEMENT_VIEW);
  }
  if (pageKey.startsWith("quality.")) {
    return hasPermission(session, PERMISSIONS.QUALITY_WORKSPACE_VIEW);
  }
  if (pageKey.startsWith("mentor.")) {
    return hasPermission(session, PERMISSIONS.APPRENTICE_CASELOAD_VIEW);
  }
  if (
    pageKey.startsWith("onboarding.") ||
    pageKey.startsWith("marketing.") ||
    pageKey.startsWith("reviews.") ||
    pageKey.startsWith("apprenticeship.")
  ) {
    return (
      hasPermission(session, PERMISSIONS.ADMIN_RECORDS_MANAGE) ||
      hasPermission(session, PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW) ||
      hasPermission(session, PERMISSIONS.ADMIN_WORKSPACE_VIEW)
    );
  }
  if (pageKey === "apprentice.brag") {
    return hasPermission(session, PERMISSIONS.MANAGEMENT_PROGRAMME_SETUP);
  }
  if (pageKey.startsWith("general.")) {
    return (
      hasPermission(session, PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW) ||
      hasPermission(session, PERMISSIONS.ADMIN_WORKSPACE_VIEW) ||
      hasPermission(session, PERMISSIONS.STAFF_WORKSPACE_VIEW)
    );
  }
  return Boolean(pageKeyForHref(href));
}

export function fallbackPageAccess(session: EffectiveSession): PageAccessMap {
  const map: PageAccessMap = {};
  for (const page of PORTAL_PAGES) {
    map[page.key] = fallbackAccess(session, page.key);
  }
  return map;
}

export function sessionPageAccess(session: EffectiveSession): PageAccessMap {
  return session.pageAccess ?? fallbackPageAccess(session);
}

export function sessionCanViewPage(session: EffectiveSession, pageKey: string): boolean {
  if (isManagementOnlyPage(pageKey) && session.account.baseRole !== "Management") return false;
  if (session.pageAccess) {
    const access = session.pageAccess[pageKey];
    if (access) return Boolean(access.view);
    // New catalog pages can ship before portal_pages is migrated.
    if (pageKey === STAFF_ROLES_PAGE_KEY) return fallbackAccess(session, pageKey).view;
    return false;
  }
  return fallbackAccess(session, pageKey).view;
}
