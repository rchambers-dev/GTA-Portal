"use client";

import { useId, useMemo, useState } from "react";
import admin from "@/features/administration/screens/admin-pages.module.css";
import fieldStyles from "@/components/ui/Field.module.css";
import { FormField } from "@/components/ui/FormField";
import { Select } from "@/components/ui/Select";
import { recordUnbookedReviewAction, undoUnbookedReviewAction } from "./plan-actions";
import styles from "./plan.module.css";

const METHODS = [
  { value: "in_person", label: "In person" },
  { value: "phone", label: "Phone" },
  { value: "teams", label: "Teams" },
];

export function MarkCompletedControl({
  gtaId,
  name,
  today,
  closedDays = [],
  onDone,
}: {
  gtaId: string;
  name: string;
  today: string;
  closedDays?: { date: string; name: string }[];
  onDone: (message: string) => void;
}) {
  const dateId = useId();
  const methodId = useId();
  const [open, setOpen] = useState(false);
  const [completedOn, setCompletedOn] = useState(today);
  const [method, setMethod] = useState("in_person");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const closed = closedDays.find((day) => day.date === completedOn);

  async function save() {
    setError("");
    if (completedOn > today) {
      setError("The completed date cannot be in the future.");
      return;
    }
    if (closed) {
      setError(`${closed.name} is a closed day.`);
      return;
    }
    setPending(true);
    const result = await recordUnbookedReviewAction({ gtaId, name, completedOn, method });
    setPending(false);
    if (!result.ok) {
      setError(result.formError);
      return;
    }
    setOpen(false);
    onDone(result.message);
  }

  if (!open) {
    return (
      <button type="button" className={styles.pill} onClick={() => setOpen(true)}>
        Mark completed
      </button>
    );
  }
  return (
    <div className={styles.completeForm}>
      <FormField label="Date completed" htmlFor={dateId}>
        <CompletedDateField
          id={dateId}
          name={name}
          value={completedOn}
          today={today}
          disabled={pending}
          onChange={setCompletedOn}
        />
      </FormField>
      <FormField label="Method" htmlFor={methodId}>
        <Select
          id={methodId}
          aria-label={`Method for ${name}`}
          value={method}
          disabled={pending}
          options={METHODS}
          onChange={setMethod}
        />
      </FormField>
      <div className={styles.completeActions}>
        <button
          type="button"
          className={`${admin.primaryBtn} ${admin.compactBtn}`}
          disabled={pending || !completedOn}
          onClick={() => void save()}
        >
          {pending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          className={`${admin.secondaryBtn} ${admin.compactBtn}`}
          disabled={pending}
          onClick={() => setOpen(false)}
        >
          Cancel
        </button>
      </div>
      {error ? (
        <p className={styles.statusError} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function CompletedDateField({
  id,
  name,
  value,
  today,
  disabled,
  onChange,
}: {
  id: string;
  name: string;
  value: string;
  today: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(value.slice(0, 7) || today.slice(0, 7));
  const cells = useMemo(() => monthCells(month), [month]);

  function choose(day: string) {
    if (day > today) return;
    onChange(day);
    setMonth(day.slice(0, 7));
    setOpen(false);
  }

  return (
    <div className={styles.dateField}>
      <button
        type="button"
        id={id}
        className={`${fieldStyles.control} ${styles.dateTrigger}`}
        aria-label={`Date completed for ${name}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        {formatCompletedDate(value)}
      </button>
      {open && !disabled ? (
        <div className={styles.dateMenu} role="dialog" aria-label={`Choose the completed date for ${name}`}>
          <div className={styles.dateHead}>
            <button type="button" className={styles.dateNav} aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>
              ‹
            </button>
            <strong>{monthTitle(month)}</strong>
            <button type="button" className={styles.dateNav} aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}>
              ›
            </button>
          </div>
          <div className={styles.dateGrid}>
            {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((day) => (
              <span key={day} className={styles.dateDow}>
                {day}
              </span>
            ))}
            {Array.from({ length: cells.lead }, (_, index) => (
              <span key={`empty-${index}`} />
            ))}
            {cells.days.map((day) => (
              <button
                key={day}
                type="button"
                className={`${styles.dateCell} ${day === value ? styles.dateSelected : ""} ${day === today ? styles.dateToday : ""}`}
                disabled={day > today}
                aria-pressed={day === value}
                onClick={() => choose(day)}
              >
                {Number(day.slice(-2))}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function formatCompletedDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "Choose a date";
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function monthTitle(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) return "";
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  );
}

function shiftMonth(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthCells(monthKey: string): { lead: number; days: string[] } {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) return { lead: 0, days: [] };
  const first = new Date(Date.UTC(year, month - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days = Array.from({ length: last }, (_, index) => {
    const day = index + 1;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  });
  return { lead, days };
}

export function UndoCompletedButton({ reviewId, onDone }: { reviewId: string; onDone: (message: string) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return (
    <span className={styles.completeBox}>
      <button
        type="button"
        className={styles.pill}
        disabled={pending}
        onClick={() => {
          setPending(true);
          setError("");
          void undoUnbookedReviewAction({ reviewId }).then((result) => {
            setPending(false);
            if (!result.ok) {
              setError(result.formError);
              return;
            }
            onDone(result.message);
          });
        }}
      >
        {pending ? "Undoing…" : "Undo"}
      </button>
      {error ? (
        <em className={styles.statusError} role="alert">
          {error}
        </em>
      ) : null}
    </span>
  );
}
