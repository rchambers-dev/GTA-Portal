import Link from "next/link";
import type { ReactNode } from "react";
import { EmployerDetailDrawer } from "@/features/administration/screens/EmployerDetailDrawer";
import type { EmployerListItem } from "@/features/administration/domain/employer-record";
import { apprenticeLearnerPath } from "@/features/administration/domain/apprentice-tutor";
import type { SearchDirectory } from "../domain/search-directory";
import {
  activeSearchChips,
  apprenticeStatusChoices,
  criteriaForRecordType,
  criteriaWithoutChip,
  emptySearchCriteria,
  hasActiveSearchFilters,
  optionName,
  searchFilterApplicability,
  searchResultSummary,
  type SearchCriteria,
  type SearchFilterChipKey,
  type SearchRecordType,
} from "../domain/search-criteria";
import {
  searchHref,
  selectionOpenValue,
  type SearchPanelAccess,
  type SearchSelection,
  type SearchWorkspace,
} from "../domain/search-selection";
import { FilterSelect } from "./FilterSelect";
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
  const action = `/${workspace}/search`;
  const showResults = query.length > 0 || hasActiveSearchFilters(criteria);
  const employerOpen = showResults && selection?.kind === "employer" ? selection : null;
  const location = {
    workspace,
    query,
    criteria,
    shown: {
      learners: page.learners.length,
      employers: page.employers.length,
      applicants: page.candidates.length,
    },
  };
  const summary = searchResultSummary({
    query,
    criteria,
    programmes: page.programmes,
    tutors: page.tutors,
  });
  const chips = activeSearchChips(criteria, page.programmes, page.tutors);
  const applies = searchFilterApplicability(criteria.recordType);
  const filtersActive = hasActiveSearchFilters(criteria);
  const matchCount = page.learners.length + page.employers.length + page.candidates.length;

  function hrefFor(next: SearchSelection): string {
    return searchHref({ ...location, selection: next });
  }

  function hrefForCriteria(next: SearchCriteria): string {
    return searchHref({ workspace, query, criteria: next, selection: employerOpen });
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Search</h1>
      <p className={styles.lead}>
        All staff. Search by name, GTA ID, applicant ID, employer, site, manager, programme, tutor, or postcode.
        An apprentice opens on their page. An employer opens in a panel. Applicants still open in Onboarding.
      </p>
      <form className={styles.search} action={action} method="get">
        <span className={styles.searchIcon} aria-hidden="true">
          <SearchIcon />
        </span>
        <input
          name="q"
          defaultValue={query}
          aria-label="Search apprentices, employers and applicants"
          placeholder="Search apprentices, employers and applicants"
        />
        <CriteriaFields criteria={criteria} />
        {employerOpen ? <input type="hidden" name="open" value={selectionOpenValue(employerOpen)} /> : null}
        <button type="submit">Search</button>
      </form>

      <section className={styles.filterCard} data-search-filters="card">
        <div className={styles.filterRow}>
          <span className={styles.filterLabel}>Record type</span>
          <div className={styles.segmentGroup} role="group" aria-label="Record type">
            {RECORD_TYPES.map((item) => {
              const on = criteria.recordType === item.value;
              return (
                <Link
                  key={item.value}
                  href={hrefForCriteria(criteriaForRecordType(criteria, item.value))}
                  className={on ? `${styles.segment} ${styles.segmentOn}` : styles.segment}
                  aria-current={on ? "true" : undefined}
                  data-record-type={item.value}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
          {filtersActive ? (
            <Link className={styles.clearFilters} href={hrefForCriteria(emptySearchCriteria())} data-clear-filters="true">
              <ClearIcon />
              Clear filters
            </Link>
          ) : null}
        </div>
        <div className={styles.filterRow}>
          <span className={styles.filterLabel}>Filters</span>
          <FilterSelect
            action={action}
            name="status"
            label="Status"
            value={criteria.status ?? ""}
            disabled={!applies.status}
            options={[
              { value: "", label: "Status: Any status" },
              ...apprenticeStatusChoices().map((status) => ({
                value: status.value,
                label: `Status: ${status.label}`,
              })),
            ]}
            clearHref={criteria.status ? hrefForCriteria(criteriaWithoutChip(criteria, "status")) : null}
            hidden={queryFields(query, criteria, employerOpen, new Set(["status"]))}
          />
          <FilterSelect
            action={action}
            name="programme"
            label="Programme"
            value={criteria.programmeId ?? ""}
            disabled={!applies.programme}
            options={withCurrent(
              [
                { value: "", label: "Programme: All programmes" },
                ...page.programmes.map((programme) => ({
                  value: programme.id,
                  label: `Programme: ${programme.name}`,
                })),
              ],
              criteria.programmeId,
              `Programme: ${optionName(page.programmes, criteria.programmeId ?? "", "Selected programme")}`,
            )}
            clearHref={criteria.programmeId ? hrefForCriteria(criteriaWithoutChip(criteria, "programme")) : null}
            hidden={queryFields(query, criteria, employerOpen, new Set(["programme"]))}
          />
          <FilterSelect
            action={action}
            name="tutor"
            label="Tutor"
            value={criteria.tutorId ?? ""}
            disabled={!applies.tutor}
            options={withCurrent(
              [
                { value: "", label: "Tutor: All tutors" },
                ...page.tutors.map((tutor) => ({ value: tutor.id, label: `Tutor: ${tutor.name}` })),
              ],
              criteria.tutorId,
              `Tutor: ${optionName(page.tutors, criteria.tutorId ?? "", "Selected tutor")}`,
            )}
            clearHref={criteria.tutorId ? hrefForCriteria(criteriaWithoutChip(criteria, "tutor")) : null}
            hidden={queryFields(query, criteria, employerOpen, new Set(["tutor"]))}
          />
          <span className={styles.filterDivider} aria-hidden="true" />
          <FilterToggle
            label="Review due"
            icon={<ClockIcon />}
            pressed={criteria.reviewDue}
            enabled={applies.reviewDue}
            href={hrefForCriteria({ ...criteria, reviewDue: !criteria.reviewDue })}
          />
          <FilterToggle
            label="Concern"
            icon={<FlagIcon />}
            pressed={criteria.concern}
            enabled={applies.concern}
            href={hrefForCriteria({ ...criteria, concern: !criteria.concern })}
          />
        </div>
        {criteria.recordType === "employers" ? (
          <p className={styles.filterNote}>
            Status, programme, tutor, review due, and concern apply to apprentices and applicants, so they are left
            out for employers.
          </p>
        ) : null}
        {criteria.recordType === "applicants" ? (
          <p className={styles.filterNote}>
            Status, tutor, and concern apply to apprentices. Programme and review due still filter applicants.
          </p>
        ) : null}
      </section>

      {chips.length ? (
        <div className={styles.activeRow}>
          <span>Active filters:</span>
          {chips.map((chip) => (
            <Link
              key={chip.key}
              className={styles.activeChip}
              href={hrefForCriteria(criteriaWithoutChip(criteria, chip.key))}
              aria-label={`Remove ${chip.label} filter`}
              data-active-filter={chip.key}
            >
              {chip.label}
              <span aria-hidden="true">×</span>
            </Link>
          ))}
        </div>
      ) : null}
      {summary ? (
        <p className={styles.summary} data-search-summary="true">
          {summary.chunks.map((chunk, index) =>
            chunk.emphasis ? <strong key={`${chunk.text}-${index}`}>{chunk.text}</strong> : <span key={`${chunk.text}-${index}`}>{chunk.text}</span>,
          )}
        </p>
      ) : null}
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
          <p>{EMPTY_PROMPT}</p>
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

function FilterToggle({
  label,
  icon,
  pressed,
  enabled,
  href,
}: {
  label: string;
  icon: ReactNode;
  pressed: boolean;
  enabled: boolean;
  href: string;
}) {
  const className = pressed ? `${styles.toggle} ${styles.toggleOn}` : styles.toggle;
  if (!enabled) {
    return (
      <span className={`${className} ${styles.toggleDisabled}`} aria-disabled="true" title="Not used for this record type">
        {icon}
        {label}
      </span>
    );
  }
  return (
    <Link className={className} href={href} aria-pressed={pressed} data-filter-toggle={label}>
      {icon}
      {label}
    </Link>
  );
}

function CriteriaFields({ criteria, omit }: { criteria: SearchCriteria; omit?: SearchFilterChipKey }) {
  return (
    <>
      {criteria.recordType !== "all" && omit !== "type" ? (
        <input type="hidden" name="type" value={criteria.recordType} />
      ) : null}
      {criteria.status && omit !== "status" ? <input type="hidden" name="status" value={criteria.status} /> : null}
      {criteria.programmeId && omit !== "programme" ? (
        <input type="hidden" name="programme" value={criteria.programmeId} />
      ) : null}
      {criteria.tutorId && omit !== "tutor" ? <input type="hidden" name="tutor" value={criteria.tutorId} /> : null}
      {criteria.reviewDue && omit !== "review" ? <input type="hidden" name="review" value="1" /> : null}
      {criteria.concern && omit !== "concern" ? <input type="hidden" name="concern" value="1" /> : null}
    </>
  );
}

function queryFields(
  query: string,
  criteria: SearchCriteria,
  selection: SearchSelection | null,
  omit: ReadonlySet<string>,
): { name: string; value: string }[] {
  const fields: { name: string; value: string }[] = [];
  if (query && !omit.has("q")) fields.push({ name: "q", value: query });
  if (criteria.recordType !== "all" && !omit.has("type")) fields.push({ name: "type", value: criteria.recordType });
  if (criteria.status && !omit.has("status")) fields.push({ name: "status", value: criteria.status });
  if (criteria.programmeId && !omit.has("programme")) fields.push({ name: "programme", value: criteria.programmeId });
  if (criteria.tutorId && !omit.has("tutor")) fields.push({ name: "tutor", value: criteria.tutorId });
  if (criteria.reviewDue && !omit.has("review")) fields.push({ name: "review", value: "1" });
  if (criteria.concern && !omit.has("concern")) fields.push({ name: "concern", value: "1" });
  if (selection && !omit.has("open")) fields.push({ name: "open", value: selectionOpenValue(selection) });
  return fields;
}

function withCurrent(
  options: { value: string; label: string }[],
  value: string | null,
  label: string,
): { value: string; label: string }[] {
  if (!value || options.some((option) => option.value === value)) return options;
  return [...options, { value, label }];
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
    <form action={`/${workspace}/search`} method="get" data-show-more={group}>
      {page.query.trim() ? <input type="hidden" name="q" value={page.query.trim()} /> : null}
      <CriteriaFields criteria={page.criteria} />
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

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="11" cy="11" r="6.25" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M16 16.5 20 20.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
      <circle cx="12" cy="12" r="7.25" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 8v4.5l2.8 1.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function FlagIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
      <path d="M6 4.5v15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M6 5.5h11l-2.1 3.1L17 12H6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function ClearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
      <path d="M5 12a7 7 0 1 0 1.8-4.7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M5 4.8V9h4.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
