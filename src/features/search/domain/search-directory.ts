import {
  effectiveSearchCriteria,
  emptySearchCriteria,
  hasActiveSearchFilters,
  type SearchCriteria,
  type SearchOption,
} from "./search-criteria";

export type { SearchCriteria, SearchOption } from "./search-criteria";

export type SearchLearner = {
  gtaId: string;
  name: string;
  detail: string;
  searchText: string;
  status: string;
  programmeId: string | null;
  tutorId: string | null;
  inLearning: boolean;
  reviewDue: boolean;
  concern: boolean;
  statusLabel: string;
};

export type SearchEmployer = {
  id: string;
  name: string;
  detail: string;
  searchText: string;
};

export type SearchCandidate = {
  id: string;
  name: string;
  detail: string;
  searchText: string;
  programmeId: string | null;
  statusLabel: string;
  active: boolean;
  reviewDue: boolean;
};

export type SearchDirectory = {
  query: string;
  criteria: SearchCriteria;
  programmes: SearchOption[];
  tutors: SearchOption[];
  learners: SearchLearner[];
  employers: SearchEmployer[];
  candidates: SearchCandidate[];
  totals: { learners: number; employers: number; applicants: number };
  loadError: string | null;
};

/** Unfiltered directory rows. The Search page loads this once and filters in the browser. */
export type SearchDirectoryCorpus = {
  programmes: SearchOption[];
  tutors: SearchOption[];
  learners: SearchLearner[];
  employers: SearchEmployer[];
  candidates: SearchCandidate[];
  loadError: string | null;
};

export function joinedSearchDetail(parts: Array<string | null | undefined>): string {
  return parts.map((part) => part?.trim() || "").filter(Boolean).join(" · ");
}

