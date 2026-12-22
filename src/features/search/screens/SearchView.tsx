"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { EmployerDetailDrawer } from "@/features/administration/screens/EmployerDetailDrawer";
import type { EmployerListItem } from "@/features/administration/domain/employer-record";
import { apprenticeLearnerPath } from "@/features/administration/domain/apprentice-tutor";
import {
  filterSearchDirectory,
  type SearchDirectory,
  type SearchDirectoryCorpus,
} from "../domain/search-directory";
import {
  criteriaForRecordType,
  emptySearchCriteria,
  hasActiveSearchFilters,
  type SearchCriteria,
  type SearchRecordType,
} from "../domain/search-criteria";
import {
  apprenticeSearchRedirect,
  parseSearchLocation,
  searchHref,
  writeSearchUrl,
  type SearchPanelAccess,
  type SearchSelection,
  type SearchWorkspace,
} from "../domain/search-selection";
import { loadSearchEmployerAction } from "./search-actions";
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

const SEARCH_URL_DEBOUNCE_MS = 220;

type EmployerRecord = { employer: EmployerListItem | null; loadError: string | null };

function stayOnPage(event: MouseEvent<HTMLAnchorElement>): boolean {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return false;
  event.preventDefault();
  return true;
}

export function SearchView({
  workspace,
  corpus,
  initialQuery,
  initialCriteria,
  initialSelection,
  selectionInvalid,
  initialRecord,
  access,
  loadEmployer = loadSearchEmployerAction,
}: {
  workspace: SearchWorkspace;
  corpus: SearchDirectoryCorpus;
  initialQuery: string;
  initialCriteria: SearchCriteria;
  initialSelection: SearchSelection | null;
  selectionInvalid: boolean;
  initialRecord: EmployerRecord | null;
  access: SearchPanelAccess;
  loadEmployer?: (employerId: string) => Promise<EmployerRecord>;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [criteria, setCriteria] = useState(initialCriteria);
  const [selection, setSelection] = useState(initialSelection);
  const [invalid, setInvalid] = useState(selectionInvalid);
  const [record, setRecord] = useState(initialRecord);
  const loadSeq = useRef(0);
  const skipQueryUrl = useRef(true);
  const latest = useRef({ query, criteria, selection });
  const loadEmployerRef = useRef(loadEmployer);

  const page = useMemo(() => filterSearchDirectory(corpus, query, criteria), [corpus, query, criteria]);
  const showResults = query.trim().length > 0 || hasActiveSearchFilters(criteria);
  const employerOpen = showResults && selection?.kind === "employer" ? selection : null;
  const location = { workspace, query: query.trim(), criteria };
  const matchCount = page.learners.length + page.employers.length + page.candidates.length;
  const grouped = criteria.recordType === "all";

  function hrefFor(next: SearchSelection): string {
    return searchHref({ ...location, selection: next });
  }

  function hrefForCriteria(next: SearchCriteria): string {
    return searchHref({ workspace, query: query.trim(), criteria: next, selection: employerOpen });
  }

  function syncUrl(
    next: { query?: string; criteria?: SearchCriteria; selection?: SearchSelection | null },
    mode: "replace" | "push" = "replace",
  ) {
    const current = latest.current;
    writeSearchUrl(
      searchHref({
        workspace,
        query: (next.query ?? current.query).trim(),
        criteria: next.criteria ?? current.criteria,
        selection: next.selection === undefined ? current.selection : next.selection,
      }),
      mode,
    );
  }

  async function fetchEmployer(id: string) {
    const seq = ++loadSeq.current;
    setRecord(null);
    const next = await loadEmployerRef.current(id);
    if (seq !== loadSeq.current) return;
    setRecord(next);
  }

  function applyQuery(next: string) {
    setQuery(next);
    latest.current = { ...latest.current, query: next };
  }

  function applyCriteria(next: SearchCriteria) {
    setCriteria(next);
    latest.current = { ...latest.current, criteria: next };
    syncUrl({ criteria: next }, "replace");
  }

  function applyClear() {
    const nextCriteria = { ...emptySearchCriteria(), recordType: criteria.recordType };
    setQuery("");
    setCriteria(nextCriteria);
    latest.current = { ...latest.current, query: "", criteria: nextCriteria };
    syncUrl({ query: "", criteria: nextCriteria }, "replace");
  }

  function openEmployer(id: string) {
    const next = { kind: "employer" as const, id };
    setSelection(next);
    setInvalid(false);
    latest.current = { ...latest.current, selection: next };
    syncUrl({ selection: next }, "push");
    void fetchEmployer(id);
  }

  function closeEmployer() {
    loadSeq.current += 1;
    setSelection(null);
    setRecord(null);
    latest.current = { ...latest.current, selection: null };
    syncUrl({ selection: null }, "push");
  }

  useEffect(() => {
    latest.current = { query, criteria, selection };
    loadEmployerRef.current = loadEmployer;
  }, [query, criteria, selection, loadEmployer]);

  useEffect(() => {
    if (skipQueryUrl.current) {
      skipQueryUrl.current = false;
      return;
    }
    const handle = window.setTimeout(() => {
      syncUrl({ query }, "replace");
    }, SEARCH_URL_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
    // URL writes for filters and the employer panel happen immediately in their handlers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  useEffect(() => {
    function onPopState() {
      const parsed = parseSearchLocation(window.location.search);
      const apprenticeTarget = parsed.selection.ok
        ? apprenticeSearchRedirect(workspace, parsed.selection.selection)
        : null;
      if (apprenticeTarget) {
        window.location.assign(apprenticeTarget);
        return;
      }
      const nextSelection =
        parsed.selection.ok && parsed.selection.selection?.kind === "employer" ? parsed.selection.selection : null;
      setQuery(parsed.query);
      setCriteria(parsed.criteria);
      setInvalid(!parsed.selection.ok);
      setSelection(nextSelection);
      latest.current = { query: parsed.query, criteria: parsed.criteria, selection: nextSelection };
      if (nextSelection) void fetchEmployer(nextSelection.id);
      else {
        loadSeq.current += 1;
        setRecord(null);
      }
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [workspace]);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Search</h1>
        <div className={styles.tabs} role="group" aria-label="Record type">
          {RECORD_TYPES.map((item) => {
            const on = criteria.recordType === item.value;
            return (
              <a
                key={item.value}
                href={hrefForCriteria(criteriaForRecordType(criteria, item.value))}
                className={on ? `${styles.tab} ${styles.tabOn}` : styles.tab}
                aria-current={on ? "true" : undefined}
                data-record-type={item.value}
                onClick={(event) => {
                  if (!stayOnPage(event)) return;
                  applyCriteria(criteriaForRecordType(criteria, item.value));
                }}
              >
                {item.label}
              </a>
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
          onQueryChange={applyQuery}
          onCriteriaChange={applyCriteria}
          onClear={applyClear}
        />

        {page.loadError ? <p className={styles.hint}>{page.loadError}</p> : null}
        {invalid ? (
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
                      onOpen={(event) => {
                        if (!stayOnPage(event)) return;
                        openEmployer(row.id);
                      }}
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

      {employerOpen && record ? (
        <EmployerDetailDrawer
          employer={record.employer}
          loadError={record.loadError}
          requestedId={employerOpen.id}
          canWrite={access.canEditEmployers}
          placementWorkspace={workspace}
          onClose={closeEmployer}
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
  onOpen,
  children,
}: {
  href: string;
  name: string;
  id: string;
  detail: string;
  result: string;
  current?: boolean;
  onOpen?: (event: MouseEvent<HTMLAnchorElement>) => void;
  children?: ReactNode;
}) {
  const className = current ? `${styles.row} ${styles.rowOn}` : styles.row;
  const body = (
    <>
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
    </>
  );
  if (onOpen) {
    return (
      <a
        className={className}
        href={href}
        aria-current={current ? "page" : undefined}
        data-search-result={result}
        onClick={onOpen}
      >
        {body}
      </a>
    );
  }
  return (
    <Link
      className={className}
      href={href}
      aria-current={current ? "page" : undefined}
      data-search-result={result}
    >
      {body}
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
