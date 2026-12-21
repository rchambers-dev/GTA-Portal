"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";
import fieldStyles from "@/components/ui/Field.module.css";
import { filterEmployers, employerHighlightIndex } from "../domain/employer-search";
import styles from "./admin-pages.module.css";

export function EmployerSearchField({
  employers,
  value,
  disabled,
  onChange,
}: {
  employers: { employerId: string; companyName: string }[];
  value: string;
  disabled?: boolean;
  onChange: (employerId: string) => void;
}) {
  const listId = useId().replace(/:/g, "");
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const choices = employers.map((employer) => ({ id: employer.employerId, name: employer.companyName }));
  const selected = choices.find((employer) => employer.id === value) ?? null;
  const shown = filterEmployers(choices, open ? query : "");
  const safeActive = shown.length === 0 ? 0 : Math.min(active, shown.length - 1);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) close();
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [safeActive, open, shown.length]);

  function close() {
    setOpen(false);
    setQuery("");
  }

  function openList() {
    if (disabled) return;
    setQuery("");
    setActive(Math.max(0, choices.findIndex((item) => item.id === value)));
    setOpen(true);
  }

  function pick(id: string) {
    onChange(id);
    close();
  }

  function clear() {
    onChange("");
    setQuery("");
    setActive(0);
    searchRef.current?.focus();
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => employerHighlightIndex(index, shown.length, "down"));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => employerHighlightIndex(index, shown.length, "up"));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const match = shown[safeActive];
      if (match) pick(match.id);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openList();
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }

  return (
    <div className={fieldStyles.selectWrap} ref={rootRef}>
      <button
        type="button"
        className={cn(fieldStyles.control, fieldStyles.selectTrigger)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label="Employer"
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onTriggerKeyDown}
      >
        <span className={fieldStyles.selectValue}>{selected?.name ?? "Choose an employer"}</span>
        <span className={fieldStyles.selectChevron} aria-hidden />
      </button>
      {open && !disabled ? (
        <div className={styles.employerSearchPanel}>
          <input
            ref={searchRef}
            className={styles.employerSearchInput}
            role="combobox"
            aria-label="Search employers"
            aria-expanded
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={shown[safeActive] ? `${listId}-${shown[safeActive].id}` : undefined}
            placeholder="Search employers…"
            value={query}
            autoComplete="off"
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onSearchKeyDown}
          />
          {value ? (
            <button type="button" className={styles.employerSearchClear} aria-label="Clear employer" onClick={clear}>
              Clear
            </button>
          ) : null}
          <ul id={listId} className={styles.employerSearchList} role="listbox" aria-label="Employers">
            {shown.length === 0 ? (
              <li className={styles.employerSearchEmpty} role="presentation">
                No employers match
              </li>
            ) : (
              shown.map((employer, index) => (
                <li key={employer.id} role="presentation">
                  <button
                    ref={index === safeActive ? activeRef : undefined}
                    id={`${listId}-${employer.id}`}
                    type="button"
                    role="option"
                    className={fieldStyles.selectOption}
                    aria-selected={employer.id === value}
                    data-selected={employer.id === value ? "true" : undefined}
                    data-active={index === safeActive ? "true" : undefined}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => pick(employer.id)}
                  >
                    <span className={fieldStyles.selectOptionLabel}>{employer.name}</span>
                    {employer.id === value ? (
                      <span className={fieldStyles.selectTick} aria-hidden>
                        <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
                          <path
                            d="M3.2 8.2 6.4 11.3 12.8 4.6"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    ) : null}
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
