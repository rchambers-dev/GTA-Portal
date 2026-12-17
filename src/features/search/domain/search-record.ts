import { loadEmployerRecord } from "@/features/administration/domain/employer-repository";
import type { EmployerListItem } from "@/features/administration/domain/employer-record";
import { loadApprenticeProgramme } from "@/features/administration/domain/apprentice-programme-repository";
import type { ApprenticeProgrammePage } from "@/features/administration/domain/apprentice-programme";
import { loadApprenticeLearner } from "@/features/administration/domain/apprentice-tutor-repository";
import type { ApprenticeLearnerPage } from "@/features/administration/domain/apprentice-tutor-repository";
import type { SearchSelection } from "./search-selection";

export type SearchRecord =
  | { kind: "employer"; employer: EmployerListItem | null; loadError: string | null }
  | { kind: "apprentice"; page: ApprenticeLearnerPage; programme: ApprenticeProgrammePage };

/** Reads the open record with the same loaders as the employer and apprentice pages. */
export async function loadSearchRecord(
  selection: SearchSelection,
  canManageProgramme: boolean,
): Promise<SearchRecord> {
  if (selection.kind === "employer") {
    const loaded = await loadEmployerRecord(selection.id);
    return { kind: "employer", employer: loaded.employer, loadError: loaded.loadError };
  }
  const [page, programme] = await Promise.all([
    loadApprenticeLearner(selection.id),
    loadApprenticeProgramme(selection.id, { canManage: canManageProgramme }),
  ]);
  return { kind: "apprentice", page, programme };
}
