import { createSupabaseServerClient } from "@/adapters/supabase/client";
import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import { canAddApprentice } from "@/features/administration/domain/apprentice-record";
import { londonToday } from "@/features/administration/domain/apprentice-tutor";
import { loadReviewerTimeOff } from "@/features/reviews/domain/plan-repository";
import { parseAccountTab } from "../account-tabs";
import { AccountSettingsScreen } from "./AccountSettingsScreen";

export async function AccountScreen({ tab }: { tab?: string }) {
  const session = await getSupabaseEffectiveSession();
  const account = session?.account;
  const supabase = await createSupabaseServerClient();
  const { timeOff } = await loadReviewerTimeOff(supabase);
  const responsibilities = account?.responsibilities ?? [];
  const role = responsibilities.length === 0 ? account?.baseRole || "" : `${account?.baseRole} · ${responsibilities.join(" · ")}`;
  return (
    <AccountSettingsScreen
      name={account?.name || ""}
      email={account?.email || ""}
      role={role}
      viewerId={account?.id || ""}
      today={londonToday()}
      entries={timeOff}
      canWrite={canAddApprentice(session)}
      initialTab={parseAccountTab(tab)}
    />
  );
}
