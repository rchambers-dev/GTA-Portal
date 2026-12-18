import { redirect } from "next/navigation";
import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import { loadEmployerRecord } from "@/features/administration/domain/employer-repository";
import { parseSearchCriteria, shouldBrowseSearch } from "../domain/search-criteria";
import { emptySearchDirectory, loadSearchDirectory, loadSearchFilterOptions, shownCount } from "../domain/search-directory";
import {
  apprenticeSearchRedirect,
  parseSearchSelection,
  searchHref,
  searchPanelAccess,
  type SearchPanelAccess,
} from "../domain/search-selection";
import { SearchView } from "./SearchView";

const closedAccess: SearchPanelAccess = {
  canEditEmployers: false,
  canEditApprentice: false,
  canAssignTutor: false,
};

export async function SearchScreen({
  workspace,
  q,
  filter,
  type,
  status,
  programme,
  tutor,
  review,
  concern,
  learners,
  employers,
  applicants,
  open,
}: {
  workspace: "staff" | "administration" | "management";
  q?: string;
  filter?: string;
  type?: string;
  status?: string;
  programme?: string;
  tutor?: string;
  review?: string;
  concern?: string;
  learners?: string;
  employers?: string;
  applicants?: string;
  open?: string;
}) {
  const query = q?.trim() ?? "";
  const criteria = parseSearchCriteria({ filter, type, status, programme, tutor, review, concern });
  const parsed = parseSearchSelection(open);
  const apprenticeTarget = parsed.ok ? apprenticeSearchRedirect(workspace, parsed.selection) : null;
  if (apprenticeTarget) redirect(apprenticeTarget);

  if (!shouldBrowseSearch(query, criteria)) {
    if (open?.trim()) redirect(searchHref({ workspace, criteria }));
    const options = await loadSearchFilterOptions();
    return (
      <SearchView
        workspace={workspace}
        page={emptySearchDirectory(query, criteria, options)}
        selection={null}
        selectionInvalid={false}
        record={null}
        access={closedAccess}
      />
    );
  }

  const selection = parsed.ok && parsed.selection?.kind === "employer" ? parsed.selection : null;
  const sessionPromise = getSupabaseEffectiveSession();
  const pagePromise = loadSearchDirectory(query, criteria, {
    learners: shownCount(learners),
    employers: shownCount(employers),
    applicants: shownCount(applicants),
  });
  const recordPromise = selection ? loadEmployerRecord(selection.id) : Promise.resolve(null);
  const [session, page, record] = await Promise.all([sessionPromise, pagePromise, recordPromise]);

  return (
    <SearchView
      workspace={workspace}
      page={page}
      selection={selection}
      selectionInvalid={!parsed.ok}
      record={record}
      access={searchPanelAccess(session)}
    />
  );
}
