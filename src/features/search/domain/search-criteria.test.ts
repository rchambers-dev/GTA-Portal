import { describe, expect, it } from "vitest";
import {
  activeSearchChips,
  criteriaForRecordType,
  criteriaWithoutChip,
  effectiveSearchCriteria,
  emptySearchCriteria,
  hasActiveSearchFilters,
  parseSearchCriteria,
  searchFilterApplicability,
  searchResultSummary,
  shouldBrowseSearch,
  type SearchCriteria,
  type SummaryChunk,
} from "./search-criteria";

const programmes = [
  { id: "prog-1", name: "Level 3 Engineering Technician" },
  { id: "prog-2", name: "Level 2 Autocare" },
];
const tutors = [
  { id: "tutor-1", name: "Priya Shah" },
  { id: "tutor-2", name: "Mark Reid" },
];

function criteria(patch: Partial<SearchCriteria> = {}): SearchCriteria {
  return { ...emptySearchCriteria(), ...patch };
}

function sentence(chunks: SummaryChunk[] | undefined): string {
  return chunks?.map((chunk) => chunk.text).join("") ?? "";
}

function emphasis(chunks: SummaryChunk[] | undefined): string[] {
  return chunks?.filter((chunk) => chunk.emphasis).map((chunk) => chunk.text) ?? [];
}

describe("search criteria", () => {
  it("keeps a blank search closed until a filter is chosen", () => {
    expect(shouldBrowseSearch("  ", emptySearchCriteria())).toBe(false);
    expect(hasActiveSearchFilters(emptySearchCriteria())).toBe(false);
    expect(shouldBrowseSearch("", criteria({ status: "in_learning" }))).toBe(true);
    expect(shouldBrowseSearch("bca", emptySearchCriteria())).toBe(true);
    expect(searchResultSummary({ query: " ", criteria: emptySearchCriteria(), programmes, tutors })).toBeNull();
  });

  it("reads the old filter query when the new parameters are absent", () => {
    expect(parseSearchCriteria({ filter: "in_learning" })).toEqual(criteria({ status: "in_learning" }));
    expect(parseSearchCriteria({ filter: "review_due" })).toEqual(criteria({ reviewDue: true }));
    expect(parseSearchCriteria({ filter: "concern" })).toEqual(criteria({ concern: true }));
    expect(parseSearchCriteria({ filter: "all" })).toEqual(emptySearchCriteria());
    expect(parseSearchCriteria({ filter: "in_learning", status: "completed" }).status).toBe("completed");
    expect(parseSearchCriteria({ filter: "review_due", review: "0" }).reviewDue).toBe(false);
    expect(parseSearchCriteria({ filter: "concern", concern: "0" }).concern).toBe(false);
    expect(parseSearchCriteria({ type: "Apprentices", status: "OVERDUE", review: "yes", concern: "true" })).toEqual(
      criteria({ recordType: "apprentices", status: "overdue", reviewDue: true, concern: true }),
    );
  });

  it("drops filters that cannot apply to employers or applicants", () => {
    const full = criteria({
      recordType: "all",
      status: "in_learning",
      programmeId: "prog-1",
      tutorId: "tutor-1",
      reviewDue: true,
      concern: true,
    });
    expect(criteriaForRecordType(full, "employers")).toEqual(criteria({ recordType: "employers" }));
    expect(criteriaForRecordType(full, "applicants")).toEqual(
      criteria({ recordType: "applicants", programmeId: "prog-1", reviewDue: true }),
    );
    expect(criteriaForRecordType(full, "apprentices").status).toBe("in_learning");
    expect(effectiveSearchCriteria(criteria({ recordType: "employers", status: "completed", reviewDue: true }))).toEqual(
      criteria({ recordType: "employers" }),
    );
    expect(searchFilterApplicability("employers")).toEqual({
      status: false,
      programme: false,
      tutor: false,
      reviewDue: false,
      concern: false,
    });
    expect(searchFilterApplicability("applicants")).toEqual({
      status: false,
      programme: true,
      tutor: false,
      reviewDue: true,
      concern: false,
    });
    expect(criteriaWithoutChip(full, "programme").programmeId).toBeNull();
    expect(criteriaWithoutChip(criteria({ recordType: "apprentices" }), "type").recordType).toBe("all");
  });

  it("describes a combined browse the way the approved preview does", () => {
    const summary = searchResultSummary({
      query: "",
      criteria: criteria({
        recordType: "apprentices",
        status: "in_learning",
        programmeId: "prog-1",
        reviewDue: true,
      }),
      programmes,
      tutors,
    });
    expect(sentence(summary?.chunks)).toBe(
      "Browsing by filter, no search term needed. Showing apprentices who are In learning on Level 3 Engineering Technician with a review due.",
    );
    expect(emphasis(summary?.chunks)).toEqual([
      "apprentices",
      "In learning",
      "Level 3 Engineering Technician",
      "review due",
    ]);
    expect(
      activeSearchChips(
        criteria({
          recordType: "apprentices",
          status: "in_learning",
          programmeId: "prog-1",
          tutorId: "tutor-1",
          reviewDue: true,
          concern: true,
        }),
        programmes,
        tutors,
      ).map((chip) => chip.label),
    ).toEqual(["Apprentices", "In learning", "Level 3 Engineering Technician", "Priya Shah", "Review due", "Concern"]);
  });

  it("names the groups a filter actually returns", () => {
    expect(
      sentence(
        searchResultSummary({
          query: "bca",
          criteria: emptySearchCriteria(),
          programmes,
          tutors,
        })?.chunks,
      ),
    ).toBe("Showing apprentices, employers, and applicants that match.");
    expect(
      sentence(
        searchResultSummary({
          query: "",
          criteria: criteria({ programmeId: "prog-1", reviewDue: true }),
          programmes,
          tutors,
        })?.chunks,
      ),
    ).toBe(
      "Browsing by filter, no search term needed. Showing apprentices and applicants on Level 3 Engineering Technician with a review due.",
    );
    expect(
      sentence(
        searchResultSummary({ query: "", criteria: criteria({ concern: true }), programmes, tutors })?.chunks,
      ),
    ).toBe("Browsing by filter, no search term needed. Showing apprentices with an open concern.");
    expect(
      sentence(
        searchResultSummary({
          query: "bca",
          criteria: criteria({ tutorId: "tutor-2", concern: true }),
          programmes,
          tutors,
        })?.chunks,
      ),
    ).toBe("Showing apprentices tutored by Mark Reid with an open concern.");
    expect(
      sentence(
        searchResultSummary({
          query: "",
          criteria: criteria({ recordType: "employers", status: "in_learning" }),
          programmes,
          tutors,
        })?.chunks,
      ),
    ).toBe("Browsing by filter, no search term needed. Showing employers.");
    expect(
      sentence(
        searchResultSummary({
          query: "",
          criteria: criteria({ recordType: "applicants", reviewDue: true }),
          programmes,
          tutors,
        })?.chunks,
      ),
    ).toBe("Browsing by filter, no search term needed. Showing applicants with a review due.");
    expect(
      sentence(
        searchResultSummary({
          query: "",
          criteria: criteria({ status: "break_in_learning" }),
          programmes,
          tutors,
        })?.chunks,
      ),
    ).toBe("Browsing by filter, no search term needed. Showing apprentices who are on a break in learning.");
  });
});
