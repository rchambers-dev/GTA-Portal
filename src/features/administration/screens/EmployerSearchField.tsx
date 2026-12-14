"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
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
  const activeRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const choices = employers.map((employer) => ({ id: employer.employerId, name: employer.companyName }));
  const selected = choices.find((employer) => employer.id === value) ?? null;
  const shown = filterEmployers(choices, query ?? "");
  const text = query === null ? selected?.name ?? "" : query;
  const safeActive = shown.length === 0 ? 0 : Math.min(active, shown.length - 1);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery(null);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [safeActive, open, shown.length]);

  function pick(id: string) {
    onChange(id);
    setQuery(null);
    setOpen(false);
  }

  function clear() {
    onChange("");
    setQuery(null);
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (disabled) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      setActive((index) => employerHighlightIndex(index, shown.length, "down"));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      setActive((index) => employerHighlightIndex(index, shown.length, "up"));
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      const match = shown[safeActive];
      if (match) pick(match.id);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setQuery(null);
    }
  }

  return (
    <div className={fieldStyles.selectWrap} ref={rootRef}>
      <div className={styles.employerSearchRow}>
        <input
          className={styles.employerSearchInput}
          role="combobox"
          aria-label="Employer"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && shown[safeActive] ? `${listId}-${shown[safeActive].id}` : undefined}
          placeholder="Search employers…"
          value={text}
          disabled={disabled}
          autoComplete="off"
          onFocus={(event) => {
            if (disabled) return;
            event.currentTarget.select();
            setOpen(true);
            setActive(Math.max(0, shown.findIndex((item) => item.id === value)));
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        {value && !disabled ? (
          <button type="button" className={styles.employerSearchClear} aria-label="Clear employer" onClick={clear}>
            Clear
          </button>
        ) : null}
      </div>
      {open && !disabled ? (
        <ul id={listId} className={fieldStyles.selectMenu} role="listbox" aria-label="Employers">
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
                  {employer.name}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
