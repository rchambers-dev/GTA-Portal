import {
  APPRENTICE_STATUS_LABELS,
  APPRENTICE_STATUSES,
  isApprenticeStatus,
  type ApprenticeStatus,
} from "@/features/administration/domain/apprentice-record";

export type SearchRecordType = "all" | "apprentices" | "employers" | "applicants";

export type SearchCriteria = {
  recordType: SearchRecordType;
  status: ApprenticeStatus | null;
  programmeId: string | null;
  tutorId: string | null;
  reviewDue: boolean;
  concern: boolean;
};

export type SearchOption = { id: string; name: string };

export type SummaryChunk = { text: string; emphasis: boolean };

export type SearchFilterChipKey = "type" | "status" | "programme" | "tutor" | "review" | "concern";

export type SearchFilterChip = { key: SearchFilterChipKey; label: string };

const RECORD_TYPES = new Set<SearchRecordType>(["apprentices", "employers", "applicants"]);

const RECORD_LABEL: Record<Exclude<SearchRecordType, "all">, string> = {
  apprentices: "Apprentices",
  employers: "Employers",
  applicants: "Applicants",
};

export function emptySearchCriteria(): SearchCriteria {
  return {
    recordType: "all",
    status: null,
    programmeId: null,
    tutorId: null,
    reviewDue: false,
    concern: false,
  };
}

export function hasActiveSearchFilters(criteria: SearchCriteria): boolean {
  return (
    criteria.recordType !== "all" ||
    criteria.status !== null ||
    criteria.programmeId !== null ||
    criteria.tutorId !== null ||
    criteria.reviewDue ||
    criteria.concern
  );
}

/** A search term or any filter is enough to list matches. A blank landing page is not. */
export function shouldBrowseSearch(query: string, criteria: SearchCriteria): boolean {
  return query.trim().length > 0 || hasActiveSearchFilters(criteria);
}

/**
 * Employers have none of the apprentice or applicant filters.
 * Applicants use programme and review due. Status, tutor, and concern stay on apprentices.
 */
export function effectiveSearchCriteria(criteria: SearchCriteria): SearchCriteria {
  if (criteria.recordType === "employers") {
    return { ...emptySearchCriteria(), recordType: "employers" };
  }
  if (criteria.recordType === "applicants") {
    return { ...criteria, status: null, tutorId: null, concern: false };
  }
  return criteria;
}

export function searchFilterApplicability(recordType: SearchRecordType): {
  status: boolean;
  programme: boolean;
  tutor: boolean;
  reviewDue: boolean;
  concern: boolean;
} {
  if (recordType === "employers") {
    return { status: false, programme: false, tutor: false, reviewDue: false, concern: false };
  }
  if (recordType === "applicants") {
    return { status: false, programme: true, tutor: false, reviewDue: true, concern: false };
  }
  return { status: true, programme: true, tutor: true, reviewDue: true, concern: true };
}

/** Choosing Employers or Applicants drops filters that cannot apply, so the URL stays honest. */
export function criteriaForRecordType(criteria: SearchCriteria, recordType: SearchRecordType): SearchCriteria {
  if (recordType === "employers") return { ...emptySearchCriteria(), recordType };
  if (recordType === "applicants") {
    return { ...criteria, recordType, status: null, tutorId: null, concern: false };
  }
  return { ...criteria, recordType };
}

export function criteriaWithoutChip(criteria: SearchCriteria, key: SearchFilterChipKey): SearchCriteria {
  switch (key) {
    case "type":
      return { ...criteria, recordType: "all" };
    case "status":
      return { ...criteria, status: null };
    case "programme":
      return { ...criteria, programmeId: null };
    case "tutor":
      return { ...criteria, tutorId: null };
    case "review":
      return { ...criteria, reviewDue: false };
    case "concern":
      return { ...criteria, concern: false };
  }
}

