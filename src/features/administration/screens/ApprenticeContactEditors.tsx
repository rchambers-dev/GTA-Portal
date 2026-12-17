"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Select } from "@/components/ui";
import { setApprenticeEmailAction } from "./apprentice-email-actions";
import { setApprenticePhoneAction } from "./apprentice-phone-actions";
import { assignApprenticeTutorAction } from "./apprentice-tutor-actions";
import type { ApprenticeLearnerPage } from "../domain/apprentice-tutor-repository";
import { formatTutorDate, formatTutorOption, type TutorAssignment } from "../domain/apprentice-tutor";
import styles from "./admin-pages.module.css";

export function EmailEditor({ gtaId, email }: { gtaId: string; email: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(email ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const errorId = error ? "learner-email-error" : undefined;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await setApprenticeEmailAction({ gtaId, email: value });
    setPending(false);
    if (!result.ok) {
      setError(result.fieldError || result.formError || "The email could not be saved.");
      return;
    }
    setValue(result.email ?? "");
    router.refresh();
  }

  return (
    <form className={styles.learnerGrid} onSubmit={onSubmit} data-learner-email-form={gtaId}>
      <label className={styles.learnerField} data-entry-field="email">
        <span>Email</span>
        <input
          type="email"
          value={value}
          disabled={pending}
          autoComplete="email"
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          onChange={(event) => setValue(event.target.value)}
        />
        {error ? (
          <p id={errorId} className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </label>
      <div className={styles.learnerActions}>
        <button type="submit" className={styles.primaryBtn} disabled={pending}>
          {pending ? "Saving…" : "Save email"}
        </button>
      </div>
    </form>
  );
}

export function PhoneEditor({ gtaId, phone }: { gtaId: string; phone: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(phone ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const errorId = error ? "learner-phone-error" : undefined;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await setApprenticePhoneAction({ gtaId, phone: value });
    setPending(false);
    if (!result.ok) {
      setError(result.fieldError || result.formError || "The phone number could not be saved.");
      return;
    }
    setValue(result.phone ?? "");
    router.refresh();
  }

  return (
    <form className={styles.learnerGrid} onSubmit={onSubmit} data-learner-phone-form={gtaId}>
      <label className={styles.learnerField} data-entry-field="phone">
        <span>Phone</span>
        <input
          type="tel"
          value={value}
          disabled={pending}
          autoComplete="tel"
          placeholder="07700 900123"
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          onChange={(event) => setValue(event.target.value)}
        />
        {error ? (
          <p id={errorId} className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </label>
      <div className={styles.learnerActions}>
        <button type="submit" className={styles.primaryBtn} disabled={pending}>
          {pending ? "Saving…" : "Save phone"}
        </button>
      </div>
    </form>
  );
}

export function TutorPanel({
  gtaId,
  canAssign,
  currentTutor,
  tutorHistory,
  tutorOptions,
}: {
  gtaId: string;
  canAssign: boolean;
  currentTutor: TutorAssignment | null;
  tutorHistory: TutorAssignment[];
  tutorOptions: ApprenticeLearnerPage["tutorOptions"];
}) {
  return (
    <div className={styles.stack} data-learner-section="tutor">
      <section className={styles.learnerCard} aria-labelledby="current-tutor-heading">
        <h2 id="current-tutor-heading" className={styles.formGroupTitle}>
          Current tutor
        </h2>
        {currentTutor ? (
          <TutorSummary assignment={currentTutor} current />
        ) : (
          <p className={styles.empty} role="status">
            No tutor is assigned.
          </p>
        )}
        {canAssign ? (
          <TutorAssignForm gtaId={gtaId} currentTutor={currentTutor} tutorOptions={tutorOptions} />
        ) : (
          <p className={styles.formGroupMeta} role="status">
            You can view the tutor. Only Administrator and Management can assign or change one.
          </p>
        )}
      </section>
      <section className={styles.learnerCard} aria-labelledby="tutor-history-heading">
        <h2 id="tutor-history-heading" className={styles.formGroupTitle}>
          Previous tutors
        </h2>
        {tutorHistory.length === 0 ? (
          <p className={styles.empty} role="status">
            No previous tutors.
          </p>
        ) : (
          <ul className={styles.pillList} data-tutor-history="live">
            {tutorHistory.map((assignment) => (
              <li key={assignment.id}>
                <TutorSummary assignment={assignment} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function TutorSummary({
  assignment,
  current = false,
}: {
  assignment: TutorAssignment;
  current?: boolean;
}) {
  return (
    <div
      className={`${styles.pillRow} ${styles.apprenticeRow}`}
      data-current-tutor={current ? assignment.tutorId : undefined}
    >
      <p className={styles.pillName}>{assignment.displayName}</p>
      <p className={styles.pillMeta}>
        {assignment.email && assignment.email !== assignment.displayName ? (
          <span>{assignment.email}</span>
        ) : null}
        <span>Started {formatTutorDate(assignment.startDate)}</span>
        {assignment.endDate ? <span>Ended {formatTutorDate(assignment.endDate)}</span> : null}
      </p>
    </div>
  );
}

function TutorAssignForm({
  gtaId,
  currentTutor,
  tutorOptions,
}: {
  gtaId: string;
  currentTutor: TutorAssignment | null;
  tutorOptions: ApprenticeLearnerPage["tutorOptions"];
}) {
  const router = useRouter();
  const [tutorId, setTutorId] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const selectable = tutorOptions.some((tutor) => tutor.id !== currentTutor?.tutorId);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    if (!tutorId) {
      setFormError("Choose a tutor.");
      return;
    }
    setFormError(null);
    setPending(true);
    try {
      const result = await assignApprenticeTutorAction({ gtaId, tutorId });
      if (!result.ok) {
        setFormError(result.formError);
        return;
      }
      setTutorId("");
      setSaved(true);
      router.refresh();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "The tutor could not be saved.");
    } finally {
      setPending(false);
    }
  }

  if (tutorOptions.length === 0) {
    return (
      <p className={styles.empty} role="status">
        No tutors are available to assign.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate data-tutor-assign="live">
      <div className={styles.learnerField} data-entry-field="tutorId">
        <span id="tutor-id-label">{currentTutor ? "Change tutor" : "Assign tutor"}</span>
        <Select
          aria-label={currentTutor ? "Change tutor" : "Assign tutor"}
          value={tutorId}
          disabled={pending || !selectable}
          invalid={Boolean(formError)}
          placeholder="Choose a tutor"
          options={tutorOptions.map((tutor) => ({
            value: tutor.id,
            label: formatTutorOption(tutor),
            disabled: tutor.id === currentTutor?.tutorId,
          }))}
          onChange={setTutorId}
        />
      </div>
      {formError ? (
        <p className={styles.error} role="alert">
          {formError}
        </p>
      ) : null}
      {saved ? (
        <p className={styles.success} role="status">
          Tutor saved.
        </p>
      ) : null}
      <div className={styles.learnerActions}>
        <button type="submit" className={styles.primaryBtn} disabled={pending || !selectable}>
          {pending ? "Saving…" : currentTutor ? "Change tutor" : "Assign tutor"}
        </button>
      </div>
    </form>
  );
}
