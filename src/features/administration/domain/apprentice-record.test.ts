import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { insertApprenticeRecord } from "./apprentice-repository";
import {
  canAddApprentice,
  explainApprenticeWriteError,
  apprenticeEnteredName,
  apprenticeMatchesQuery,
  apprenticeNamesMatch,
  formatApprenticeAddedOn,
  formatProgrammeChoice,
  toApprenticeInsert,
  validateNewApprentice,
  type ValidatedApprentice,
} from "./apprentice-record";

const programmeId = "80f06b62-c953-4acd-aacf-630db3a861c4";

const savedRow = {
  gta_id: "GTA-000170",
  first_name: "Alex",
  middle_names: "Jay",
  last_name: "Smith",
  programme_id: programmeId,
  status: "in_learning",
  email: null,
  phone: null,
  created_at: "2026-11-09T12:00:00.000Z",
  updated_at: "2026-11-09T12:00:00.000Z",
};

function actor(baseRole: string, permissions: string[]) {
  return { account: { baseRole }, permissions };
}

describe("same apprentice name", () => {
  it("ignores case and extra spaces, and still treats a different spelling as different", () => {
    expect(
      apprenticeNamesMatch(
        { firstName: "  DAWID ", lastName: "Kalinowski" },
        { firstName: "dawid", lastName: "  kalinowski  " },
      ),
    ).toBe(true);
    expect(
      apprenticeNamesMatch(
        { firstName: "Mary  Ann", lastName: "Smith" },
        { firstName: "mary ann", lastName: "Smith" },
      ),
    ).toBe(true);
    expect(
      apprenticeNamesMatch(
        { firstName: "Dawid", lastName: "Kalinowski" },
        { firstName: "David", lastName: "Kalinowski" },
      ),
    ).toBe(false);
    expect(
      apprenticeNamesMatch(
        { firstName: "Dawid", lastName: "Ka  linowski" },
        { firstName: "Dawid", lastName: "Kalinowski" },
      ),
    ).toBe(false);
    expect(apprenticeEnteredName("  Dawid  ", " Kalinowski ")).toBe("Dawid Kalinowski");
  });

  it("formats the date added in Europe/London", () => {
    expect(formatApprenticeAddedOn("2026-12-14T12:00:00.000Z")).toBe("14 Dec 2026");
    expect(formatApprenticeAddedOn("2026-12-15T10:27:00.000Z")).toBe("15 Dec 2026");
    expect(formatApprenticeAddedOn("2026-06-14T23:30:00.000Z")).toBe("15 Jun 2026");
    expect(formatApprenticeAddedOn("not-a-date")).toBe("not-a-date");
  });
});

