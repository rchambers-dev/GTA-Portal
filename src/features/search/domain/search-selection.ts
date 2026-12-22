import { canManageApprenticeProgramme } from "@/features/administration/domain/apprentice-programme";
import { isAssignedGtaId } from "@/features/administration/domain/apprentice-record";
import { apprenticeLearnerPath, canAssignApprenticeTutor } from "@/features/administration/domain/apprentice-tutor";
import { canManageEmployers, isAssignedEmployerId } from "@/features/administration/domain/employer-record";
import { emptySearchCriteria, parseSearchCriteria, type SearchCriteria } from "./search-criteria";

export type SearchWorkspace = "staff" | "administration" | "management";

export type SearchSelection =
  | { kind: "employer"; id: string }
  | { kind: "apprentice"; id: string };

export type SearchSelectionParse =
  | { ok: true; selection: SearchSelection | null }
  | { ok: false; selection: null };

type SearchActor = {
  account: { baseRole: string };
  permissions: readonly string[];
} | null;

export type SearchPanelAccess = {
  canEditEmployers: boolean;
  canEditApprentice: boolean;
  canAssignTutor: boolean;
};

/**
 * Administrator and Management edit. Tutors, and anyone else, can open the
 * panel and read it. The same checks as the employer and apprentice pages.
 */
export function searchPanelAccess(session: SearchActor): SearchPanelAccess {
  return {
    canEditEmployers: canManageEmployers(session),
    canEditApprentice: canManageApprenticeProgramme(session),
    canAssignTutor: canAssignApprenticeTutor(session),
  };
}

/** Old search links used `open=apprentice:GTA-000002`. Those open the learner page. */
export function apprenticeSearchRedirect(
  workspace: SearchWorkspace,
  selection: SearchSelection | null,
): string | null {
  if (selection?.kind !== "apprentice") return null;
  return apprenticeLearnerPath(workspace, selection.id);
}

export function selectionOpenValue(selection: SearchSelection): string {
  return `${selection.kind}:${selection.id}`;
}

/** `open=employer:GTA-EMP-000001` or `open=apprentice:GTA-000002`. Empty clears it. */
export function parseSearchSelection(value: string | undefined): SearchSelectionParse {
  const raw = value?.trim() ?? "";
  if (!raw) return { ok: true, selection: null };
  const splitAt = raw.indexOf(":");
  if (splitAt <= 0) return { ok: false, selection: null };
  const kind = raw.slice(0, splitAt);
  let id = raw.slice(splitAt + 1).trim();
  try {
    id = decodeURIComponent(id).trim().toUpperCase();
  } catch {
    id = id.toUpperCase();
  }
  if (kind === "employer" && isAssignedEmployerId(id)) {
    return { ok: true, selection: { kind: "employer", id } };
  }
  if (kind === "apprentice" && isAssignedGtaId(id)) {
    return { ok: true, selection: { kind: "apprentice", id } };
  }
  return { ok: false, selection: null };
}

export function searchHref(input: {
  workspace: SearchWorkspace;
  query?: string;
  criteria?: SearchCriteria;
  selection?: SearchSelection | null;
}): string {
  const params = new URLSearchParams();
  const query = input.query?.trim() ?? "";
  if (query) params.set("q", query);
  const criteria = input.criteria ?? emptySearchCriteria();
  if (criteria.recordType !== "all") params.set("type", criteria.recordType);
  if (criteria.status) params.set("status", criteria.status);
  if (criteria.programmeId) params.set("programme", criteria.programmeId);
  if (criteria.tutorId) params.set("tutor", criteria.tutorId);
  if (criteria.reviewDue) params.set("review", "1");
  if (criteria.concern) params.set("concern", "1");
  if (input.selection) params.set("open", selectionOpenValue(input.selection));
  const queryString = params.toString();
  return `/${input.workspace}/search${queryString ? `?${queryString}` : ""}`;
}

export type SearchLocation = {
  query: string;
  criteria: SearchCriteria;
  selection: SearchSelectionParse;
};

/** Reads q, filters, and open from a location search string, including a leading `?`. */
export function parseSearchLocation(search: string): SearchLocation {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return {
    query: params.get("q")?.trim() ?? "",
    criteria: parseSearchCriteria({
      filter: params.get("filter") ?? undefined,
      type: params.get("type") ?? undefined,
      status: params.get("status") ?? undefined,
      programme: params.get("programme") ?? undefined,
      tutor: params.get("tutor") ?? undefined,
      review: params.get("review") ?? undefined,
      concern: params.get("concern") ?? undefined,
    }),
    selection: parseSearchSelection(params.get("open") ?? undefined),
  };
}

export function writeSearchUrl(href: string, mode: "replace" | "push" = "replace"): void {
  if (typeof window === "undefined") return;
  const current = window.history.state;
  const state = current && typeof current === "object" ? current : { __NA: true };
  if (mode === "push") History.prototype.pushState.call(window.history, state, "", href);
  else History.prototype.replaceState.call(window.history, state, "", href);
}