function flagOn(value: string | undefined): boolean {
  if (!value) return false;
  const normalised = value.trim().toLowerCase();
  return normalised === "1" || normalised === "true" || normalised === "yes" || normalised === "on" || normalised === "due";
}

/**
 * New links use type, status, programme, tutor, review, and concern.
 * Old links used a single `filter=in_learning|review_due|concern` and still apply.
 * An explicit new parameter wins over the legacy filter.
 */
export function parseSearchCriteria(input: {
  filter?: string;
  type?: string;
  status?: string;
  programme?: string;
  tutor?: string;
  review?: string;
  concern?: string;
}): SearchCriteria {
  const criteria = emptySearchCriteria();
  const type = input.type?.trim().toLowerCase();
  if (type && RECORD_TYPES.has(type as SearchRecordType)) criteria.recordType = type as SearchRecordType;

  const status = input.status?.trim().toLowerCase();
  if (status && isApprenticeStatus(status)) criteria.status = status;

  const programme = input.programme?.trim();
  if (programme) criteria.programmeId = programme;

  const tutor = input.tutor?.trim();
  if (tutor) criteria.tutorId = tutor;

  if (flagOn(input.review)) criteria.reviewDue = true;
  if (flagOn(input.concern)) criteria.concern = true;

  const legacy = input.filter?.trim().toLowerCase();
  if (legacy === "in_learning" && input.status === undefined) criteria.status = "in_learning";
  if (legacy === "review_due" && input.review === undefined) criteria.reviewDue = true;
  if (legacy === "concern" && input.concern === undefined) criteria.concern = true;
  return criteria;
}

export function activeSearchChips(
  criteria: SearchCriteria,
  programmes: readonly SearchOption[],
  tutors: readonly SearchOption[],
): SearchFilterChip[] {
  const effective = effectiveSearchCriteria(criteria);
  const chips: SearchFilterChip[] = [];
  if (effective.recordType !== "all") {
    chips.push({ key: "type", label: RECORD_LABEL[effective.recordType] });
  }
  if (effective.status) chips.push({ key: "status", label: APPRENTICE_STATUS_LABELS[effective.status] });
  if (effective.programmeId) {
    chips.push({
      key: "programme",
      label: optionName(programmes, effective.programmeId, "Selected programme"),
    });
  }
  if (effective.tutorId) {
    chips.push({ key: "tutor", label: optionName(tutors, effective.tutorId, "Selected tutor") });
  }
  if (effective.reviewDue) chips.push({ key: "review", label: "Review due" });
  if (effective.concern) chips.push({ key: "concern", label: "Concern" });
  return chips;
}

export function optionName(options: readonly SearchOption[], id: string, fallback: string): string {
  return options.find((option) => option.id === id)?.name || fallback;
}

function statusChunks(status: ApprenticeStatus): SummaryChunk[] {
  switch (status) {
    case "in_learning":
      return [
        { text: "who are ", emphasis: false },
        { text: "In learning", emphasis: true },
      ];
    case "break_in_learning":
      return [
        { text: "who are on a ", emphasis: false },
        { text: "break in learning", emphasis: true },
      ];
    case "withdrawn":
      return [
        { text: "who are ", emphasis: false },
        { text: "withdrawn", emphasis: true },
      ];
    case "completed":
      return [
        { text: "who have ", emphasis: false },
        { text: "completed", emphasis: true },
      ];
    case "overdue":
      return [
        { text: "who are ", emphasis: false },
        { text: "overdue", emphasis: true },
      ];
  }
}

function reviewConcernChunks(criteria: SearchCriteria): SummaryChunk[] {
  const review: SummaryChunk[] = criteria.reviewDue
    ? [
        { text: "a ", emphasis: false },
        { text: "review due", emphasis: true },
      ]
    : [];
  const concern: SummaryChunk[] = criteria.concern
    ? [
        { text: "an open ", emphasis: false },
        { text: "concern", emphasis: true },
      ]
    : [];
  if (review.length && concern.length) return [...review, { text: " and ", emphasis: false }, ...concern];
  return review.length ? review : concern;
}

