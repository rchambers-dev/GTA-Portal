import { describe, expect, it } from "vitest";
import { PERMISSIONS } from "@/lib/permissions/capabilities";
import { emptySearchCriteria, parseSearchCriteria, type SearchCriteria } from "./search-criteria";
import {
  apprenticeSearchRedirect,
  parseSearchLocation,
  parseSearchSelection,
  searchHref,
  searchPanelAccess,
  selectionOpenValue,
} from "./search-selection";

const records = [PERMISSIONS.ADMIN_RECORDS_MANAGE];

function actor(role: string, permissions: readonly string[] = records) {
  return { account: { baseRole: role }, permissions };
}

describe("search selection", () => {
  it("reads the open record from the query and ignores an empty one", () => {
    expect(parseSearchSelection(undefined)).toEqual({ ok: true, selection: null });
    expect(parseSearchSelection("  ")).toEqual({ ok: true, selection: null });
    expect(parseSearchSelection("employer:GTA-EMP-000011")).toEqual({
      ok: true,
      selection: { kind: "employer", id: "GTA-EMP-000011" },
    });
    expect(parseSearchSelection("apprentice:gta-000002")).toEqual({
      ok: true,
      selection: { kind: "apprentice", id: "GTA-000002" },
    });
  });

  it("rejects applicants, learners, and other ids so they are not opened in the panel", () => {
    expect(parseSearchSelection("applicant:GTA-C-000042").ok).toBe(false);
    expect(parseSearchSelection("learner:GTA-000002").ok).toBe(false);
    expect(parseSearchSelection("employer:GTA-000002").ok).toBe(false);
    expect(parseSearchSelection("apprentice:GTA-EMP-000011").ok).toBe(false);
    expect(parseSearchSelection("GTA-EMP-000011").ok).toBe(false);
  });

  it("keeps the search and switches between the employer and the apprentice", () => {
    const shared = {
      workspace: "administration" as const,
      query: "bca",
      criteria: { ...emptySearchCriteria(), status: "in_learning" as const },
    };
    const employer = searchHref({ ...shared, selection: { kind: "employer", id: "GTA-EMP-000011" } });
    const apprentice = searchHref({ ...shared, selection: { kind: "apprentice", id: "GTA-000002" } });
    expect(employer).toBe(
      "/administration/search?q=bca&status=in_learning&open=employer%3AGTA-EMP-000011",
    );
    expect(apprentice).toBe(
      "/administration/search?q=bca&status=in_learning&open=apprentice%3AGTA-000002",
    );
    expect(searchHref(shared)).toBe("/administration/search?q=bca&status=in_learning");
    expect(selectionOpenValue({ kind: "apprentice", id: "GTA-000002" })).toBe("apprentice:GTA-000002");

    const backToEmployer = parseSearchSelection(new URL(employer, "https://gta-portal.vercel.app").searchParams.get("open") ?? undefined);
    const onToApprentice = parseSearchSelection(new URL(apprentice, "https://gta-portal.vercel.app").searchParams.get("open") ?? undefined);
    expect(backToEmployer.selection).toEqual({ kind: "employer", id: "GTA-EMP-000011" });
    expect(onToApprentice.selection).toEqual({ kind: "apprentice", id: "GTA-000002" });
    expect(apprenticeSearchRedirect("administration", { kind: "apprentice", id: "GTA-000002" })).toBe(
      "/administration/apprentices/GTA-000002",
    );
    expect(apprenticeSearchRedirect("staff", { kind: "apprentice", id: "GTA-000002" })).toBe(
      "/staff/apprentices/GTA-000002",
    );
    expect(apprenticeSearchRedirect("administration", { kind: "employer", id: "GTA-EMP-000011" })).toBeNull();
    expect(apprenticeSearchRedirect("administration", null)).toBeNull();
  });

  it("keeps every filter on employer open and close links", () => {
    const criteria: SearchCriteria = {
      recordType: "apprentices",
      status: "in_learning",
      programmeId: "prog-1",
      tutorId: "tutor-1",
      reviewDue: true,
      concern: true,
    };
    const shared = {
      workspace: "administration" as const,
      query: "bca",
      criteria,
    };
    const open = searchHref({ ...shared, selection: { kind: "employer", id: "GTA-EMP-000011" } });
    const closed = searchHref(shared);
    expect(open).toBe(
      "/administration/search?q=bca&type=apprentices&status=in_learning&programme=prog-1&tutor=tutor-1&review=1&concern=1&open=employer%3AGTA-EMP-000011",
    );
    expect(closed).toBe(
      "/administration/search?q=bca&type=apprentices&status=in_learning&programme=prog-1&tutor=tutor-1&review=1&concern=1",
    );
    const params = new URL(open, "https://gta-portal.vercel.app").searchParams;
    expect(
      parseSearchCriteria({
        filter: params.get("filter") ?? undefined,
        type: params.get("type") ?? undefined,
        status: params.get("status") ?? undefined,
        programme: params.get("programme") ?? undefined,
        tutor: params.get("tutor") ?? undefined,
        review: params.get("review") ?? undefined,
        concern: params.get("concern") ?? undefined,
      }),
    ).toEqual(criteria);
    expect(parseSearchCriteria({ filter: "in_learning" }).status).toBe("in_learning");
  });

  it("reads filters, search text, and the open employer from the query string", () => {
    expect(parseSearchLocation("")).toEqual({
      query: "",
      criteria: emptySearchCriteria(),
      selection: { ok: true, selection: null },
    });
    expect(
      parseSearchLocation(
        "?q=bca&type=apprentices&status=in_learning&programme=prog-1&tutor=tutor-1&review=1&concern=1&open=employer%3AGTA-EMP-000011",
      ),
    ).toEqual({
      query: "bca",
      criteria: {
        recordType: "apprentices",
        status: "in_learning",
        programmeId: "prog-1",
        tutorId: "tutor-1",
        reviewDue: true,
        concern: true,
      },
      selection: { ok: true, selection: { kind: "employer", id: "GTA-EMP-000011" } },
    });
    expect(parseSearchLocation("filter=review_due").criteria.reviewDue).toBe(true);
    expect(parseSearchLocation("open=applicant:GTA-C-000042").selection.ok).toBe(false);
  });

  it("lets Administrator and Management edit, and leaves tutors read-only", () => {
    expect(searchPanelAccess(actor("Administrator"))).toEqual({
      canEditEmployers: true,
      canEditApprentice: true,
      canAssignTutor: true,
    });
    expect(searchPanelAccess(actor("Management"))).toEqual({
      canEditEmployers: true,
      canEditApprentice: true,
      canAssignTutor: true,
    });
    expect(searchPanelAccess(actor("Tutor"))).toEqual({
      canEditEmployers: false,
      canEditApprentice: false,
      canAssignTutor: false,
    });
    expect(searchPanelAccess(actor("Administrator", [])).canEditEmployers).toBe(false);
    expect(searchPanelAccess(null).canAssignTutor).toBe(false);
  });
});
