import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import { loadStaffRolesPageData } from "../domain/load-staff-roles";
import { StaffRolesEditor } from "./StaffRolesEditor";

export async function StaffRolesScreen() {
  const session = await getSupabaseEffectiveSession();
  if (!session || session.account.baseRole !== "Management") {
    return <p>Staff roles are for Management.</p>;
  }
  const data = await loadStaffRolesPageData();
  return (
    <StaffRolesEditor
      staff={data.staff}
      currentUserId={session.account.id}
      loadError={data.loadError}
    />
  );
}