type Audience = "apprentices" | "employers" | "applicants" | "people" | "all";

function audienceKind(criteria: SearchCriteria): Audience {
  if (criteria.recordType === "employers") return "employers";
  if (criteria.recordType === "applicants") return "applicants";
  if (criteria.recordType === "apprentices") return "apprentices";
  if (criteria.status || criteria.tutorId || criteria.concern) return "apprentices";
  if (criteria.programmeId || criteria.reviewDue) return "people";
  return "all";
}

function audienceChunks(kind: Audience, emphasise: boolean): SummaryChunk[] {
  const word = (text: string): SummaryChunk => ({ text, emphasis: emphasise });
  switch (kind) {
    case "apprentices":
      return [word("apprentices")];
    case "employers":
      return [word("employers")];
    case "applicants":
      return [word("applicants")];
    case "people":
      return [word("apprentices"), { text: " and ", emphasis: false }, word("applicants")];
    case "all":
      return [
        word("apprentices"),
        { text: ", ", emphasis: false },
        word("employers"),
        { text: ", and ", emphasis: false },
        word("applicants"),
      ];
  }
}

function qualifierChunks(
  criteria: SearchCriteria,
  programmes: readonly SearchOption[],
  tutors: readonly SearchOption[],
): SummaryChunk[] {
  const chunks: SummaryChunk[] = [];
  const programme = criteria.programmeId ? optionName(programmes, criteria.programmeId, "the selected programme") : null;
  const tutor = criteria.tutorId ? optionName(tutors, criteria.tutorId, "the selected tutor") : null;

  if (criteria.status) {
    chunks.push(...statusChunks(criteria.status));
    if (programme) chunks.push({ text: " on ", emphasis: false }, { text: programme, emphasis: true });
  } else if (programme) {
    chunks.push({ text: "on ", emphasis: false }, { text: programme, emphasis: true });
  }

  const tails = reviewConcernChunks(criteria);
  const started = chunks.length > 0;
  if (tutor && tails.length) {
    if (started) chunks.push({ text: " ", emphasis: false });
    chunks.push({ text: "tutored by ", emphasis: false }, { text: tutor, emphasis: true }, { text: " with ", emphasis: false }, ...tails);
  } else if (tutor) {
    if (started) chunks.push({ text: " ", emphasis: false });
    chunks.push({ text: "tutored by ", emphasis: false }, { text: tutor, emphasis: true });
  } else if (tails.length) {
    chunks.push({ text: started ? " with " : "with ", emphasis: false }, ...tails);
  }
  return chunks;
}

export function searchResultSummary(input: {
  query: string;
  criteria: SearchCriteria;
  programmes: readonly SearchOption[];
  tutors: readonly SearchOption[];
}): { browsing: boolean; chunks: SummaryChunk[] } | null {
  const criteria = effectiveSearchCriteria(input.criteria);
  const query = input.query.trim();
  const active = hasActiveSearchFilters(criteria);
  if (!query && !active) return null;

  const kind = audienceKind(criteria);
  const qualifiers = kind === "employers" ? [] : qualifierChunks(criteria, input.programmes, input.tutors);
  const chunks: SummaryChunk[] = [];
  if (!query && active) {
    chunks.push({ text: "Browsing by filter, no search term needed. ", emphasis: false });
  }
  chunks.push({ text: "Showing ", emphasis: false }, ...audienceChunks(kind, active));
  if (qualifiers.length) {
    chunks.push({ text: " ", emphasis: false }, ...qualifiers);
  } else if (query || kind === "all") {
    chunks.push({ text: " that match", emphasis: false });
  }
  chunks.push({ text: ".", emphasis: false });
  return { browsing: !query && active, chunks };
}

export function apprenticeStatusChoices(): { value: ApprenticeStatus; label: string }[] {
  return APPRENTICE_STATUSES.map((status) => ({ value: status, label: APPRENTICE_STATUS_LABELS[status] }));
}
