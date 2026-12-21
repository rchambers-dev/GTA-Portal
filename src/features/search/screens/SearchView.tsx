import Link from "next/link";
import type { ReactNode } from "react";
import { EmployerDetailDrawer } from "@/features/administration/screens/EmployerDetailDrawer";
import type { EmployerListItem } from "@/features/administration/domain/employer-record";
import { apprenticeLearnerPath } from "@/features/administration/domain/apprentice-tutor";
import type { SearchDirectory } from "../domain/search-directory";
import {
  criteriaForRecordType,
  hasActiveSearchFilters,
  type SearchCriteria,
  type SearchRecordType,
} from "../domain/search-criteria";
import {
  searchHref,
  type SearchPanelAccess,
  type SearchSelection,
  type SearchWorkspace,
} from "../domain/search-selection";
import { SearchToolbar } from "./SearchToolbar";
import styles from "./search.module.css";

const RECORD_TYPES: { value: SearchRecordType; label: string }[] = [
  { value: "all", label: "All" },
  { value: "apprentices", label: "Apprentices" },
  { value: "employers", label: "Employers" },
  { value: "applicants", label: "Applicants" },
];

const EMPTY_PROMPT =
  "Start typing or pick a filter to search apprentices, employers, sites, managers, postcodes, or tutors.";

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
  const criteria = page.criteria;
  const showResults = query.length > 0 || hasActiveSearchFilters(criteria);
  const employerOpen = showResults && selection?.kind === "employer" ? selection : null;
  const location = { workspace, query, criteria };
  const matchCount = page.learners.length + page.employers.length + page.candidates.length;
  const grouped = criteria.recordType === "all";

  function hrefFor(next: SearchSelection): string {
    return searchHref({ ...location, selection: next });
  }

  function hrefForCriteria(next: SearchCriteria): string {
    return searchHref({ workspace, query, criteria: next, selection: employerOpen });
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Search</h1>
        <div className={styles.tabs} role="group" aria-label="Record type">
          {RECORD_TYPES.map((item) => {
            const on = criteria.recordType === item.value;
            return (
              <Link
                key={item.value}
                href={hrefForCriteria(criteriaForRecordType(criteria, item.value))}
                className={on ? `${styles.tab} ${styles.tabOn}` : styles.tab}
                aria-current={on ? "true" : undefined}
                data-record-type={item.value}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>

      <section className={styles.panel} data-search-panel="directory">
        <SearchToolbar
          workspace={workspace}
          query={query}
          criteria={criteria}
          programmes={page.programmes}
          tutors={page.tutors}
          selection={employerOpen}
        />

        {page.loadError ? <p className={styles.hint}>{page.loadError}</p> : null}
        {selectionInvalid ? (
          <p className={styles.hint} data-search-panel="invalid">
            That link does not open a record. Choose an apprentice or an employer from the list.
          </p>
        ) : null}

        {showResults ? (
          <div className={`${styles.rscroll} rscroll`} id="search-results" data-search-layout="full">
            <div className={styles.subhead}>
              <span data-search-count="true">{directoryCountLabel(criteria, page, matchCount)}</span>
              <span className={styles.subheadHint}>Select a row to open</span>
            </div>
            {matchCount === 0 && !page.loadError ? (
              <p className={styles.empty} data-search-empty="matches" role="status">
                No matches.
              </p>
            ) : null}
            {page.learners.length ? (
              <section>
                {grouped ? (
                  <h2 className={styles.group} data-search-group="apprentices">
                    Apprentices · {page.learners.length}
                  </h2>
                ) : null}
                {page.learners.map((row) => (
                  <ResultRow
                    key={row.gtaId}
                    href={apprenticeLearnerPath(workspace, row.gtaId)}
                    name={row.name}
                    id={row.gtaId}
                    detail={row.detail}
                    result={`apprentice:${row.gtaId}`}
                  >
                    {row.inLearning ? (
                      <span className={`${styles.chip} ${styles.navy}`}>In learning</span>
                    ) : (
                      <span className={styles.chip}>{row.statusLabel}</span>
                    )}
                    {row.reviewDue ? <span className={`${styles.chip} ${styles.amber}`}>Review due</span> : null}
                    {row.concern ? <span className={`${styles.chip} ${styles.red}`}>Concern</span> : null}
                  </ResultRow>
                ))}
              </section>
            ) : null}
            {page.employers.length ? (
              <section>
                {grouped ? (
                  <h2 className={styles.group} data-search-group="employers">
                    Employers · {page.employers.length}
                  </h2>
                ) : null}
                {page.employers.map((row) => {
                  const open = employerOpen?.id === row.id;
                  return (
                    <ResultRow
                      key={row.id}
                      href={hrefFor({ kind: "employer", id: row.id })}
                      name={row.name}
                      id={row.id}
                      detail={row.detail}
                      result={`employer:${row.id}`}
                      current={open}
                    />
                  );
                })}
              </section>
            ) : null}
            {page.candidates.length ? (
              <section>
                {grouped ? (
                  <h2 className={styles.group} data-search-group="applicants">
                    Applicants · {page.candidates.length}
                  </h2>
                ) : null}
                {page.candidates.map((row) => (
                  <ResultRow
                    key={row.id}
                    href={candidateHref(workspace, row.id)}
                    name={row.name}
                    id={row.id}
                    detail={row.detail}
                    result={`applicant:${row.id}`}
                  >
                    <span className={row.active ? `${styles.chip} ${styles.green}` : styles.chip}>{row.statusLabel}</span>
                    {row.reviewDue ? <span className={`${styles.chip} ${styles.amber}`}>Review due</span> : null}
                  </ResultRow>
                ))}
              </section>
            ) : null}
          </div>
        ) : (
          <div className={`${styles.rscroll} rscroll`} data-search-empty="start" role="status">
            <p className={styles.empty}>{EMPTY_PROMPT}</p>
          </div>
        )}
      </section>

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

function ResultRow({
  href,
  name,
  id,
  detail,
  result,
  current,
  children,
}: {
  href: string;
  name: string;
  id: string;
  detail: string;
  result: string;
  current?: boolean;
  children?: ReactNode;
}) {
  return (
    <Link
      className={current ? `${styles.row} ${styles.rowOn}` : styles.row}
      href={href}
      aria-current={current ? "page" : undefined}
      data-search-result={result}
    >
      <div className={styles.identity}>
        <div className={styles.nameLine}>
          <span className={styles.name}>{name}</span>
          <span className={styles.sep} aria-hidden="true">
            ·
          </span>
          <span className={styles.id}>{id}</span>
        </div>
        {detail ? <div className={styles.meta}>{detail}</div> : null}
      </div>
      <div className={styles.aside}>
        {children}
        <span className={styles.chevron} aria-hidden="true">
          ›
        </span>
      </div>
    </Link>
  );
}

function directoryCountLabel(
  criteria: SearchCriteria,
  page: SearchDirectory,
  matchCount: number,
): string {
  if (criteria.recordType === "apprentices") {
    return `${page.totals.learners} ${page.totals.learners === 1 ? "apprentice" : "apprentices"} · A–Z`;
  }
  if (criteria.recordType === "employers") {
    return `${page.totals.employers} ${page.totals.employers === 1 ? "employer" : "employers"} · A–Z`;
  }
  if (criteria.recordType === "applicants") {
    return `${page.totals.applicants} ${page.totals.applicants === 1 ? "applicant" : "applicants"} · A–Z`;
  }
  return `${matchCount} ${matchCount === 1 ? "result" : "results"} · A–Z`;
}

function candidateHref(workspace: SearchWorkspace, id: string): string {
  const home = workspace === "staff" ? "administration" : workspace;
  return `/${home}/onboarding/candidates/${encodeURIComponent(id)}`;
}
