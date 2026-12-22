import { describe, expect, it } from "vitest";
import {
  STAFF_ROLES_LAST_MANAGEMENT_ERROR,
  STAFF_ROLES_SELF_LOCKOUT_ERROR,
  staffRoleChangeError,
} from "./guards";

describe("staff role guards", () => {
  it("rejects changing the signed-in user's own role", () => {
    expect(
      staffRoleChangeError({
        actorId: "reiss",
        actorRole: "Management",
        profileId: "reiss",
        nextRole: "Admin",
        targetBaseRole: "Management",
        targetStatus: "active",
        activeManagementCount: 2,
      }),
    ).toBe(STAFF_ROLES_SELF_LOCKOUT_ERROR);
  });

  it("rejects demoting the last active Management user", () => {
    expect(
      staffRoleChangeError({
        actorId: "reiss",
        actorRole: "Management",
        profileId: "chloe",
        nextRole: "Staff",
        targetBaseRole: "Management",
        targetStatus: "active",
        activeManagementCount: 1,
      }),
    ).toBe(STAFF_ROLES_LAST_MANAGEMENT_ERROR);
  });

  it("allows Management to reassign another staff member", () => {
    expect(
      staffRoleChangeError({
        actorId: "reiss",
        actorRole: "Management",
        profileId: "anne",
        nextRole: "Staff",
        targetBaseRole: "Administrator",
        targetStatus: "active",
        activeManagementCount: 2,
      }),
    ).toBeNull();
  });
});
