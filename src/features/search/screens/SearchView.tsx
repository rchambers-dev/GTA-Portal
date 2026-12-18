import Link from "next/link";
import type { EmployerListItem } from "@/features/administration/domain/employer-record";
import type { SearchDirectory, SearchFilter } from "../domain/search-directory";
import {
  searchHref,
  selectionOpenValue,
  type SearchPanelAccess,
  type SearchSelection,
  type SearchWorkspace,
} from "../domain/search-selection";
import type { SearchRecord } from "../domain/search-record";
import { SearchApprenticePanel } from "./SearchApprenticePanel";
import { SearchDetailFrame } from "./SearchDetailFrame";
import { SearchEmployerPanel } from "./SearchEmployerPanel";
import styles from "./search.module.css";

const FILTERS: { value: SearchFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "in_learning", label: "In learning" },
  { value: "review_due", label: "Review due" },
  { value: "concern", label: "Concern" },
];

function hint(filter: SearchFilter, query: string): string {
  if (!query.trim() && filter === "all") {
    return "Showing learners and employers. Type a name, GTA ID, applicant ID, employer, site, manager, programme, tutor, or postcode to narrow the list.";
  }
  if (filter === "in_learning") return "In learning is on, so only learners who are in learning are listed. Employers and applicants still appear.";
  if (filter === "review_due") return "Showing learners and applicants with a review due.";
  if (filter === "concern") return "Showing learners with an open concern.";
  return "In learning is off, so people who have left or not started still appear.";
}

