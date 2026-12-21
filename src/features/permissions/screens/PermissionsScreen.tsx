import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import { defaultPoliciesFromRoles, fallbackGrantsForPolicy, loadPermissionsPageData } from "../domain/admin-data";
import { PermissionsEditor } from "./PermissionsEditor";

export async function PermissionsScreen() {
  const session = await getSupabaseEffectiveSession();
  if (!session || session.account.baseRole !== "Management") {
    return <p>Permissions are for Management.</p>;
  }
  const data = await loadPermissionsPageData();
  const policies = data.policies.length > 0 ? data.policies : defaultPoliciesFromRoles();
  const grants =
    data.grants.length > 0
      ? data.grants
      : policies.flatMap((policy) => fallbackGrantsForPolicy(policy, session));

  return (
    <PermissionsEditor
      policies={policies}
      grants={grants}
      staff={data.staff}
      overrides={data.overrides}
      changeLog={data.changeLog}
      loadError={data.loadError}
      migrated={data.migrated}
    />
  );
}
