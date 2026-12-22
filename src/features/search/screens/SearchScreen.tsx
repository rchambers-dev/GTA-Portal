import { redirect } from "next/navigation";
import { getSupabaseEffectiveSession } from "@/adapters/supabase/auth";
import { loadEmployerRecord } from "@/features/administration/domain/employer-repository";
import { parseSearchCriteria, shouldBrowseSearch } from "../domain/search-criteria";
import { loadSearchDirectoryCorpus } from "../domain/search-directory-load";
import {
  apprenticeSearchRedirect,
  parseSearchSelection,
  searchHref,
  searchPanelAccess,
} from "../domain/search-selection";
import { SearchView } from "./SearchView";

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
  open?: string;
}) {
  const query = q?.trim() ?? "";
  const criteria = parseSearchCriteria({ filter, type, status, programme, tutor, review, concern });
  const parsed = parseSearchSelection(open);
  const apprenticeTarget = parsed.ok ? apprenticeSearchRedirect(workspace, parsed.selection) : null;
  if (apprenticeTarget) redirect(apprenticeTarget);

  if (!shouldBrowseSearch(query, criteria) && open?.trim()) {
    redirect(searchHref({ workspace, criteria }));
  }

  const selection = parsed.ok && parsed.selection?.kind === "employer" ? parsed.selection : null;
  const sessionPromise = getSupabaseEffectiveSession();
  const corpusPromise = loadSearchDirectoryCorpus();
  const recordPromise = selection ? loadEmployerRecord(selection.id) : Promise.resolve(null);
  const [session, corpus, record] = await Promise.all([sessionPromise, corpusPromise, recordPromise]);

  return (
    <SearchView
      workspace={workspace}
      corpus={corpus}
      initialQuery={query}
      initialCriteria={criteria}
      initialSelection={selection}
      selectionInvalid={!parsed.ok}
      initialRecord={record}
      access={searchPanelAccess(session)}
    />
  );
}
