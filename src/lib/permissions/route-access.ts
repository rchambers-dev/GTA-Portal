import type { EffectiveSession } from "@/lib/portal/types";
import { hasPermission } from "./effective-permissions";
import { PERMISSIONS } from "./capabilities";
import { getDefaultWorkspaceRoute } from "./workspace";
import { pageKeyForPath } from "@/features/permissions/domain/catalog";
import { sessionCanViewPage } from "@/features/permissions/domain/fallback";
import { PERMISSIONS_PAGE_KEY, STAFF_ROLES_PAGE_KEY } from "@/features/permissions/domain/types";

export type RouteRule = {
  pattern: RegExp;
  permission: string;
};

/** Longest-prefix wins via ordered list (more specific first). */
export const ROUTE_RULES: RouteRule[] = [
  { pattern: /^\/safeguarding/, permission: PERMISSIONS.SAFEGUARDING_WORKSPACE_VIEW },
  { pattern: /^\/administration/, permission: PERMISSIONS.ADMIN_WORKSPACE_VIEW },
  { pattern: /^\/management\/permissions(?:\/|$)/, permission: PERMISSIONS.MANAGEMENT_ROLES_ASSIGN },
  { pattern: /^\/management\/roles(?:\/|$)/, permission: PERMISSIONS.MANAGEMENT_ROLES_ASSIGN },
  { pattern: /^\/management\/staff-roles(?:\/|$)/, permission: PERMISSIONS.MANAGEMENT_ROLES_ASSIGN },
  { pattern: /^\/management/, permission: PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW },
  { pattern: /^\/quality/, permission: PERMISSIONS.QUALITY_WORKSPACE_VIEW },
  // Must not match `/apprentices…` — staff pack search
  { pattern: /^\/apprentice(\/|$)/, permission: PERMISSIONS.APPRENTICE_WORKSPACE_OWN },
  // Must not match `/employer-concerns…`
  { pattern: /^\/employer(\/|$)/, permission: PERMISSIONS.EMPLOYER_WORKSPACE_VIEW },
  { pattern: /^\/employer-concerns/, permission: PERMISSIONS.EMPLOYER_CONCERNS_MANAGE },
  { pattern: /^\/curriculum/, permission: PERMISSIONS.CURRICULUM_MANAGEMENT_VIEW },
  // Must sit above `/staff` — employment files are management/admin, not tutor workspace
  { pattern: /^\/staff-records/, permission: PERMISSIONS.ADMIN_USERS_MANAGE },
  { pattern: /^\/staff/, permission: PERMISSIONS.STAFF_WORKSPACE_VIEW },
  { pattern: /^\/workspaces\/progress-mentor/, permission: PERMISSIONS.APPRENTICE_CASELOAD_VIEW },
  { pattern: /^\/apprentices\/lifecycle/, permission: PERMISSIONS.LIFECYCLE_KANBAN_VIEW },
  { pattern: /^\/apprentices\//, permission: PERMISSIONS.APPRENTICE_WORKSPACE_VIEW },
  { pattern: /^\/apprentices$/, permission: PERMISSIONS.APPRENTICE_WORKSPACE_VIEW },
  { pattern: /^\/dashboard$/, permission: PERMISSIONS.STAFF_WORKSPACE_VIEW },
  { pattern: /^\/reviews/, permission: PERMISSIONS.REVIEWS_MANAGE },
  { pattern: /^\/employers/, permission: PERMISSIONS.EMPLOYER_CONTACTS_VIEW },
  { pattern: /^\/interventions/, permission: PERMISSIONS.INTERVENTIONS_MANAGE },
  { pattern: /^\/actions/, permission: PERMISSIONS.ACTIONS_MANAGE },
  { pattern: /^\/modules/, permission: PERMISSIONS.MODULES_DELIVER },
  { pattern: /^\/reports/, permission: PERMISSIONS.MANAGEMENT_WORKSPACE_VIEW },
  { pattern: /^\/admin/, permission: PERMISSIONS.ADMIN_WORKSPACE_VIEW },
];

const PUBLIC_PATH = /^\/(?:login|tutor-review)(?:\/|$)|^\/images\/|^\/favicon\.ico$|^\/_next\//;

/** Login, the public tutor-review form, and static assets. Everything else needs a rule. */
export function isPublicPath(pathname: string): boolean {
  return pathname === "/" || PUBLIC_PATH.test(pathname);
}

export function getRequiredPermission(pathname: string): string | null {
  for (const rule of ROUTE_RULES) {
    if (rule.pattern.test(pathname)) return rule.permission;
  }
  return null;
}

export function canAccessRoute(
  session: EffectiveSession,
  pathname: string,
): boolean {
  if (isPublicPath(pathname)) return true;
  if (pathname === "/reviews") {
    const allowed =
      hasPermission(session, PERMISSIONS.REVIEWS_MANAGE) || hasPermission(session, PERMISSIONS.REVIEWS_TUTOR);
    if (!allowed) return false;
    if (!session.pageAccess) return true;
    const pageKey =
      session.account.workspace === "staff" ? "staff-workspace.reviews" : "reviews.queue";
    return sessionCanViewPage(session, pageKey);
  }
  if (pathname === "/management/permissions" || pathname === "/management/roles") {
    return session.account.baseRole === "Management" && sessionCanViewPage(session, PERMISSIONS_PAGE_KEY);
  }
  if (pathname === "/management/staff-roles") {
    return session.account.baseRole === "Management" && sessionCanViewPage(session, STAFF_ROLES_PAGE_KEY);
  }
  const required = getRequiredPermission(pathname);
  if (!required) return false;
  if (!hasPermission(session, required)) return false;
  if (session.pageAccess) {
    const pageKey = pageKeyForPath(pathname);
    if (pageKey) return sessionCanViewPage(session, pageKey);
  }
  return true;
}

const WORKSPACE_PREFIX = /^\/(administration|management|quality|staff|safeguarding)(\/.*)?$/;

/** Same page in the signed-in workspace, when the other workspace prefix is denied. */
export function workspaceRouteForSession(
  session: EffectiveSession,
  pathname: string,
): string | null {
  const match = WORKSPACE_PREFIX.exec(pathname);
  if (!match || match[1] === session.account.workspace) return null;
  const swapped = `/${session.account.workspace}${match[2] ?? ""}`;
  return canAccessRoute(session, swapped) ? swapped : null;
}

export function getRedirectForDeniedRoute(
  session: EffectiveSession,
  deniedPathname?: string,
): string {
  if (deniedPathname) {
    const swapped = workspaceRouteForSession(session, deniedPathname);
    if (swapped) return swapped;
  }
  const destination = getDefaultWorkspaceRoute(
    session.account.workspace,
    session,
  );
  // Never bounce to the same denied URL (infinite redirect)
  if (deniedPathname && destination === deniedPathname) {
    return "/staff/dashboard";
  }
  return destination;
}
