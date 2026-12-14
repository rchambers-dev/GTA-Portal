import { Suspense } from "react";
import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import { canManageApprenticeProgramme } from "../domain/apprentice-programme";
import { canManageEmployers } from "../domain/employer-record";
import { loadApprenticeProgramme } from "../domain/apprentice-programme-repository";
import { loadApprenticePlacements } from "../domain/apprentice-placement-repository";
import { loadLearnerExits } from "../domain/learner-exit-repository";
import { loadApprenticeLearner } from "../domain/apprentice-tutor-repository";
import { canAssignApprenticeTutor } from "../domain/apprentice-tutor";
import { loadLearnerReviews } from "@/features/reviews/domain/cycle-repository";
import { ApprenticeLearnerView } from "./ApprenticeLearnerView";

/**
 * Apprenticeship Management → one apprentice.
 * Loads and saves through the signed-in Supabase session so RLS applies.
 */
export async function ApprenticeLearnerScreen({
  workspace,
  gtaId,
}: {
  workspace: "administration" | "management" | "staff";
  gtaId: string;
}) {
  const session = await getSupabaseEffectiveSession();
  const canManageProgramme = canManageApprenticeProgramme(session);
  const [page, programme, exits, placements, reviews] = await Promise.all([
    loadApprenticeLearner(gtaId),
    loadApprenticeProgramme(gtaId, { canManage: canManageProgramme }),
    loadLearnerExits(gtaId, { canManage: canManageProgramme }),
    loadApprenticePlacements(gtaId, { canManage: canManageProgramme }),
    loadLearnerReviews(gtaId),
  ]);

  return (
    <Suspense fallback={null}>
      <ApprenticeLearnerView
        workspace={workspace}
        canAssign={canAssignApprenticeTutor(session)}
        canManageProgramme={canManageProgramme}
        canEditEmployers={canManageEmployers(session)}
        page={page}
        programme={programme}
        exits={exits}
        placements={placements}
        reviews={reviews}
      />
    </Suspense>
  );
}
