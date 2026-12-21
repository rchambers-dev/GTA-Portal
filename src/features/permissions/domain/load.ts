import { createSupabaseServerClient } from "@/adapters/supabase/client";
import type { EffectiveSession } from "@/lib/portal/types";
import { fallbackPageAccess } from "./fallback";
import type { PageAccessMap } from "./types";

function missingRelation(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  const message = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "PGRST202" ||
    error.code === "PGRST205" ||
    message.includes("does not exist") ||
    message.includes("could not find the function") ||
    message.includes("schema cache")
  );
}

export async function loadEffectivePageAccess(
  session: EffectiveSession,
): Promise<{ access: PageAccessMap; migrated: boolean }> {
  try {
    const supabase = await createSupabaseServerClient();
    const result = await supabase.rpc("my_effective_page_access");
    if (result.error) {
      if (missingRelation(result.error)) {
        return { access: fallbackPageAccess(session), migrated: false };
      }
      return { access: fallbackPageAccess(session), migrated: false };
    }
    const payload = result.data as PageAccessMap | null;
    if (!payload || typeof payload !== "object") {
      return { access: fallbackPageAccess(session), migrated: false };
    }
    return { access: payload, migrated: true };
  } catch {
    return { access: fallbackPageAccess(session), migrated: false };
  }
}
