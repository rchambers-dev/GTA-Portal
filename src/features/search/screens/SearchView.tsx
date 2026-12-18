import Link from "next/link";
import { EmployerDetailDrawer } from "@/features/administration/screens/EmployerDetailDrawer";
import type { EmployerListItem } from "@/features/administration/domain/employer-record";
import { apprenticeLearnerPath } from "@/features/administration/domain/apprentice-tutor";
import type { SearchDirectory, SearchFilter } from "../domain/search-directory";
import {
  searchHref,
  selectionOpenValue,
  type SearchPanelAccess,
  type SearchSelection,
  type SearchWorkspace,
} from "../domain/search-selection";
import styles from "./search.module.css";

const FILTERS: { value: SearchFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "in_learning", label: "In learning" },
  { value: "review_due", label: "Review due" },
  { value: "concern", label: "Concern" },
];

function hint(filter: SearchFilter, query: string): string | null {
  if (!query.trim()) return null;
  if (filter === "in_learning") {
    return "In learning is on, so only apprentices who are in learning are listed. Employers and applicants still appear.";
  }
  if (filter === "review_due") return "Showing apprentices and applicants with a review due.";
  if (filter === "concern") return "Showing apprentices with an open concern.";
  return "Showing apprentices, employers, and applicants that match. People who have left or not started still appear.";
}

