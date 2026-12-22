import { STAFF_ROLE_RANK, type StaffRoleOption } from "./role-mapping";

export type StaffRoleFilter = "all" | StaffRoleOption;
export type StaffRoleSort = "name-asc" | "name-desc" | "role";

export type StaffRoleRow = {
  id: string;
  name: string;
  initials: string;
  jobTitle: string;
  status: "Active" | "Invited" | "Disabled";
  role: StaffRoleOption;
};

export function staffMatchesQuery(row: StaffRoleRow, query: string): boolean {
  const term = query.trim().toLowerCase();
  if (!term) return true;
  return row.name.toLowerCase().includes(term) || row.jobTitle.toLowerCase().includes(term);
}

export function filterAndSortStaffRoles(
  rows: StaffRoleRow[],
  input: {
    query: string;
    role: StaffRoleFilter;
    sort: StaffRoleSort;
    currentUserId: string;
  },
): StaffRoleRow[] {
  const filtered = rows.filter((row) => {
    if (input.role !== "all" && row.role !== input.role) return false;
    return staffMatchesQuery(row, input.query);
  });

  const sorted = [...filtered].sort((left, right) => {
    if (input.sort === "name-desc") return right.name.localeCompare(left.name, "en", { sensitivity: "base" });
    if (input.sort === "role") {
      const rank = STAFF_ROLE_RANK[left.role] - STAFF_ROLE_RANK[right.role];
      if (rank !== 0) return rank;
    }
    return left.name.localeCompare(right.name, "en", { sensitivity: "base" });
  });

  const youIndex = sorted.findIndex((row) => row.id === input.currentUserId);
  if (youIndex <= 0) return sorted;
  const [you] = sorted.splice(youIndex, 1);
  return you ? [you, ...sorted] : sorted;
}

export function countStaffByRole(rows: StaffRoleRow[]): Record<StaffRoleOption, number> {
  return {
    Management: rows.filter((row) => row.role === "Management").length,
    Admin: rows.filter((row) => row.role === "Admin").length,
    Staff: rows.filter((row) => row.role === "Staff").length,
  };
}
