"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Select } from "@/components/ui";
import { ApprenticePageShell } from "@/features/apprentice-portal/components/ApprenticePageShell";
import { addApprenticeAction } from "./add-apprentice-actions";
import {
  APPRENTICE_STATUSES,
  APPRENTICE_STATUS_LABELS,
  DEFAULT_APPRENTICE_STATUS,
  apprenticeEnteredName,
  apprenticeMatchesQuery,
  apprenticeStatusLabel,
  formatApprenticeAddedOn,
  formatApprenticeName,
  formatProgrammeChoice,
  savedApprenticeToListItem,
  validateNewApprentice,
  type ApprenticeFieldErrors,
  type ApprenticeListItem,
  type ApprenticeNameMatch,
  type ApprenticeProgrammeOption,
} from "../domain/apprentice-record";
import {
  apprenticeLearnerPath,
  apprenticeListWorkspace,
} from "../domain/apprentice-tutor";
import styles from "./admin-pages.module.css";

const EMPTY_FORM = {
  firstName: "",
  middleNames: "",
  lastName: "",
  email: "",
  phone: "",
  programmeId: "",
  status: DEFAULT_APPRENTICE_STATUS as string,
};

export function AddApprenticeForm({
  canAdd,
  programmes,
  apprentices,
  loadError,
  initialEntry,
  initialNameClash,
}: {
  canAdd: boolean;
  programmes: ApprenticeProgrammeOption[];
  apprentices: ApprenticeListItem[];
  loadError: string | null;
  /** Filled fields for a local warning render. Omitted on the live page. */
  initialEntry?: Partial<typeof EMPTY_FORM>;
  /** Shows the same-name warning without submitting. Omitted on the live page. */
  initialNameClash?: ApprenticeNameMatch[];
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const workspace = apprenticeListWorkspace(pathname);
  const [form, setForm] = useState({ ...EMPTY_FORM, ...initialEntry });
  const [fieldErrors, setFieldErrors] = useState<ApprenticeFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [assignedGtaId, setAssignedGtaId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [added, setAdded] = useState<ApprenticeListItem[]>([]);
  const [query, setQuery] = useState("");
  const [nameClash, setNameClash] = useState<ApprenticeNameMatch[] | null>(
    initialNameClash && initialNameClash.length > 0 ? initialNameClash : null,
  );

  const knownIds = new Set(apprentices.map((row) => row.gtaId));
  const rows = [
    ...added.filter((row) => !knownIds.has(row.gtaId)),
    ...apprentices,
  ];
  const visible = rows.filter((row) => apprenticeMatchesQuery(row, query));

  function setField(field: keyof typeof EMPTY_FORM, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    if (field === "firstName" || field === "lastName") setNameClash(null);
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function dismissNameClash() {
    if (pending) return;
    setNameClash(null);
  }

  async function save(confirmDifferentPerson: boolean) {
    setFormError(null);
    const parsed = validateNewApprentice(form);
    if (!parsed.ok) {
      setFieldErrors(parsed.fieldErrors);
      setAssignedGtaId(null);
      setNameClash(null);
      return;
    }
    setFieldErrors({});
    setPending(true);
    try {
      const result = await addApprenticeAction({ ...form, confirmDifferentPerson });
      if (!result.ok) {
        if (result.matches && result.matches.length > 0) {
          setNameClash(result.matches);
          setFieldErrors({});
          setFormError(null);
          setAssignedGtaId(null);
          return;
        }
        setNameClash(null);
        setFieldErrors(result.fieldErrors);
        setFormError(result.formError);
        setAssignedGtaId(null);
        return;
      }
      setNameClash(null);
      setAssignedGtaId(result.apprentice.gtaId);
      setAdded((current) => [
        savedApprenticeToListItem(result.apprentice, programmes),
        ...current.filter((row) => row.gtaId !== result.apprentice.gtaId),
      ]);
      setForm(EMPTY_FORM);
      router.refresh();
    } catch (error) {
      setAssignedGtaId(null);
      setFormError(
        error instanceof Error
          ? error.message
          : "The apprentice could not be saved.",
      );
    } finally {
      setPending(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(false);
  }

  return (
    <ApprenticePageShell
      eyebrow="Apprenticeship Management"
      title="Add apprentice"
      description="First name and last name are required. The database assigns the GTA ID when the apprentice is saved."
    >
      <div className={styles.stack} data-add-apprentice="live">
        {loadError ? (
          <p className={styles.error} role="alert">
            {loadError}
          </p>
        ) : null}

        {canAdd ? null : (
          <p className={styles.formGroupMeta} role="status">
            You can view apprentices. Only Administrator and Management can add one.
          </p>
        )}

        {assignedGtaId ? (
          <div
            className={styles.successPanel}
            role="status"
            data-save-result="success"
            data-assigned-gta-id={assignedGtaId}
          >
            <p className={styles.confirmTitle}>Apprentice saved</p>
            <p className={styles.successMeta}>
              The GTA ID is <strong className={styles.assignedId}>{assignedGtaId}</strong>.
            </p>
          </div>
        ) : null}

        {canAdd ? (
          <section className={styles.learnerAdd} data-add-panel="apprentice">
            <p className={styles.learnerKicker}>Manual entry</p>
            <h2 className={styles.learnerHeading}>Add apprentice</h2>
            <p className={styles.learnerMuted}>
              Middle names, programme, email, and phone can be left blank. Status starts as In learning.
            </p>
            <article className={styles.learnerCard}>
              <form onSubmit={onSubmit} noValidate>
                <div className={styles.learnerGrid}>
                  <TextField
                    field="firstName"
                    label="First name"
                    required
                    value={form.firstName}
                    error={fieldErrors.firstName}
                    disabled={pending}
                    autoComplete="given-name"
                    onChange={setField}
                  />
                  <TextField
                    field="lastName"
                    label="Last name"
                    required
                    value={form.lastName}
                    error={fieldErrors.lastName}
                    disabled={pending}
                    autoComplete="family-name"
                    onChange={setField}
                  />
                  <TextField
                    field="middleNames"
                    label="Middle names"
                    value={form.middleNames}
                    error={fieldErrors.middleNames}
                    disabled={pending}
                    autoComplete="additional-name"
                    onChange={setField}
                  />
                  <TextField
                    field="email"
                    label="Email"
                    type="email"
                    value={form.email}
                    error={fieldErrors.email}
                    disabled={pending}
                    autoComplete="email"
                    onChange={setField}
                  />
                  <TextField
                    field="phone"
                    label="Phone"
                    type="tel"
                    value={form.phone}
                    error={fieldErrors.phone}
                    disabled={pending}
                    autoComplete="tel"
                    onChange={setField}
                  />
                  <ChoiceField
                    field="programmeId"
                    label="Programme"
                    value={form.programmeId}
                    error={fieldErrors.programmeId}
                    disabled={pending}
                    placeholder="No programme"
                    options={[
                      { value: "", label: "No programme" },
                      ...programmes.map((programme) => ({
                        value: programme.id,
                        label: formatProgrammeChoice(
                          programme.name,
                          programme.standardCode,
                        ),
                      })),
                    ]}
                    onChange={setField}
                  />
                  <ChoiceField
                    field="status"
                    label="Status"
                    value={form.status}
                    error={fieldErrors.status}
                    disabled={pending}
                    options={APPRENTICE_STATUSES.map((status) => ({
                      value: status,
                      label: APPRENTICE_STATUS_LABELS[status],
                    }))}
                    onChange={setField}
                  />
                </div>
                {nameClash ? (
                  <NameClashWarning
                    name={apprenticeEnteredName(form.firstName, form.lastName)}
                    matches={nameClash}
                    recordHref={(gtaId) => apprenticeLearnerPath(workspace, gtaId)}
                  />
                ) : null}
                {formError ? (
                  <p className={styles.error} role="alert">
                    {formError}
                  </p>
                ) : null}
                <div className={styles.learnerActions}>
                  {nameClash ? (
                    <>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        disabled={pending}
                        data-name-clash-cancel=""
                        onClick={dismissNameClash}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className={styles.primaryBtn}
                        disabled={pending}
                        data-name-clash-confirm=""
                        onClick={() => void save(true)}
                      >
                        {pending ? "Saving…" : "Add as a different person"}
                      </button>
                    </>
                  ) : (
                    <button type="submit" className={styles.primaryBtn} disabled={pending}>
                      {pending ? "Saving…" : "Add apprentice"}
                    </button>
                  )}
                </div>
              </form>
            </article>
          </section>
        ) : null}

        <section className={styles.stack} aria-labelledby="apprentice-list-heading">
          <h2 id="apprentice-list-heading" className={styles.formGroupTitle}>
            Apprentices
          </h2>
          <label className={styles.registrySearch}>
            <span className={styles.registrySearchLabel}>Search apprentices</span>
            <input
              type="search"
              value={query}
              data-apprentice-search=""
              placeholder="Search by GTA ID, name, programme, or status"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          {rows.length === 0 ? (
            <p className={styles.empty} role="status">
              No apprentices yet.
            </p>
          ) : visible.length === 0 ? (
            <p className={styles.empty} role="status">
              No apprentices match this search.
            </p>
          ) : (
            <ul className={styles.pillList} data-apprentice-list="live">
              {visible.map((row) => (
                <li key={row.gtaId}>
                  <Link
                    href={apprenticeLearnerPath(workspace, row.gtaId)}
                    className={`${styles.pillRow} ${styles.apprenticeRow} ${styles.apprenticeLink}`}
                    data-apprentice-id={row.gtaId}
                  >
                    <span className={styles.pillName}>{formatApprenticeName(row)}</span>
                    <span className={styles.pillMeta}>
                      <span className={styles.assignedId}>{row.gtaId}</span>
                      <span>{row.programmeLabel ?? "No programme"}</span>
                      <span>{apprenticeStatusLabel(row.status)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </ApprenticePageShell>
  );
}

function NameClashWarning({
  name,
  matches,
  recordHref,
}: {
  name: string;
  matches: ApprenticeNameMatch[];
  recordHref: (gtaId: string) => string;
}) {
  return (
    <div
      className={styles.nameClash}
      role="status"
      aria-labelledby="name-clash-title"
      data-name-clash="warning"
    >
      <h3 id="name-clash-title" className={styles.nameClashTitle}>
        This name is already on the Portal
      </h3>
      <p className={styles.nameClashText}>
        An apprentice called {name} already exists. Check this is not the same person before adding another record.
      </p>
      <ul className={styles.nameClashList}>
        {matches.map((match) => (
          <li key={match.gtaId} className={styles.nameClashRow} data-name-clash-match={match.gtaId}>
            <div>
              <p className={styles.nameClashIdentity}>
                {formatApprenticeName(match)} · {match.gtaId}
              </p>
              <p className={styles.nameClashMeta}>
                {match.programmeName ?? "No programme"} · added {formatApprenticeAddedOn(match.createdAt)}
              </p>
            </div>
            <div className={styles.nameClashActions}>
              <span className={styles.nameClashStatus}>{apprenticeStatusLabel(match.status)}</span>
              <Link
                href={recordHref(match.gtaId)}
                className={styles.nameClashOpen}
                data-name-clash-open={match.gtaId}
              >
                Open record
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

type EntryField = "firstName" | "middleNames" | "lastName" | "email" | "phone" | "programmeId" | "status";

function TextField({
  field,
  label,
  value,
  error,
  required = false,
  disabled,
  autoComplete,
  type = "text",
  onChange,
}: {
  field: "firstName" | "middleNames" | "lastName" | "email" | "phone";
  label: string;
  value: string;
  error?: string;
  required?: boolean;
  disabled: boolean;
  autoComplete: string;
  type?: "text" | "email" | "tel";
  onChange: (field: EntryField, value: string) => void;
}) {
  const errorId = error ? `${field}-error` : undefined;
  return (
    <label className={styles.learnerField} data-entry-field={field}>
      <span>
        {label}
        {required ? <em className={styles.fieldRequired}> required</em> : null}
      </span>
      <input
        type={type}
        value={value}
        required={required}
        disabled={disabled}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        onChange={(event) => onChange(field, event.target.value)}
      />
      {error ? (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </label>
  );
}

function ChoiceField({
  field,
  label,
  value,
  error,
  disabled,
  options,
  placeholder,
  onChange,
}: {
  field: "programmeId" | "status";
  label: string;
  value: string;
  error?: string;
  disabled: boolean;
  options: { value: string; label: string }[];
  placeholder?: string;
  onChange: (field: EntryField, value: string) => void;
}) {
  const errorId = error ? `${field}-error` : undefined;
  return (
    <div
      className={styles.learnerField}
      data-entry-field={field}
      aria-describedby={errorId}
    >
      <span id={`${field}-label`}>{label}</span>
      <Select
        aria-label={label}
        value={value}
        disabled={disabled}
        invalid={Boolean(error)}
        placeholder={placeholder}
        options={options}
        onChange={(next) => onChange(field, next)}
      />
      {error ? (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
