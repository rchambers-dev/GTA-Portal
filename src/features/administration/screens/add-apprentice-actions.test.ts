import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
const createClient = vi.hoisted(() => vi.fn());
const revalidate = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock("@/adapters/supabase/auth", () => ({
  getSupabaseEffectiveSession: getSession,
}));

vi.mock("@/adapters/supabase/client", () => ({
  createSupabaseServerClient: createClient,
}));

vi.mock("@/features/reviews/domain/revalidate-analytics", () => ({
  revalidateAnalytics: revalidate,
}));

import { addApprenticeAction } from "./add-apprentice-actions";
import type { NewApprenticeInput } from "../domain/apprentice-record";

const heavy = "11111111-1111-4111-8111-111111111111";

const admin = {
  account: { baseRole: "Administrator" },
  permissions: ["admin.records.manage"],
};

function entry(overrides: Partial<NewApprenticeInput> = {}): NewApprenticeInput {
  return {
    firstName: "Dawid",
    middleNames: "",
    lastName: "Kalinowski",
    email: "",
    phone: "",
    programmeId: "",
    status: "in_learning",
    ...overrides,
  };
}

function apprenticeRow(overrides: Record<string, unknown> = {}) {
  return {
    gta_id: "GTA-000183",
    first_name: "Dawid",
    middle_names: null,
    last_name: "Kalinowski",
    email: null,
    phone: null,
    programme_id: heavy,
    status: "in_learning",
    created_at: "2026-12-14T12:00:00.000Z",
    updated_at: "2026-12-14T12:00:00.000Z",
    is_test: false,
    ...overrides,
  };
}

