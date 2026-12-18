import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import { loadSearchDirectory, parseSearchFilter, shownCount } from "../domain/search-directory";
import { loadSearchRecord } from "../domain/search-record";
import { parseSearchSelection, searchPanelAccess } from "../domain/search-selection";
import { SearchView } from "./SearchView";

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
  const selection = parsed.ok ? parsed.selection : null;
  const sessionPromise = getSupabaseEffectiveSession();
  const pagePromise = loadSearchDirectory(query, selected, {
    learners: shownCount(learners),
    employers: shownCount(employers),
    applicants: shownCount(applicants),
  });
  const recordPromise = selection
    ? sessionPromise.then((session) =>
        loadSearchRecord(selection, searchPanelAccess(session).canEditApprentice),
      )
    : Promise.resolve(null);
  const [session, page, record] = await Promise.all([sessionPromise, pagePromise, recordPromise]);
  const access = searchPanelAccess(session);
  return (
    <SearchView
      workspace={workspace}
      page={page}
      selection={selection}
      selectionInvalid={!parsed.ok}
      record={record}
      access={access}
    />
  );
}