function shownFrom(page: SearchDirectory) {
  return {
    learners: page.learners.length,
    employers: page.employers.length,
    applicants: page.candidates.length,
  };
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
  record: SearchRecord | null;
  access: SearchPanelAccess;
}) {
  const query = page.query.trim();
  const selected = page.filter;
  const shown = shownFrom(page);
  const action = `/${workspace}/search`;
  const location = { workspace, query, filter: selected, shown };

  function hrefFor(next: SearchSelection): string {
    return searchHref({ ...location, selection: next });
  }

  const placementHrefs = placementHrefMap(record, hrefFor);

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Search</h1>
      <p className={styles.lead}>
        All staff. One box searches everyone: name, GTA ID, applicant ID, employer, site, manager, programme, tutor, or postcode.
        Open a learner or an employer here. Applicants still open on their own page in Onboarding.
      </p>
      <form className={styles.search} action={action} method="get">
        <input
          name="q"
          defaultValue={query}
          aria-label="Search learners, employers and applicants"
          placeholder="Search learners, employers and applicants"
        />
        {selected !== "all" ? <input type="hidden" name="filter" value={selected} /> : null}
        {selection ? <input type="hidden" name="open" value={selectionOpenValue(selection)} /> : null}
        <button type="submit">Search</button>
      </form>
      <div className={styles.filters}>
        {FILTERS.map((item) => (
          <form key={item.value} action={action} method="get">
            {query ? <input type="hidden" name="q" value={query} /> : null}
            {selection ? <input type="hidden" name="open" value={selectionOpenValue(selection)} /> : null}
            <button type="submit" name="filter" value={item.value} className={selected === item.value ? styles.on : undefined}>
              {item.label}
            </button>
          </form>
        ))}
      </div>
      <p className={styles.hint}>{hint(selected, query)}</p>
      {page.loadError ? <p className={styles.hint}>{page.loadError}</p> : null}
      {query && !page.loadError && page.learners.length + page.employers.length + page.candidates.length === 0 ? (
        <p className={styles.hint}>No matches.</p>
      ) : null}

      <div className={styles.split}>
        <div className={styles.results} id="search-results">
          {page.learners.length ? (
            <section>
              <h2 className={styles.group}>Learners · {page.learners.length}{page.totals.learners > page.learners.length ? ` of ${page.totals.learners}` : ""}</h2>
              {page.learners.map((row) => {
                const open = selection?.kind === "apprentice" && selection.id === row.gtaId;
                const href = hrefFor({ kind: "apprentice", id: row.gtaId });
                return (
                  <article key={row.gtaId} className={open ? `${styles.card} ${styles.cardOn}` : styles.card} data-search-result={`apprentice:${row.gtaId}`}>
                    <div>
                      <Link className={styles.nameLink} href={href} aria-current={open ? "page" : undefined}>
                        <span className={styles.name}>{row.name} · {row.gtaId}</span>
                      </Link>
                      {row.detail ? <div className={styles.meta}>{row.detail}</div> : null}
                    </div>
                    <div className={styles.chips}>
                      {row.inLearning ? <span className={`${styles.chip} ${styles.navy}`}>In learning</span> : <span className={styles.chip}>{row.statusLabel}</span>}
                      {row.reviewDue ? <span className={`${styles.chip} ${styles.amber}`}>Review due</span> : null}
                      {row.concern ? <span className={`${styles.chip} ${styles.red}`}>Concern</span> : null}
                      <Link className={styles.open} href={href}>Open</Link>
                    </div>
                  </article>
                );
              })}
              {page.totals.learners > page.learners.length ? (
                <ShowMore workspace={workspace} page={page} selection={selection} group="learners" next={page.learners.length + 10} />
              ) : null}
            </section>
          ) : null}
          {page.employers.length ? (
            <section>
              <h2 className={styles.group}>Employers · {page.employers.length}{page.totals.employers > page.employers.length ? ` of ${page.totals.employers}` : ""}</h2>
              {page.employers.map((row) => {
                const open = selection?.kind === "employer" && selection.id === row.id;
                const href = hrefFor({ kind: "employer", id: row.id });
                return (
                  <article key={row.id} className={open ? `${styles.card} ${styles.cardOn}` : styles.card} data-search-result={`employer:${row.id}`}>
                    <div>
                      <Link className={styles.nameLink} href={href} aria-current={open ? "page" : undefined}>
                        <span className={styles.name}>{row.name}</span>
                      </Link>
                      {row.detail ? <div className={styles.meta}>{row.detail}</div> : null}
                    </div>
                    <div className={styles.chips}>
                      <Link className={styles.open} href={href}>Open</Link>
                    </div>
                  </article>
                );
              })}
              {page.totals.employers > page.employers.length ? (
                <ShowMore workspace={workspace} page={page} selection={selection} group="employers" next={page.employers.length + 10} />
              ) : null}
            </section>
          ) : null}
          {page.candidates.length ? (
            <section>
              <h2 className={styles.group}>Applicants · {page.candidates.length}{page.totals.applicants > page.candidates.length ? ` of ${page.totals.applicants}` : ""}</h2>
              {page.candidates.map((row) => (
                <article key={row.id} className={styles.card} data-search-result={`applicant:${row.id}`}>
                  <div>
                    <div className={styles.name}>{row.name} · {row.id}</div>
                    {row.detail ? <div className={styles.meta}>{row.detail}</div> : null}
                  </div>
                  <div className={styles.chips}>
                    <span className={row.active ? `${styles.chip} ${styles.green}` : styles.chip}>{row.statusLabel}</span>
                    {row.reviewDue ? <span className={`${styles.chip} ${styles.amber}`}>Review due</span> : null}
                    <Link className={styles.open} href={candidateHref(workspace, row.id)}>Open applicant</Link>
                  </div>
                </article>
              ))}
              {page.totals.applicants > page.candidates.length ? (
                <ShowMore workspace={workspace} page={page} selection={selection} group="applicants" next={page.candidates.length + 10} />
              ) : null}
            </section>
          ) : null}
        </div>

        <SearchDetailFrame selectionKey={selection ? selectionOpenValue(selection) : ""}>
          {selection ? (
            <Link className={styles.back} href={searchHref(location)} data-search-back="true">
              Back to results
            </Link>
          ) : null}
          <RecordPanel
            selection={selection}
            selectionInvalid={selectionInvalid}
            record={record}
            access={access}
            placementHrefs={placementHrefs}
            employerHref={
              record?.kind === "apprentice" && record.page.currentEmployment?.employerId
                ? hrefFor({ kind: "employer", id: record.page.currentEmployment.employerId })
                : null
            }
          />
        </SearchDetailFrame>
      </div>
    </div>
  );
}

