import { Suspense } from "react";
import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import { canManageApprenticeProgramme } from "../domain/apprentice-programme";
import { canManageEmployers } from "../domain/employer-record";
import { loadEmployerRecord } from "../domain/employer-repository";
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
  const pagePromise = loadApprenticeLearner(gtaId);
  const programmePromise = loadApprenticeProgramme(gtaId, { canManage: canManageProgramme });
  const exitsPromise = loadLearnerExits(gtaId, { canManage: canManageProgramme });
  const placementsPromise = loadApprenticePlacements(gtaId, { canManage: canManageProgramme });
  const reviewsPromise = loadLearnerReviews(gtaId);
  const page = await pagePromise;
  const employmentId = page.currentEmployment?.employerId?.trim() || "";
  const [programme, exits, placements, reviews, employerFromEmployment] = await Promise.all([
    programmePromise,
    exitsPromise,
    placementsPromise,
    reviewsPromise,
    employmentId
      ? loadEmployerRecord(employmentId)
      : Promise.resolve({ employer: null, loadError: null }),
  ]);
  let employer = employerFromEmployment;
  if (!employer.employer) {
    const placementId = placements.current.find((row) => row.employerId)?.employerId?.trim() || "";
    if (placementId && placementId !== employmentId) {
      employer = await loadEmployerRecord(placementId);
    }
  }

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
        employerRecord={employer.employer}
        employerLoadError={employer.loadError}
      />
    </Suspense>
  );
}
