"use client";

import { useState } from "react";
import { recordUnbookedReviewAction, undoUnbookedReviewAction } from "./plan-actions";
import styles from "./plan.module.css";
import { Select } from "@/components/ui/Select";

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
    <span className={styles.completeBox}>
      <label>
        Date completed
        <input
          type="date"
          max={today}
          value={completedOn}
          aria-label={`Date completed for ${name}`}
          onChange={(event) => setCompletedOn(event.target.value)}
        />
      </label>
      <label>
        Method
        <Select aria-label={`Method for ${name}`} value={method} onChange={(event) => setMethod(event)}>
          <option value="in_person">In person</option>
          <option value="phone">Phone</option>
          <option value="teams">Teams</option>
        </Select>
      </label>
      <button type="button" className={styles.noteOn} disabled={pending || !completedOn} onClick={() => void save()}>
        {pending ? "Saving…" : "Save"}
      </button>
      <button type="button" className={styles.pill} disabled={pending} onClick={() => setOpen(false)}>
        Cancel
      </button>
      {error ? <em className={styles.statusError} role="alert">{error}</em> : null}
    </span>
  );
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
      {error ? <em className={styles.statusError} role="alert">{error}</em> : null}
    </span>
  );
}