function fakeClient(
  rows: unknown[],
  options?: {
    apprenticeError?: { message: string };
    missingConfirmedFunction?: boolean;
    rejectUnconfirmedInsert?: boolean;
    hideRowsUntilInsert?: boolean;
  },
) {
  const inserted: unknown[] = [];
  const confirmedCalls: { fn: string; args: Record<string, unknown> }[] = [];
  let apprenticeReads = 0;
  const supabase = {
    from(table: string) {
      if (table === "programmes") {
        return {
          select() {
            return {
              order: async () => ({
                data: [
                  {
                    id: heavy,
                    name: "Heavy Vehicle Technician Level 3",
                    standard_code: "ST0001",
                  },
                ],
                error: null,
              }),
            };
          },
        };
      }
      if (table === "apprentices") {
        return {
          select() {
            return {
              order: async () => {
                apprenticeReads += 1;
                if (options?.apprenticeError) {
                  return { data: null, error: options.apprenticeError };
                }
                if (options?.hideRowsUntilInsert && apprenticeReads === 1) {
                  return { data: [], error: null };
                }
                return { data: rows, error: null };
              },
            };
          },
          insert(values: unknown) {
            inserted.push(values);
            const row = values as Record<string, unknown>;
            const rejected = options?.rejectUnconfirmedInsert === true;
            return {
              select() {
                return {
                  single: async () => ({
                    data: rejected
                      ? null
                      : {
                          gta_id: "GTA-000999",
                          first_name: row.first_name,
                          middle_names: row.middle_names,
                          last_name: row.last_name,
                          email: row.email,
                          phone: row.phone,
                          programme_id: row.programme_id,
                          status: row.status,
                          created_at: "2026-12-15T10:40:00.000Z",
                          updated_at: "2026-12-15T10:40:00.000Z",
                        },
                    error: rejected
                      ? {
                          code: "P0001",
                          message:
                            "An apprentice with this first and last name already exists (apprentice_duplicate_name_unconfirmed). Confirm this is a different person before adding another record.",
                        }
                      : null,
                  }),
                };
              },
            };
          },
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
    rpc(fn: string, args: Record<string, unknown>) {
      confirmedCalls.push({ fn, args });
      if (options?.missingConfirmedFunction) {
        return Promise.resolve({
          data: null,
          error: {
            code: "PGRST202",
            message:
              "Could not find the function public.insert_apprentice_as_different_person in the schema cache",
          },
        });
      }
      return Promise.resolve({
        data: {
          gta_id: "GTA-000999",
          first_name: args.p_first_name,
          middle_names: args.p_middle_names,
          last_name: args.p_last_name,
          email: args.p_email,
          phone: args.p_phone,
          programme_id: args.p_programme_id,
          status: args.p_status,
          created_at: "2026-12-15T10:40:00.000Z",
          updated_at: "2026-12-15T10:40:00.000Z",
        },
        error: null,
      });
    },
  };
  return { supabase, inserted, confirmedCalls, reads: () => apprenticeReads };
}

describe("addApprenticeAction same-name check", () => {
  beforeEach(() => {
    getSession.mockReset();
    createClient.mockReset();
    revalidate.mockClear();
    getSession.mockResolvedValue(admin);
  });

  it("does not insert when the name matches and the person has not confirmed", async () => {
    const client = fakeClient([
      apprenticeRow(),
      apprenticeRow({
        gta_id: "GTA-000187",
        first_name: "  dawid ",
        middle_names: "James",
        last_name: "KALINOWSKI",
        programme_id: null,
        created_at: "2026-12-15T10:27:00.000Z",
      }),
      apprenticeRow({
        gta_id: "GTA-000001",
        first_name: "Test",
        last_name: "Apprentice",
        is_test: true,
        programme_id: null,
        created_at: "2026-11-01T00:00:00.000Z",
      }),
      apprenticeRow({
        gta_id: "GTA-000010",
        first_name: "Dawid",
        last_name: "Kalinowski",
        is_test: true,
        created_at: "2026-01-01T00:00:00.000Z",
      }),
    ]);
    createClient.mockResolvedValue(client.supabase);

    const result = await addApprenticeAction(
      entry({ firstName: "  DAWID ", lastName: " kalinowski  " }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.formError).toBeNull();
    expect(result.matches?.map((match) => match.gtaId)).toEqual([
      "GTA-000183",
      "GTA-000187",
    ]);
    expect(result.matches?.[0]).toMatchObject({
      programmeName: "Heavy Vehicle Technician Level 3",
      status: "in_learning",
      createdAt: "2026-12-14T12:00:00.000Z",
    });
    expect(result.matches?.[1]).toMatchObject({
      middleNames: "James",
      programmeName: null,
    });
    expect(client.inserted).toEqual([]);
    expect(client.reads()).toBe(1);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("does not insert when confirmation is explicitly false", async () => {
    const client = fakeClient([apprenticeRow()]);
    createClient.mockResolvedValue(client.supabase);

    const result = await addApprenticeAction(
      entry({ confirmDifferentPerson: false }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.matches).toHaveLength(1);
    expect(client.inserted).toEqual([]);
  });

  it("inserts after the person confirms it is someone else", async () => {
    const client = fakeClient([apprenticeRow()]);
    createClient.mockResolvedValue(client.supabase);

    const result = await addApprenticeAction(
      entry({ confirmDifferentPerson: true, middleNames: "Lee" }),
    );

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.apprentice.gtaId).toBe("GTA-000999");
    expect(client.inserted).toEqual([]);
    expect(client.confirmedCalls).toEqual([
      {
        fn: "insert_apprentice_as_different_person",
        args: {
          p_first_name: "Dawid",
          p_middle_names: "Lee",
          p_last_name: "Kalinowski",
          p_email: null,
          p_phone: null,
          p_programme_id: null,
          p_status: "in_learning",
        },
      },
    ]);
    expect(JSON.stringify(client.confirmedCalls)).not.toContain("duplicate_name_confirmed");
    expect(client.reads()).toBe(0);
    expect(revalidate).toHaveBeenCalledOnce();
  });

  it("inserts when the name is new, including when the only match is a test apprentice", async () => {
    const client = fakeClient([
      apprenticeRow({ gta_id: "GTA-000050", first_name: "Molly", last_name: "Heley" }),
      apprenticeRow({
        gta_id: "GTA-000001",
        first_name: "Dawid",
        last_name: "Kalinowski",
        is_test: true,
      }),
    ]);
    createClient.mockResolvedValue(client.supabase);

    const result = await addApprenticeAction(entry());

    expect(result.ok).toBe(true);
    expect(client.inserted).toEqual([
      {
        first_name: "Dawid",
        middle_names: null,
        last_name: "Kalinowski",
        email: null,
        phone: null,
        programme_id: null,
        status: "in_learning",
      },
    ]);
    expect(client.inserted[0]).not.toHaveProperty("duplicate_name_confirmed");
    expect(revalidate).toHaveBeenCalledOnce();
  });

  it("saves a confirmed shared name when the database function is not deployed yet", async () => {
    const client = fakeClient([apprenticeRow()], { missingConfirmedFunction: true });
    createClient.mockResolvedValue(client.supabase);

    const result = await addApprenticeAction(entry({ confirmDifferentPerson: true }));

    expect(result.ok).toBe(true);
    expect(client.confirmedCalls).toHaveLength(1);
    expect(client.inserted).toEqual([
      {
        first_name: "Dawid",
        middle_names: null,
        last_name: "Kalinowski",
        email: null,
        phone: null,
        programme_id: null,
        status: "in_learning",
      },
    ]);
    expect(client.inserted[0]).not.toHaveProperty("duplicate_name_confirmed");
    expect(revalidate).toHaveBeenCalledOnce();
  });

  it("returns the new match when the database blocks an unconfirmed insert", async () => {
    const client = fakeClient([apprenticeRow()], {
      hideRowsUntilInsert: true,
      rejectUnconfirmedInsert: true,
    });
    createClient.mockResolvedValue(client.supabase);

    const result = await addApprenticeAction(entry());

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.matches?.map((match) => match.gtaId)).toEqual(["GTA-000183"]);
    expect(client.inserted).toHaveLength(1);
    expect(client.inserted[0]).not.toHaveProperty("duplicate_name_confirmed");
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("does not insert when the name check cannot be read", async () => {
    const client = fakeClient([], { apprenticeError: { message: "permission denied" } });
    createClient.mockResolvedValue(client.supabase);

    const result = await addApprenticeAction(entry());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toBe(
        "Apprentices could not be checked for the same name. Nothing was saved.",
      );
      expect(result.matches).toBeUndefined();
    }
    expect(client.inserted).toEqual([]);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("does not read or insert when the person cannot add", async () => {
    getSession.mockResolvedValue(null);
    const result = await addApprenticeAction(entry());
    expect(result.ok).toBe(false);
    expect(createClient).not.toHaveBeenCalled();
    expect(revalidate).not.toHaveBeenCalled();
  });
});
