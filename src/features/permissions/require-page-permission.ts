import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import type { EffectiveSession } from "@/lib/portal/types";
import { sessionPageAccess } from "./domain/fallback";
import { canPerform } from "./domain/resolve";
import type { PageAction } from "./domain/types";

export async function requirePagePermission(
  pageKey: string,
  action: PageAction,
): Promise<{ ok: true; session: EffectiveSession } | { ok: false; error: string }> {
  const session = await getSupabaseEffectiveSession();
  if (!session) return { ok: false, error: "Sign in again." };
  const access = sessionPageAccess(session);
  if (!canPerform(access, pageKey, action)) {
    const verb = action === "view" ? "open" : action;
    return { ok: false, error: `You do not have permission to ${verb} this page.` };
  }
  return { ok: true, session };
}

export function sessionHasPagePermission(
  session: EffectiveSession,
  pageKey: string,
  action: PageAction,
): boolean {
  return canPerform(sessionPageAccess(session), pageKey, action);
}
