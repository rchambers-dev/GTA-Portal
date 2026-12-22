import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
const createAdmin = vi.hoisted(() => vi.fn());
const revalidate = vi.hoisted(() => vi.fn());

vi.mock("@/adapters/supabase/auth", () => ({
  getSupabaseEffectiveSession: getSession,
}));

vi.mock("@/adapters/supabase/client", () => ({
  createSupabaseAdminClient: createAdmin,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidate,
}));

import { assignStaffRole } from "./staff-roles-actions";
import { STAFF_ROLES_LAST_MANAGEMENT_ERROR, STAFF_ROLES_SELF_LOCKOUT_ERROR } from "../domain/guards";

type Profile = {
  id: string;
  base_role: string;
  portal_status: string | null;
  archived_at: string | null;
  workspace?: string;
  permissions?: string[];
  updated_at?: string;
};

function managementSession(id = "reiss") {
  return {
    account: {
      id,
      name: "Reiss Chambers",
      initials: "RC",
      email: "reiss@example.test",
      baseRole: "Management",
      responsibilities: [],
      workspace: "management",
      permissions: ["management.workspace.view"],
    },
    permissions: ["management.workspace.view"],
    activeTemporaryAssignments: [],
    temporaryAccessLabels: [],
  };
}

function fakeAdmin(profiles: Profile[]) {
  const updates: Array<{ id: string; patch: Record<string, unknown> }> = [];
  return {
    updates,
    from(table: string) {
      if (table !== "profiles") throw new Error(`unexpected table ${table}`);
      return {
        select() {
          return {
            eq(column: string, value: string) {
              const rows = profiles.filter((row) => String(row[column as keyof Profile] ?? "") === value);
              return {
                maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
                is: async () => ({ data: rows.filter((row) => row.archived_at == null), error: null }),
              };
            },
          };
        },
        update(patch: Record<string, unknown>) {
          return {
            eq(_column: string, id: string) {
              return {
                select() {
                  return {
                    maybeSingle: async () => {
                      const row = profiles.find((item) => item.id === id);
                      if (!row) return { data: null, error: { message: "missing" } };
                      Object.assign(row, patch);
                      updates.push({ id, patch });
                      return { data: { id, updated_at: patch.updated_at }, error: null };
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };
}

describe("assignStaffRole", () => {
  beforeEach(() => {
    getSession.mockReset();
    createAdmin.mockReset();
    revalidate.mockReset();
  });

  it("requires a Management session", async () => {
    getSession.mockResolvedValue({
      ...managementSession(),
      account: { ...managementSession().account, baseRole: "Administrator" },
    });
    const result = await assignStaffRole("anne", "Staff");
    expect(result).toEqual({ ok: false, error: "Staff roles are for Management." });
  });

  it("rejects changing the signed-in user's own role", async () => {
    getSession.mockResolvedValue(managementSession());
    createAdmin.mockReturnValue(
      fakeAdmin([
        { id: "reiss", base_role: "Management", portal_status: "active", archived_at: null },
        { id: "chloe", base_role: "Management", portal_status: "active", archived_at: null },
      ]),
    );
    const result = await assignStaffRole("reiss", "Admin");
    expect(result).toEqual({ ok: false, error: STAFF_ROLES_SELF_LOCKOUT_ERROR });
  });

  it("rejects demoting the last active Management user", async () => {
    getSession.mockResolvedValue(managementSession());
    createAdmin.mockReturnValue(
      fakeAdmin([{ id: "chloe", base_role: "Management", portal_status: "active", archived_at: null }]),
    );
    const result = await assignStaffRole("chloe", "Staff");
    expect(result).toEqual({ ok: false, error: STAFF_ROLES_LAST_MANAGEMENT_ERROR });
  });

  it("updates base_role, workspace, and default permissions", async () => {
    getSession.mockResolvedValue(managementSession());
    const admin = fakeAdmin([
      { id: "reiss", base_role: "Management", portal_status: "active", archived_at: null },
      { id: "anne", base_role: "Administrator", portal_status: "active", archived_at: null },
    ]);
    createAdmin.mockReturnValue(admin);

    const result = await assignStaffRole("anne", "Staff");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.role).toBe("Staff");
    expect(admin.updates[0]?.patch).toMatchObject({
      base_role: "Tutor",
      workspace: "staff",
    });
    expect(admin.updates[0]?.patch.permissions).toEqual(
      expect.arrayContaining(["staff.workspace.view", "modules.deliver"]),
    );
    expect(revalidate).toHaveBeenCalledWith("/management/staff-roles");
    expect(revalidate).toHaveBeenCalledWith("/management/permissions");
  });
});