describe("add apprentice record", () => {
  it("matches an apprentice on GTA ID, name, programme, or status", () => {
    const row = {
      gtaId: "GTA-000169",
      firstName: "Alex",
      middleNames: null,
      lastName: "Example",
      programmeId,
      programmeLabel: "Autocare L2 (ST0499)",
      status: "in_learning",
      createdAt: "2026-11-09T12:00:00.000Z",
      updatedAt: "2026-11-09T12:00:00.000Z",
    };
    expect(apprenticeMatchesQuery(row, "gta-000169")).toBe(true);
    expect(apprenticeMatchesQuery(row, "alex example")).toBe(true);
    expect(apprenticeMatchesQuery(row, "st0499")).toBe(true);
    expect(apprenticeMatchesQuery(row, "in learning")).toBe(true);
    expect(apprenticeMatchesQuery(row, "jordan")).toBe(false);
  });

  it("keeps email optional and rejects a value that is not an address", () => {
    const blank = validateNewApprentice({
      firstName: "Alex",
      middleNames: "",
      lastName: "Smith",
      email: "  ",
      programmeId: "",
      status: "in_learning",
    });
    expect(blank.ok).toBe(true);
    if (blank.ok) expect(blank.value.email).toBeNull();

    const invalid = validateNewApprentice({
      firstName: "Alex",
      middleNames: "",
      lastName: "Smith",
      email: "not-an-email",
      programmeId: "",
      status: "in_learning",
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.fieldErrors.email).toBe("Enter a valid email address.");

    const saved = validateNewApprentice({
      firstName: "Alex",
      middleNames: "",
      lastName: "Smith",
      email: " Alex@Example.com ",
      programmeId: "",
      status: "in_learning",
    });
    expect(saved.ok).toBe(true);
    if (saved.ok) expect(saved.value.email).toBe("alex@example.com");
  });

  it("stores a UK phone as E.164 and rejects a number that is not one", () => {
    const saved = validateNewApprentice({
      firstName: "Alex",
      middleNames: "",
      lastName: "Smith",
      phone: "(01302) 893277",
      programmeId: "",
      status: "in_learning",
    });
    expect(saved.ok).toBe(true);
    if (saved.ok) expect(saved.value.phone).toBe("+441302893277");

    const blank = validateNewApprentice({
      firstName: "Alex",
      middleNames: "",
      lastName: "Smith",
      phone: "  ",
      programmeId: "",
      status: "in_learning",
    });
    expect(blank.ok).toBe(true);
    if (blank.ok) expect(blank.value.phone).toBeNull();

    const invalid = validateNewApprentice({
      firstName: "Alex",
      middleNames: "",
      lastName: "Smith",
      phone: "call the office",
      programmeId: "",
      status: "in_learning",
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.fieldErrors.phone).toBe("Enter a UK phone number, such as 07700 900123.");
    }
  });

  it("explains a duplicate email in plain language", () => {
    expect(
      explainApprenticeWriteError({
        code: "23505",
        message: 'duplicate key value violates unique constraint "apprentices_email_lower_key"',
      }).fieldErrors.email,
    ).toBe("That email address is already used by another apprentice.");
  });

  it("shows the programme name with its Skills England code", () => {
    expect(formatProgrammeChoice("Autocare Level 2", "ST0499")).toBe(
      "Autocare L2 (ST0499)",
    );
    expect(formatProgrammeChoice("Heavy Vehicle Technician Level 3", "ST0068")).toBe(
      "Heavy Vehicle Technician L3 (ST0068)",
    );
  });

  it("requires names, keeps programme optional, and defaults status through the caller", () => {
    const missing = validateNewApprentice({
      firstName: "  ",
      middleNames: "  ",
      lastName: "",
      programmeId: "",
      status: "in_learning",
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.fieldErrors.firstName).toBe("Enter a first name.");
      expect(missing.fieldErrors.lastName).toBe("Enter a last name.");
      expect(missing.fieldErrors.programmeId).toBeUndefined();
    }

    const saved = validateNewApprentice({
      firstName: " Alex ",
      middleNames: "",
      lastName: " Smith ",
      programmeId: "",
      status: "in_learning",
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(toApprenticeInsert(saved.value)).toEqual({
      first_name: "Alex",
      middle_names: null,
      last_name: "Smith",
      email: null,
      phone: null,
      programme_id: null,
      status: "in_learning",
    });
    expect(toApprenticeInsert(saved.value)).not.toHaveProperty("gta_id");
  });

  it("rejects a status or programme that the table would not accept", () => {
    const invalid = validateNewApprentice({
      firstName: "Alex",
      middleNames: "",
      lastName: "Smith",
      programmeId: "not-a-programme",
      status: "draft",
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.fieldErrors.programmeId).toMatch(/programme/i);
      expect(invalid.fieldErrors.status).toMatch(/status/i);
    }
  });

  it("lets Administrator and Management add, and keeps Tutor read-only", () => {
    expect(
      canAddApprentice(actor("Administrator", ["admin.records.manage"])),
    ).toBe(true);
    expect(canAddApprentice(actor("Management", ["admin.records.manage"]))).toBe(
      true,
    );
    expect(canAddApprentice(actor("Tutor", ["staff.workspace.view"]))).toBe(false);
    expect(canAddApprentice(actor("Tutor", ["admin.records.manage"]))).toBe(false);
    expect(canAddApprentice(actor("Administrator", []))).toBe(false);
    expect(canAddApprentice(null)).toBe(false);
  });

  it("turns database check and permission failures into field or form errors", () => {
    expect(
      explainApprenticeWriteError({
        code: "23514",
        message:
          'new row for relation "apprentices" violates check constraint "apprentices_first_name_not_blank"',
      }).fieldErrors.firstName,
    ).toBe("Enter a first name.");
    expect(
      explainApprenticeWriteError({
        code: "42501",
        message: 'new row violates row-level security policy for table "apprentices"',
      }).formError,
    ).toMatch(/Administrator and Management/);
    expect(
      explainApprenticeWriteError({
        code: "23505",
        message: "duplicate key value violates unique constraint",
      }).formError,
    ).toMatch(/duplicate key/);
    expect(
      explainApprenticeWriteError({
        code: "P0001",
        message:
          "An apprentice with this first and last name already exists (apprentice_duplicate_name_unconfirmed).",
      }).formError,
    ).toMatch(/different person/);
  });

  it("saves without a GTA ID and returns the ID the database assigned", async () => {
    let inserted: Record<string, unknown> | null = null;
    let selected = "";
    const supabase = {
      from(table: string) {
        expect(table).toBe("apprentices");
        return {
          insert(values: Record<string, unknown>) {
            inserted = values;
            return {
              select(columns: string) {
                selected = columns;
                return {
                  async single() {
                    return { data: savedRow, error: null };
                  },
                };
              },
            };
          },
        };
      },
    } as unknown as SupabaseClient;

    const value: ValidatedApprentice = {
      firstName: "Alex",
      middleNames: "Jay",
      lastName: "Smith",
      email: null,
      phone: null,
      programmeId,
      status: "in_learning",
    };
    const result = await insertApprenticeRecord(supabase, value);
    expect(inserted).toEqual({
      first_name: "Alex",
      middle_names: "Jay",
      last_name: "Smith",
      email: null,
      phone: null,
      programme_id: programmeId,
      status: "in_learning",
    });
    expect(inserted).not.toHaveProperty("gta_id");
    expect(selected).toContain("gta_id");
    expect(selected).not.toContain("display_name");
    expect(selected).not.toContain("apprentice_reference");
    expect(result).toEqual({
      ok: true,
      apprentice: {
        gtaId: "GTA-000170",
        firstName: "Alex",
        middleNames: "Jay",
        lastName: "Smith",
        email: null,
        phone: null,
        programmeId,
        status: "in_learning",
        createdAt: savedRow.created_at,
        updatedAt: savedRow.updated_at,
      },
    });
  });

  it("does not use the old random GTA ID generator or the service role", () => {
    const root = process.cwd();
    const files = [
      "src/features/administration/domain/apprentice-record.ts",
      "src/features/administration/domain/apprentice-repository.ts",
      "src/features/administration/screens/add-apprentice-actions.ts",
      "src/features/administration/screens/AddApprenticeForm.tsx",
      "src/features/administration/screens/AddApprenticeScreen.tsx",
    ];
    for (const file of files) {
      const source = readFileSync(path.join(root, file), "utf8");
      expect(source).not.toMatch(/generateApprenticeReference|createSupabaseAdminClient|GTA-\$\{/);
    }
    const action = readFileSync(
      path.join(root, "src/features/administration/screens/add-apprentice-actions.ts"),
      "utf8",
    );
    expect(action).toContain("createSupabaseServerClient");
    const route = readFileSync(
      path.join(root, "src/shell/workspaces/render-workspace-page.tsx"),
      "utf8",
    );
    expect(route).toContain('if (segment === "apprentices/new") return <AddApprenticeScreen />;');
    expect(route).not.toContain('ApprenticesVisualPreview mode="form"');
    expect(route).toContain('if (segment === "employers/new") return <EmployersScreen');
    expect(route).toContain("legacyEmployerLocation");
    expect(route).not.toContain('EmployersVisualPreview mode="form"');
  });
});

describe("duplicate name confirmation migration", () => {
  const sql = readFileSync(
    path.join(
      process.cwd(),
      "supabase/migrations/20261215120000_apprentice_duplicate_name_confirmation.sql",
    ),
    "utf8",
  );

  it("blocks an unconfirmed insert in the database and does not make names unique", () => {
    expect(sql).toContain("before insert or update of first_name, last_name, is_test on public.apprentices");
    expect(sql).toContain("apprentice_duplicate_name_unconfirmed");
    expect(sql).toContain("insert_apprentice_as_different_person");
    expect(sql).toContain("update_apprentice_as_different_person");
    expect(sql).toContain("old.is_test is true and new.is_test is not true");
    expect(sql).toContain("apprentice_duplicate_name_permits");
    expect(sql).toContain("a.is_test = false");
    expect(sql).toContain("where gta_id = p_gta_id");
    expect(sql).not.toContain("duplicate_name_confirmed");
    expect(sql).not.toMatch(/create\s+unique/i);
    expect(sql.match(/update\s+public\.apprentices/gi)).toHaveLength(1);
    expect(sql).not.toMatch(/delete\s+from\s+public\.apprentices(?:\s|;|$)/i);
    expect(sql).not.toContain("confirm_induction_attendance");
    expect(sql).toContain("Not applied to the live Portal database");
    expect(sql).toContain("20261215120000_apprentice_duplicate_name_confirmation.sql");
  });
});
