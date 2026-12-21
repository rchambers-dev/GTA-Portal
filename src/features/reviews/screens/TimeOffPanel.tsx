"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ReviewerTimeOff, TimeOffInput, TimeOffKind } from "../domain/reviewer-time-off";
import { timeOffSummary, validateTimeOff } from "../domain/reviewer-time-off";
import { deleteReviewerTimeOffAction, saveReviewerTimeOffAction } from "./plan-actions";
import styles from "./plan.module.css";
import { Select } from "@/components/ui/Select";

const EMPTY: TimeOffInput = {
  kind: "part_days",
  startsOn: "",
  endsOn: "",
  awayFrom: "17:00",
  backAt: "09:00",
  partEdge: "finish",
  partTime: "12:30",
  note: "",
};

function formFromEntry(entry: ReviewerTimeOff): TimeOffInput {
  return {
    kind: entry.kind,
    startsOn: entry.startsOn,
    endsOn: entry.endsOn,
    awayFrom: entry.awayFrom || "17:00",
    backAt: entry.backAt || "09:00",
    partEdge: entry.workFrom ? "start" : "finish",
    partTime: entry.workFrom || entry.workUntil || "12:30",
    note: entry.note || "",
  };
}

export function TimeOffPanel({
  today,
  viewerId,
  entries,
  canWrite,
}: {
  today: string;
  viewerId: string;
  entries: ReviewerTimeOff[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const mine = entries.filter((entry) => entry.reviewerId === viewerId);
  const upcoming = mine.filter((entry) => entry.endsOn >= today);
  const past = mine.filter((entry) => entry.endsOn < today);
  const [form, setForm] = useState<TimeOffInput>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showPast, setShowPast] = useState(false);

  function set<K extends keyof TimeOffInput>(key: K, value: TimeOffInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function save() {
    const parsed = validateTimeOff(form);
    if (!parsed.ok) {
      setMessage(parsed.message);
      return;
    }
    setSaving(true);
    const result = await saveReviewerTimeOffAction({ ...form, id: editing || undefined });
    setSaving(false);
    if (!result.ok) {
      setMessage(result.formError || "That time off could not be saved.");
      return;
    }
    setMessage(null);
    setEditing(null);
    setForm(EMPTY);
    router.refresh();
  }

  async function remove(id: string) {
    setSaving(true);
    const result = await deleteReviewerTimeOffAction(id);
    setSaving(false);
    if (!result.ok) {
      setMessage(result.formError || "That time off could not be deleted.");
      return;
    }
    if (editing === id) {
      setEditing(null);
      setForm(EMPTY);
    }
    router.refresh();
  }

  return (
    <section className={styles.timeOff} aria-label="Time off">
      <h2>Time off</h2>
      <p className={styles.meta}>
        The Plan only books visits while you are at work. A half day finishes or starts at the time you set. Holiday can start and end in the middle of a day.
      </p>
      {message ? <p role="alert">{message}</p> : null}
      {upcoming.length === 0 ? <p className={styles.meta}>No upcoming time off.</p> : null}
      <ul className={styles.timeOffList}>
        {upcoming.map((entry) => (
          <li key={entry.id}>
            <div>
              <strong>{entry.kind === "away" ? "Away" : "Part days"}</strong>
              <span>{timeOffSummary(entry)}</span>
              {entry.note ? <span>{entry.note}</span> : null}
            </div>
            {canWrite ? (
              <div className={styles.timeOffActions}>
                <button type="button" onClick={() => { setEditing(entry.id); setForm(formFromEntry(entry)); setMessage(null); }}>Edit</button>
                <button type="button" onClick={() => void remove(entry.id)} disabled={saving}>Delete</button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {past.length ? (
        <button type="button" className={styles.timeOffPastToggle} onClick={() => setShowPast((current) => !current)}>
          {showPast ? "Hide past time off" : `Past time off (${past.length})`}
        </button>
      ) : null}
      {showPast ? (
        <ul className={styles.timeOffList}>
          {past.map((entry) => (
            <li key={entry.id}>
              <div>
                <strong>{entry.kind === "away" ? "Away" : "Part days"}</strong>
                <span>{timeOffSummary(entry)}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {canWrite ? (
        <form
          className={styles.timeOffForm}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label>
            Kind
            <Select value={form.kind} onChange={(event) => set("kind", event as TimeOffKind)}>
              <option value="part_days">Part days</option>
              <option value="away">Away</option>
            </Select>
          </label>
          <label>
            From
            <input type="date" value={form.startsOn} onChange={(event) => set("startsOn", event.target.value)} required />
          </label>
          <label>
            Until
            <input type="date" value={form.endsOn} onChange={(event) => set("endsOn", event.target.value)} required />
          </label>
          {form.kind === "away" ? (
            <>
              <label>
                Leave at
                <input type="time" value={form.awayFrom} onChange={(event) => set("awayFrom", event.target.value)} required />
              </label>
              <label>
                Back at
                <input type="time" value={form.backAt} onChange={(event) => set("backAt", event.target.value)} required />
              </label>
            </>
          ) : (
            <>
              <label>
                Each day
                <Select value={form.partEdge} onChange={(event) => set("partEdge", event as TimeOffInput["partEdge"])}>
                  <option value="finish">Finish work at</option>
                  <option value="start">Start work at</option>
                </Select>
              </label>
              <label>
                Time
                <input type="time" value={form.partTime} onChange={(event) => set("partTime", event.target.value)} required />
              </label>
            </>
          )}
          <label>
            Note
            <input value={form.note} onChange={(event) => set("note", event.target.value)} placeholder="Optional" />
          </label>
          <div className={styles.timeOffActions}>
            <button type="submit" className={styles.solid} disabled={saving}>{editing ? "Save changes" : "Add time off"}</button>
            {editing ? (
              <button type="button" onClick={() => { setEditing(null); setForm(EMPTY); }}>Cancel</button>
            ) : null}
          </div>
        </form>
      ) : null}
    </section>
  );
}