function placementHrefMap(
  record: SearchRecord | null,
  hrefFor: (selection: SearchSelection) => string,
): Record<string, string> {
  if (record?.kind !== "employer" || !record.employer) return {};
  const hrefs: Record<string, string> = {};
  for (const placement of [...record.employer.placements, ...record.employer.pastPlacements]) {
    hrefs[placement.gtaId] = hrefFor({ kind: "apprentice", id: placement.gtaId });
  }
  return hrefs;
}

function RecordPanel({
  selection,
  selectionInvalid,
  record,
  access,
  placementHrefs,
  employerHref,
}: {
  selection: SearchSelection | null;
  selectionInvalid: boolean;
  record: SearchRecord | null;
  access: SearchPanelAccess;
  placementHrefs: Record<string, string>;
  employerHref: string | null;
}) {
  if (selectionInvalid) {
    return (
      <div className={styles.recordCard} data-search-panel="invalid">
        <p className={styles.hint}>That link does not open a record. Choose a learner or an employer from the list.</p>
      </div>
    );
  }
  if (!selection || !record) {
    return (
      <div className={styles.recordCard} data-search-panel="empty">
        <p className={styles.kicker}>Record</p>
        <h2 className={styles.recordTitle}>Nothing open</h2>
        <p className={styles.hint}>
          Choose a learner or an employer. The record stays on this page. Applicants open in Onboarding.
        </p>
      </div>
    );
  }
  if (record.kind === "employer") {
    return (
      <EmployerRecord
        employer={record.employer}
        loadError={record.loadError}
        requestedId={selection.kind === "employer" ? selection.id : ""}
        canWrite={access.canEditEmployers}
        placementHrefs={placementHrefs}
      />
    );
  }
  return (
    <SearchApprenticePanel
      key={record.page.apprentice?.gtaId ?? record.page.requestedId}
      page={record.page}
      programme={record.programme}
      canEdit={access.canEditApprentice}
      canAssignTutor={access.canAssignTutor}
      employerHref={employerHref}
    />
  );
}

function EmployerRecord({
  employer,
  loadError,
  requestedId,
  canWrite,
  placementHrefs,
}: {
  employer: EmployerListItem | null;
  loadError: string | null;
  requestedId: string;
  canWrite: boolean;
  placementHrefs: Record<string, string>;
}) {
  if (!employer) {
    return (
      <div className={styles.recordCard} data-search-panel="missing">
        <p className={styles.warn} role="alert">
          {loadError ?? `No employer has the ID ${requestedId}.`}
        </p>
      </div>
    );
  }
  return (
    <div data-search-panel="employer" data-search-employer={employer.employerId}>
      {loadError ? (
        <p className={styles.warn} role="alert">
          {loadError}
        </p>
      ) : null}
      {canWrite ? null : (
        <p className={styles.hint} role="status">
          You can view this employer. Only Administrator and Management can change it.
        </p>
      )}
      <header className={styles.recordHead}>
        <p className={styles.kicker}>Employer</p>
        <h2 className={styles.recordTitle}>{employer.companyName}</h2>
        <p className={styles.meta}>{employer.employerId}</p>
      </header>
      <SearchEmployerPanel
        key={employer.employerId}
        employer={employer}
        canWrite={canWrite}
        placementHrefs={placementHrefs}
      />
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
      <button className={styles.more} type="submit">Show more</button>
    </form>
  );
}

function candidateHref(workspace: SearchWorkspace, id: string): string {
  const home = workspace === "staff" ? "administration" : workspace;
  return `/${home}/onboarding/candidates/${encodeURIComponent(id)}`;
}
