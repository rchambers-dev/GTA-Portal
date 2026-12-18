import { describe, expect, it } from "vitest";
import { PERMISSIONS } from "@/lib/permissions/capabilities";
import {
  apprenticeSearchRedirect,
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
      filter: "in_learning" as const,
      shown: { learners: 20, employers: 10, applicants: 10 },
    };
    const employer = searchHref({ ...shared, selection: { kind: "employer", id: "GTA-EMP-000011" } });
    const apprentice = searchHref({ ...shared, selection: { kind: "apprentice", id: "GTA-000002" } });
    expect(employer).toBe(
      "/administration/search?q=bca&filter=in_learning&learners=20&open=employer%3AGTA-EMP-000011",
    );
    expect(apprentice).toBe(
      "/administration/search?q=bca&filter=in_learning&learners=20&open=apprentice%3AGTA-000002",
    );
    expect(searchHref(shared)).toBe("/administration/search?q=bca&filter=in_learning&learners=20");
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
