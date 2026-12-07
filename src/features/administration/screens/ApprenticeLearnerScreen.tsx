import { Suspense } from "react";
import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import { canManageApprenticeProgramme } from "../domain/apprentice-programme";
import { loadApprenticeProgramme } from "../domain/apprentice-programme-repository";
import { loadApprenticePlacements } from "../domain/apprentice-placement-repository";
import { loadLearnerExits } from "../domain/learner-exit-repository";
import { loadApprenticeLearner } from "../domain/apprentice-tutor-repository";
import { canAssignApprenticeTutor } from "../domain/apprentice-tutor";
import { loadLearnerReviews } from "@/features/reviews/domain/cycle-repository";
import { loadClosureSpans } from "@/features/calendar/domain/closed-days";
import { ApprenticeLearnerView } from "./ApprenticeLearnerView";

/**
 * Onboarding → one apprentice.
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
  const [page, programme, exits, placements, reviews, closedDays] = await Promise.all([
    loadApprenticeLearner(gtaId),
    loadApprenticeProgramme(gtaId, { canManage: canManageProgramme }),
    loadLearnerExits(gtaId, { canManage: canManageProgramme }),
    loadApprenticePlacements(gtaId, { canManage: canManageProgramme }),
    loadLearnerReviews(gtaId),
    loadClosureSpans(),
  ]);

  return (
    <Suspense fallback={null}>
      <ApprenticeLearnerView
        workspace={workspace}
        canAssign={canAssignApprenticeTutor(session)}
        canManageProgramme={canManageProgramme}
        page={page}
        programme={programme}
        exits={exits}
        placements={placements}
        reviews={reviews}
        closedDays={closedDays}
      />
    </Suspense>
  );
}
