"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/adapters/supabase/client";
import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import { permissionsForStaffRole } from "@/app/api/admin/store/staff-handlers";
import { clientError } from "@/lib/http/client-error";
import { isActiveManagementAccount, staffRoleChangeError } from "../domain/guards";
import { mappingForOption, optionForBaseRole, type StaffRoleOption } from "../domain/role-mapping";

export type AssignStaffRoleResult =
  | { ok: true; role: StaffRoleOption; updatedAt: string }
  | { ok: false; error: string };

function refresh() {
  revalidatePath("/management/staff-roles");
  revalidatePath("/management/permissions");
}

export async function assignStaffRole(profileId: string, nextRole: string): Promise<AssignStaffRoleResult> {
  const session = await getSupabaseEffectiveSession();
  if (!session) return { ok: false, error: "Sign in again." };
  if (session.account.baseRole !== "Management") {
    return { ok: false, error: "Staff roles are for Management." };
  }

  const admin = createSupabaseAdminClient();
  const target = await admin
    .from("profiles")
    .select("id, base_role, portal_status, archived_at")
    .eq("id", profileId)
    .maybeSingle();

  if (target.error) return { ok: false, error: clientError("That staff account could not be updated.", target.error) };
  if (!target.data || target.data.archived_at) {
    return { ok: false, error: "That staff account could not be updated." };
  }

  const managers = await admin
    .from("profiles")
    .select("id, base_role, portal_status, archived_at")
    .eq("base_role", "Management")
    .is("archived_at", null);

  if (managers.error) {
    return { ok: false, error: clientError("That staff account could not be updated.", managers.error) };
  }

  const activeManagementCount = (managers.data ?? []).filter((row) =>
    isActiveManagementAccount(String(row.base_role ?? ""), row.portal_status ?? null),
  ).length;

  const guardError = staffRoleChangeError({
    actorId: session.account.id,
    actorRole: session.account.baseRole,
    profileId,
    nextRole,
    targetBaseRole: String(target.data.base_role ?? ""),
    targetStatus: target.data.portal_status ?? null,
    activeManagementCount,
  });
  if (guardError) return { ok: false, error: guardError };

  const mapping = mappingForOption(nextRole as StaffRoleOption);
  const current = optionForBaseRole(String(target.data.base_role ?? ""));
  if (current === mapping.option) {
    return { ok: true, role: mapping.option, updatedAt: new Date().toISOString() };
  }

  const updatedAt = new Date().toISOString();
  const saved = await admin
    .from("profiles")
    .update({
      base_role: mapping.baseRole,
      workspace: mapping.workspace,
      permissions: permissionsForStaffRole(mapping.baseRole),
      updated_at: updatedAt,
    })
    .eq("id", profileId)
    .select("id, updated_at")
    .maybeSingle();

  if (saved.error || !saved.data) {
    return { ok: false, error: clientError("That staff account could not be updated.", saved.error) };
  }

  refresh();
  return {
    ok: true,
    role: mapping.option,
    updatedAt: String(saved.data.updated_at ?? updatedAt),
  };
}