export function SearchView({
  workspace,
  page,
  selection,
  selectionInvalid,
  record,
  access,
}: {
  workspace: SearchWorkspace;
  page: SearchDirectory;
  selection: SearchSelection | null;
  selectionInvalid: boolean;
  record: { employer: EmployerListItem | null; loadError: string | null } | null;
  access: SearchPanelAccess;
}) {
  const query = page.query.trim();
  const selected = page.filter;
  const action = `/${workspace}/search`;
  const showResults = query.length > 0;
  const employerOpen = showResults && selection?.kind === "employer" ? selection : null;
  const location = {
    workspace,
    query,
    filter: selected,
    shown: {
      learners: page.learners.length,
      employers: page.employers.length,
      applicants: page.candidates.length,
    },
  };
  const hintText = hint(selected, query);
  const matchCount = page.learners.length + page.employers.length + page.candidates.length;

  function hrefFor(next: SearchSelection): string {
    return searchHref({ ...location, selection: next });
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Search</h1>
      <p className={styles.lead}>
        All staff. Search by name, GTA ID, applicant ID, employer, site, manager, programme, tutor, or postcode.
        An apprentice opens on their page. An employer opens in a panel. Applicants still open in Onboarding.
      </p>
      <form className={styles.search} action={action} method="get">
        <input
          name="q"
          defaultValue={query}
          aria-label="Search apprentices, employers and applicants"
          placeholder="Search apprentices, employers and applicants"
        />
        {selected !== "all" ? <input type="hidden" name="filter" value={selected} /> : null}
        {employerOpen ? <input type="hidden" name="open" value={selectionOpenValue(employerOpen)} /> : null}
        <button type="submit">Search</button>
      </form>
      <div className={styles.filters}>
        {FILTERS.map((item) => (
          <form key={item.value} action={action} method="get">
            {query ? <input type="hidden" name="q" value={query} /> : null}
            {employerOpen ? <input type="hidden" name="open" value={selectionOpenValue(employerOpen)} /> : null}
            <button type="submit" name="filter" value={item.value} className={selected === item.value ? styles.on : undefined}>
              {item.label}
            </button>
          </form>
        ))}
      </div>
      {hintText ? <p className={styles.hint}>{hintText}</p> : null}
      {page.loadError ? <p className={styles.hint}>{page.loadError}</p> : null}
      {selectionInvalid ? (
        <p className={styles.hint} data-search-panel="invalid">
          That link does not open a record. Choose an apprentice or an employer from the list.
        </p>
      ) : null}
      {showResults && !page.loadError && matchCount === 0 ? <p className={styles.hint}>No matches.</p> : null}

      {showResults ? (
        <div className={styles.results} id="search-results" data-search-layout="full">
          {page.learners.length ? (
            <section>
              <h2 className={styles.group}>
                Apprentices · {page.learners.length}
                {page.totals.learners > page.learners.length ? ` of ${page.totals.learners}` : ""}
              </h2>
              {page.learners.map((row) => {
                const href = apprenticeLearnerPath(workspace, row.gtaId);
                return (
                  <article key={row.gtaId} className={styles.card} data-search-result={`apprentice:${row.gtaId}`}>
                    <div className={styles.identity}>
                      <Link className={styles.nameLink} href={href}>
                        <span className={styles.name}>
                          {row.name} · {row.gtaId}
                        </span>
                      </Link>
                      {row.detail ? <div className={styles.meta}>{row.detail}</div> : null}
                    </div>
                    <div className={styles.chips}>
                      {row.inLearning ? (
                        <span className={`${styles.chip} ${styles.navy}`}>In learning</span>
                      ) : (
                        <span className={styles.chip}>{row.statusLabel}</span>
                      )}
                      {row.reviewDue ? <span className={`${styles.chip} ${styles.amber}`}>Review due</span> : null}
                      {row.concern ? <span className={`${styles.chip} ${styles.red}`}>Concern</span> : null}
                      <Link className={styles.open} href={href}>
                        Open
                      </Link>
                    </div>
                  </article>
                );
              })}
              {page.totals.learners > page.learners.length ? (
                <ShowMore workspace={workspace} page={page} selection={employerOpen} group="learners" next={page.learners.length + 10} />
              ) : null}
            </section>
          ) : null}
          {page.employers.length ? (
            <section>
              <h2 className={styles.group}>
                Employers · {page.employers.length}
                {page.totals.employers > page.employers.length ? ` of ${page.totals.employers}` : ""}
              </h2>
              {page.employers.map((row) => {
                const open = employerOpen?.id === row.id;
                const href = hrefFor({ kind: "employer", id: row.id });
                return (
                  <article
                    key={row.id}
                    className={open ? `${styles.card} ${styles.cardOn}` : styles.card}
                    data-search-result={`employer:${row.id}`}
                  >
                    <div className={styles.identity}>
                      <Link className={styles.nameLink} href={href} aria-current={open ? "page" : undefined}>
                        <span className={styles.name}>{row.name}</span>
                      </Link>
                      {row.detail ? <div className={styles.meta}>{row.detail}</div> : null}
                    </div>
                    <div className={styles.chips}>
                      <Link className={styles.open} href={href}>
                        Open panel
                      </Link>
                    </div>
                  </article>
                );
              })}
              {page.totals.employers > page.employers.length ? (
                <ShowMore workspace={workspace} page={page} selection={employerOpen} group="employers" next={page.employers.length + 10} />
              ) : null}
            </section>
          ) : null}
          {page.candidates.length ? (
            <section>
              <h2 className={styles.group}>
                Applicants · {page.candidates.length}
                {page.totals.applicants > page.candidates.length ? ` of ${page.totals.applicants}` : ""}
              </h2>
              {page.candidates.map((row) => (
                <article key={row.id} className={styles.card} data-search-result={`applicant:${row.id}`}>
                  <div className={styles.identity}>
                    <div className={styles.name}>
                      {row.name} · {row.id}
                    </div>
                    {row.detail ? <div className={styles.meta}>{row.detail}</div> : null}
                  </div>
                  <div className={styles.chips}>
                    <span className={row.active ? `${styles.chip} ${styles.green}` : styles.chip}>{row.statusLabel}</span>
                    {row.reviewDue ? <span className={`${styles.chip} ${styles.amber}`}>Review due</span> : null}
                    <Link className={styles.open} href={candidateHref(workspace, row.id)}>
                      Open applicant
                    </Link>
                  </div>
                </article>
              ))}
              {page.totals.applicants > page.candidates.length ? (
                <ShowMore workspace={workspace} page={page} selection={employerOpen} group="applicants" next={page.candidates.length + 10} />
              ) : null}
            </section>
          ) : null}
        </div>
      ) : (
        <section className={styles.emptyCard} data-search-empty="start" role="status">
          <p>Start typing to search apprentices, employers, sites, managers, postcodes, or tutors.</p>
        </section>
      )}

      {employerOpen ? (
        <EmployerDetailDrawer
          employer={record?.employer ?? null}
          loadError={record?.loadError ?? null}
          requestedId={employerOpen.id}
          canWrite={access.canEditEmployers}
          placementWorkspace={workspace}
          closeHref={searchHref(location)}
          context="search"
        />
      ) : null}
    </div>
  );
}

function ShowMore({
  workspace,
  page,
  selection,
  group,
  next,
}: {
  workspace: SearchWorkspace;
  page: SearchDirectory;
  selection: SearchSelection | null;
  group: "learners" | "employers" | "applicants";
  next: number;
}) {
  const shown = {
    learners: page.learners.length,
    employers: page.employers.length,
    applicants: page.candidates.length,
  };
  shown[group] = next;
  return (
    <form action={`/${workspace}/search`} method="get">
      {page.query.trim() ? <input type="hidden" name="q" value={page.query.trim()} /> : null}
      {page.filter !== "all" ? <input type="hidden" name="filter" value={page.filter} /> : null}
      {selection ? <input type="hidden" name="open" value={selectionOpenValue(selection)} /> : null}
      <input type="hidden" name="learners" value={String(shown.learners)} />
      <input type="hidden" name="employers" value={String(shown.employers)} />
      <input type="hidden" name="applicants" value={String(shown.applicants)} />
      <button className={styles.more} type="submit">
        Show more
      </button>
    </form>
  );
}

function candidateHref(workspace: SearchWorkspace, id: string): string {
  const home = workspace === "staff" ? "administration" : workspace;
  return `/${home}/onboarding/candidates/${encodeURIComponent(id)}`;
}
