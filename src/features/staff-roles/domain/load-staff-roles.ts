import { createSupabaseAdminClient } from "@/adapters/supabase/client";
import { formatJobTitles, normalizeJobTitles } from "@/features/administration/domain/staff-job-titles";
import { optionForBaseRole } from "./role-mapping";
import type { StaffRoleRow } from "./filter-staff";

export type StaffRolesPageData = {
  staff: StaffRoleRow[];
  loadError: string | null;
};

function initialsFromName(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) return "ST";
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("");
}

function statusLabel(value: string | null): StaffRoleRow["status"] {
  if (value === "invited") return "Invited";
  if (value === "disabled") return "Disabled";
  return "Active";
}

function jobTitleFromProfile(row: {
  responsibilities: string[] | null;
  department: string | null;
}): string {
  const fromResponsibilities = Array.isArray(row.responsibilities)
    ? row.responsibilities.map((title) => title.trim()).filter(Boolean)
    : [];
  const fromDepartment = row.department?.trim() ? [row.department.trim()] : [];
  const rawTitles = fromResponsibilities.length > 0 ? fromResponsibilities : fromDepartment;
  return formatJobTitles(normalizeJobTitles(rawTitles));
}

export async function loadStaffRolesPageData(): Promise<StaffRolesPageData> {
  try {
    const admin = createSupabaseAdminClient();
    const result = await admin
      .from("profiles")
      .select("id, display_name, email, base_role, department, responsibilities, portal_status, archived_at")
      .in("base_role", ["Management", "Administrator", "Tutor"])
      .is("archived_at", null)
      .order("display_name");

    if (result.error) {
      return { staff: [], loadError: result.error.message };
    }

    const staff: StaffRoleRow[] = [];
    for (const row of result.data ?? []) {
      const role = optionForBaseRole(String(row.base_role ?? ""));
      if (!role) continue;
      const name = row.display_name?.trim() || row.email || "Staff";
      staff.push({
        id: row.id,
        name,
        initials: initialsFromName(name),
        jobTitle: jobTitleFromProfile({
          responsibilities: Array.isArray(row.responsibilities) ? row.responsibilities : null,
          department: typeof row.department === "string" ? row.department : null,
        }),
        status: statusLabel(row.portal_status),
        role,
      });
    }
    return { staff, loadError: null };
  } catch (error) {
    return {
      staff: [],
      loadError: error instanceof Error ? error.message : "Staff roles could not be loaded.",
    };
  }
}
