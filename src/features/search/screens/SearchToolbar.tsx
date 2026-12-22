"use client";

import { useEffect, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import {
  apprenticeStatusChoices,
  emptySearchCriteria,
  searchFilterApplicability,
  type SearchCriteria,
  type SearchOption,
} from "../domain/search-criteria";
import { searchHref, type SearchSelection, type SearchWorkspace } from "../domain/search-selection";
import { FilterSelect } from "./FilterSelect";
import styles from "./search.module.css";

export function searchFiltersAreActive(query: string, criteria: SearchCriteria): boolean {
  return Boolean(
    query.trim() ||
      criteria.status ||
      criteria.programmeId ||
      criteria.tutorId ||
      criteria.reviewDue ||
      criteria.concern,
  );
}

function stayOnPage(event: MouseEvent<HTMLAnchorElement>): boolean {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return false;
  event.preventDefault();
  return true;
}

export function SearchToolbar({
  workspace,
  query,
  criteria,
  programmes,
  tutors,
  selection,
  onQueryChange,
  onCriteriaChange,
  onClear,
}: {
  workspace: SearchWorkspace;
  query: string;
  criteria: SearchCriteria;
  programmes: SearchOption[];
  tutors: SearchOption[];
  selection: SearchSelection | null;
  onQueryChange: (query: string) => void;
  onCriteriaChange: (criteria: SearchCriteria) => void;
  onClear: () => void;
}) {
  const applies = searchFilterApplicability(criteria.recordType);
  const showFilters = applies.status || applies.programme || applies.tutor || applies.reviewDue || applies.concern;
  const canClear = searchFiltersAreActive(query, criteria);
  const [draft, setDraft] = useState(query);
  const lastQuery = useRef(query);

  useEffect(() => {
    if (query === lastQuery.current) return;
    setDraft((current) => {
      const typedPastUrl = current.trim() !== lastQuery.current.trim() && current.trim() !== query.trim();
      lastQuery.current = query;
      return typedPastUrl ? current : query;
    });
  }, [query]);

  function hrefFor(nextQuery: string, nextCriteria: SearchCriteria = criteria): string {
    return searchHref({
      workspace,
      query: nextQuery,
      criteria: nextCriteria,
      selection,
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onQueryChange(draft);
  }

  function onFilter(patch: Partial<SearchCriteria>) {
    onQueryChange(draft);
    onCriteriaChange({ ...criteria, ...patch });
  }

  const clearHref = searchHref({
    workspace,
    criteria: { ...emptySearchCriteria(), recordType: criteria.recordType },
    selection,
  });

  return (
    <form className={styles.toolbar} action={`/${workspace}/search`} method="get" onSubmit={onSubmit} data-search-toolbar="true">
      <label className={styles.searchField}>
        <span className={styles.searchIcon} aria-hidden="true">
          <SearchIcon />
        </span>
        <input
          name="q"
          value={draft}
          aria-label="Search apprentices, employers and applicants"
          placeholder="Search apprentices, employers and applicants"
          autoComplete="off"
          onChange={(event) => {
            const next = event.currentTarget.value;
            setDraft(next);
            onQueryChange(next);
          }}
        />
      </label>
      {criteria.recordType !== "all" ? <input type="hidden" name="type" value={criteria.recordType} /> : null}
      {criteria.reviewDue ? <input type="hidden" name="review" value="1" /> : null}
      {criteria.concern ? <input type="hidden" name="concern" value="1" /> : null}
      {selection ? <input type="hidden" name="open" value={`${selection.kind}:${selection.id}`} /> : null}

      {showFilters ? (
        <>
          {applies.status ? (
            <FilterSelect
              name="status"
              label="Status"
              value={criteria.status ?? ""}
              options={apprenticeStatusChoices().map((status) => ({ value: status.value, label: status.label }))}
              onChange={(status) => onFilter({ status: (status || null) as SearchCriteria["status"] })}
            />
          ) : null}
          {applies.programme ? (
            <FilterSelect
              name="programme"
              label="Programme"
              value={criteria.programmeId ?? ""}
              options={withCurrent(
                programmes.map((programme) => ({ value: programme.id, label: programme.name })),
                criteria.programmeId,
                "Selected programme",
              )}
              onChange={(programmeId) => onFilter({ programmeId: programmeId || null })}
            />
          ) : null}
          {applies.tutor ? (
            <FilterSelect
              name="tutor"
              label="Tutor"
              value={criteria.tutorId ?? ""}
              options={withCurrent(
                tutors.map((tutor) => ({ value: tutor.id, label: tutor.name })),
                criteria.tutorId,
                "Selected tutor",
              )}
              onChange={(tutorId) => onFilter({ tutorId: tutorId || null })}
            />
          ) : null}
          <span className={styles.filterDivider} aria-hidden="true" />
          {applies.reviewDue ? (
            <FilterToggle
              label="Review due"
              icon={<ClockIcon />}
              pressed={criteria.reviewDue}
              href={hrefFor(draft, { ...criteria, reviewDue: !criteria.reviewDue })}
              onToggle={() => onFilter({ reviewDue: !criteria.reviewDue })}
            />
          ) : null}
          {applies.concern ? (
            <FilterToggle
              label="Concern"
              icon={<FlagIcon />}
              pressed={criteria.concern}
              href={hrefFor(draft, { ...criteria, concern: !criteria.concern })}
              onToggle={() => onFilter({ concern: !criteria.concern })}
            />
          ) : null}
        </>
      ) : null}

      {canClear ? (
        <a
          className={styles.clearFilters}
          href={clearHref}
          data-clear-filters="true"
          onClick={(event) => {
            if (!stayOnPage(event)) return;
            onClear();
          }}
        >
          Clear
        </a>
      ) : null}
    </form>
  );
}

function FilterToggle({
  label,
  icon,
  pressed,
  href,
  onToggle,
}: {
  label: string;
  icon: ReactNode;
  pressed: boolean;
  href: string;
  onToggle: () => void;
}) {
  return (
    <a
      className={pressed ? `${styles.toggle} ${styles.toggleOn}` : styles.toggle}
      href={href}
      role="button"
      aria-pressed={pressed}
      data-filter-toggle={label}
      onClick={(event) => {
        if (!stayOnPage(event)) return;
        onToggle();
      }}
    >
      {icon}
      {label}
    </a>
  );
}

function withCurrent(
  options: { value: string; label: string }[],
  value: string | null,
  label: string,
): { value: string; label: string }[] {
  if (!value || options.some((option) => option.value === value)) return options;
  return [...options, { value, label }];
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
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