function countPhrase(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** employer · site · postcode · manager · programme · tutor */
export function formatApprenticeSearchDetail(parts: {
  employer?: string | null;
  site?: string | null;
  postcode?: string | null;
  manager?: string | null;
  programme?: string | null;
  tutor?: string | null;
}): string {
  return joinedSearchDetail([parts.employer, parts.site, parts.postcode, parts.manager, parts.programme, parts.tutor]);
}

/** Sites and postcodes, then site, manager, and apprentice counts. */
export function formatEmployerSearchDetail(input: {
  places: readonly string[];
  siteCount: number;
  managerCount: number;
  apprenticeCount: number;
}): string {
  const labels = input.places.map((place) => place.trim()).filter(Boolean);
  const shown = labels.slice(0, 3);
  const extra = labels.length - shown.length;
  const placeLabel = extra > 0 ? `${shown.join(", ")} and ${extra} more` : shown.join(", ");
  const counts = [
    countPhrase(input.siteCount, "site", "sites"),
    countPhrase(input.managerCount, "manager", "managers"),
    countPhrase(input.apprenticeCount, "apprentice", "apprentices"),
  ].join(" · ");
  return placeLabel ? `${placeLabel} · ${counts}` : counts;
}

export function emptySearchDirectory(
  query: string,
  criteria: SearchCriteria = emptySearchCriteria(),
  options?: { programmes?: SearchOption[]; tutors?: SearchOption[]; loadError?: string | null },
): SearchDirectory {
  return {
    query,
    criteria,
    programmes: options?.programmes ?? [],
    tutors: options?.tutors ?? [],
    learners: [],
    employers: [],
    candidates: [],
    totals: { learners: 0, employers: 0, applicants: 0 },
    loadError: options?.loadError ?? null,
  };
}

export function filterSearchDirectory(
  corpus: SearchDirectoryCorpus,
  query: string,
  criteria: SearchCriteria,
): SearchDirectory {
  const needle = query.trim();
  const matched = searchDirectoryRows({
    needle,
    criteria,
    learners: corpus.learners,
    employers: corpus.employers,
    candidates: corpus.candidates,
  });
  return {
    query: needle,
    criteria,
    programmes: corpus.programmes,
    tutors: corpus.tutors,
    ...matched,
    loadError: corpus.loadError,
  };
}

export function sortedSearchOptions(options: readonly SearchOption[]): SearchOption[] {
  return options
    .filter((option) => option.id && option.name.trim())
    .map((option) => ({ id: option.id, name: option.name.trim() }))
    .sort((left, right) => left.name.localeCompare(right.name, "en", { sensitivity: "base" }));
}

export function buildProgrammeOptions(rows: readonly { id: string; name: string | null }[]): SearchOption[] {
  return sortedSearchOptions(rows.map((row) => ({ id: row.id, name: row.name || "" })));
}

/** Tutors who currently have an apprentice. Names come from their profile. */
export function buildTutorOptions(
  links: readonly { tutor_id: string }[],
  profiles: readonly { id: string; display_name: string | null; email: string | null }[],
): SearchOption[] {
  const names = new Map(
    profiles.map((profile) => [profile.id, profile.display_name?.trim() || profile.email?.trim() || ""]),
  );
  const ids = [...new Set(links.map((link) => link.tutor_id))];
  return sortedSearchOptions(ids.map((id) => ({ id, name: names.get(id) || "" })));
}

function hit(text: string, needle: string): boolean {
  return text.toLowerCase().includes(needle);
}

function noRows(): Pick<SearchDirectory, "learners" | "employers" | "candidates" | "totals"> {
  return {
    learners: [],
    employers: [],
    candidates: [],
    totals: { learners: 0, employers: 0, applicants: 0 },
  };
}

export function searchDirectoryRows(input: {
  needle: string;
  criteria: SearchCriteria;
  learners: SearchLearner[];
  employers: SearchEmployer[];
  candidates: SearchCandidate[];
  limits?: { learners?: number; employers?: number; applicants?: number };
}): Pick<SearchDirectory, "learners" | "employers" | "candidates" | "totals"> {
  const needle = input.needle.trim().toLowerCase();
  if (!needle && !hasActiveSearchFilters(input.criteria)) return noRows();

  const criteria = effectiveSearchCriteria(input.criteria);
  let learners = needle ? input.learners.filter((row) => hit(row.searchText, needle)) : input.learners.slice();
  let employers = needle ? input.employers.filter((row) => hit(row.searchText, needle)) : input.employers.slice();
  let candidates = needle ? input.candidates.filter((row) => hit(row.searchText, needle)) : input.candidates.slice();

  if (criteria.recordType === "apprentices") {
    employers = [];
    candidates = [];
  } else if (criteria.recordType === "employers") {
    learners = [];
    candidates = [];
  } else if (criteria.recordType === "applicants") {
    learners = [];
    employers = [];
  }

  if (criteria.recordType !== "employers") {
    if (criteria.recordType !== "applicants") {
      if (criteria.status) learners = learners.filter((row) => row.status === criteria.status);
      if (criteria.tutorId) learners = learners.filter((row) => row.tutorId === criteria.tutorId);
      if (criteria.concern) learners = learners.filter((row) => row.concern);
      if (criteria.programmeId) learners = learners.filter((row) => row.programmeId === criteria.programmeId);
      if (criteria.reviewDue) learners = learners.filter((row) => row.reviewDue);
    }
    if (criteria.recordType !== "apprentices") {
      if (criteria.programmeId) candidates = candidates.filter((row) => row.programmeId === criteria.programmeId);
      if (criteria.reviewDue) candidates = candidates.filter((row) => row.reviewDue);
    }
    if (criteria.recordType === "all") {
      const apprenticeOnly = Boolean(criteria.status || criteria.tutorId || criteria.concern);
      if (apprenticeOnly) {
        employers = [];
        candidates = [];
      } else if (criteria.programmeId || criteria.reviewDue) {
        employers = [];
      }
    }
  }

  const byName = (left: { name: string }, right: { name: string }) => left.name.localeCompare(right.name);
  learners.sort(byName);
  employers.sort(byName);
  candidates.sort(byName);
  const limits = input.limits;
  return {
    learners: limits?.learners != null ? learners.slice(0, limits.learners) : learners,
    employers: limits?.employers != null ? employers.slice(0, limits.employers) : employers,
    candidates: limits?.applicants != null ? candidates.slice(0, limits.applicants) : candidates,
    totals: { learners: learners.length, employers: employers.length, applicants: candidates.length },
  };
}
