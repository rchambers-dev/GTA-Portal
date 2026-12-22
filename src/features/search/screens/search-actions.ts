"use server";

import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import { loadEmployerRecord } from "@/features/administration/domain/employer-repository";

/** Loads one employer for the Search slide-over without navigating the page. */
export async function loadSearchEmployerAction(employerId: string): Promise<{
  employer: Awaited<ReturnType<typeof loadEmployerRecord>>["employer"];
  loadError: string | null;
}> {
  const session = await getSupabaseEffectiveSession();
  if (!session) return { employer: null, loadError: "Sign in again to open this employer." };
  return loadEmployerRecord(employerId);
}
