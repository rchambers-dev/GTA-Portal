import { describe, expect, it } from "vitest";
import { countStaffByRole, filterAndSortStaffRoles, type StaffRoleRow } from "./filter-staff";

const staff: StaffRoleRow[] = [
  { id: "you", name: "Reiss Chambers", initials: "RC", jobTitle: "Director", status: "Active", role: "Management" },
  { id: "a", name: "Anne-Marie Sanderson", initials: "AS", jobTitle: "Administration Manager", status: "Active", role: "Admin" },
  { id: "b", name: "Ben Walsh", initials: "BW", jobTitle: "Apprenticeship Tutor", status: "Invited", role: "Staff" },
  { id: "c", name: "Chloe Hart", initials: "CH", jobTitle: "Operations Manager", status: "Active", role: "Management" },
];

describe("staff roles list filters", () => {
  it("searches in place by name or job title", () => {
    const byName = filterAndSortStaffRoles(staff, {
      query: "anne",
      role: "all",
      sort: "name-asc",
      currentUserId: "you",
    });
    expect(byName.map((row) => row.id)).toEqual(["a"]);

    const byTitle = filterAndSortStaffRoles(staff, {
      query: "tutor",
      role: "all",
      sort: "name-asc",
      currentUserId: "you",
    });
    expect(byTitle.map((row) => row.id)).toEqual(["b"]);
  });

  it("filters by role and keeps the signed-in user pinned when visible", () => {
    const management = filterAndSortStaffRoles(staff, {
      query: "",
      role: "Management",
      sort: "name-asc",
      currentUserId: "you",
    });
    expect(management.map((row) => row.id)).toEqual(["you", "c"]);
  });

  it("sorts by name and role without a reload", () => {
    const desc = filterAndSortStaffRoles(staff, {
      query: "",
      role: "all",
      sort: "name-desc",
      currentUserId: "missing",
    });
    expect(desc.map((row) => row.name)).toEqual([
      "Reiss Chambers",
      "Chloe Hart",
      "Ben Walsh",
      "Anne-Marie Sanderson",
    ]);

    const byRole = filterAndSortStaffRoles(staff, {
      query: "",
      role: "all",
      sort: "role",
      currentUserId: "missing",
    });
    expect(byRole.map((row) => row.role)).toEqual(["Management", "Management", "Admin", "Staff"]);
  });

  it("counts each UI role", () => {
    expect(countStaffByRole(staff)).toEqual({ Management: 2, Admin: 1, Staff: 1 });
  });
});
