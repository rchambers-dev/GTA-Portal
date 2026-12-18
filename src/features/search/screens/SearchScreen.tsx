import { redirect } from "next/navigation";
import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import { loadEmployerRecord } from "@/features/administration/domain/employer-repository";
import { emptySearchDirectory, loadSearchDirectory, parseSearchFilter, shownCount } from "../domain/search-directory";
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
  learners,
  employers,
  applicants,
  open,
}: {
  workspace: "staff" | "administration" | "management";
  q?: string;
  filter?: string;
  learners?: string;
  employers?: string;
  applicants?: string;
  open?: string;
}) {
  const query = q?.trim() ?? "";
  const selected = parseSearchFilter(filter);
  const parsed = parseSearchSelection(open);
  const apprenticeTarget = parsed.ok ? apprenticeSearchRedirect(workspace, parsed.selection) : null;
  if (apprenticeTarget) redirect(apprenticeTarget);

  if (!query) {
    if (open?.trim()) redirect(searchHref({ workspace, filter: selected }));
    return (
      <SearchView
        workspace={workspace}
        page={emptySearchDirectory("", selected)}
        selection={null}
        selectionInvalid={false}
        record={null}
        access={closedAccess}
      />
    );
  }

  const selection = parsed.ok && parsed.selection?.kind === "employer" ? parsed.selection : null;
  const sessionPromise = getSupabaseEffectiveSession();
  const pagePromise = loadSearchDirectory(query, selected, {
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
