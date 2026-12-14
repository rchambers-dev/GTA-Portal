"use client";

import { useEffect, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { useRouter } from "next/navigation";
import { Select } from "@/components/ui";
import { isUkPostcode, normaliseUkPostcode } from "../domain/postcode-area";
import {
  addEmployerSiteAction,
  lookupEmployerPostcodeAction,
  removeEmployerManagerAction,
  saveEmployerManagerAction,
  setEmployerSiteActiveAction,
  updateEmployerSiteAction,
} from "./employer-actions";
import {
  DUPLICATE_POSTCODE,
  LAST_SITE_MESSAGE,
  POSTCODE_FORMAT_MESSAGE,
  canDeactivateSite,
  formatManagerName,
  managerSiteLabel,
  siteLabel,
  validateManagerInput,
  validateSiteInput,
  withManager,
  withSite,
  withoutManager,
  type EmployerField,
  type EmployerFieldErrors,
  type EmployerListItem,
  type EmployerManager,
  type EmployerMutationResult,
  type EmployerSite,
  type SiteInput,
} from "../domain/employer-record";
import styles from "./admin-pages.module.css";

export type SiteDraft = SiteInput & {
  id: string | null;
  areaEdited: boolean;
};

type ManagerDraft = {
  id: string | null;
  firstName: string;
  middleNames: string;
  lastName: string;
  phone: string;
  email: string;
  siteId: string;
};

const BLANK_SITE: SiteDraft = {
  id: null,
  postcode: "",
  areaName: "",
  areaEdited: false,
};

const BLANK_MANAGER: ManagerDraft = {
  id: null,
  firstName: "",
  middleNames: "",
  lastName: "",
  phone: "",
  email: "",
  siteId: "",
};

export type EmployerEditCommit =
  | { kind: "site"; site: EmployerSite }
  | { kind: "manager"; manager: EmployerManager };

export function clearEmployerField(errors: EmployerFieldErrors, field: EmployerField): EmployerFieldErrors {
  if (!errors[field]) return errors;
  const next = { ...errors };
  delete next[field];
  return next;
}

async function runEmployerChange<T>(
  work: () => Promise<EmployerMutationResult<T>>,
  refresh: () => void,
): Promise<EmployerMutationResult<T> | null> {
  try {
    const result = await work();
    if (result.ok) refresh();
    return result;
  } catch (error) {
    return {
      ok: false,
      fieldErrors: {},
      formError: error instanceof Error ? error.message : "The change could not be saved.",
    };
  }
}

export function EmployerSitesEditor({
  employer,
  canWrite,
  onEmployer,
  onCommitted,
}: {
  employer: EmployerListItem;
  canWrite: boolean;
  onEmployer: (employer: EmployerListItem) => void;
  onCommitted?: (commit: EmployerEditCommit, employer: EmployerListItem) => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<SiteDraft>(BLANK_SITE);
  const [errors, setErrors] = useState<EmployerFieldErrors>({});
  const activeCount = employer.sites.filter((site) => site.isActive).length;
  const takenPostcodes = employer.sites.filter((site) => site.id !== draft.id).map((site) => site.postcode);

  async function onSaveSite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const existingPostcodes = employer.sites.filter((site) => site.id !== draft.id).map((site) => site.postcode);
    const parsed = validateSiteInput(draft, existingPostcodes);
    if (!parsed.ok) {
      setErrors(parsed.fieldErrors);
      return;
    }
    setErrors({});
    setPending(true);
    const result = await runEmployerChange(
      () =>
        draft.id
          ? updateEmployerSiteAction({
              employerId: employer.employerId,
              siteId: draft.id,
              site: draft,
              existingPostcodes,
            })
          : addEmployerSiteAction({
              employerId: employer.employerId,
              site: draft,
              existingPostcodes,
            }),
      () => router.refresh(),
    );
    setPending(false);
    if (!result || !result.ok) {
      if (result && !result.ok) {
        setErrors(result.fieldErrors);
        setError(result.formError);
      }
      return;
    }
    const next = withSite(employer, result.value);
    onEmployer(next);
    setDraft(BLANK_SITE);
    onCommitted?.({ kind: "site", site: result.value }, next);
  }

  async function onSetSiteActive(siteId: string, isActive: boolean) {
    setError(null);
    setErrors({});
    if (!isActive && !canDeactivateSite(employer.sites, siteId)) {
      setError(LAST_SITE_MESSAGE);
      return;
    }
    setPending(true);
    const result = await runEmployerChange(
      () => setEmployerSiteActiveAction({ employerId: employer.employerId, siteId, isActive }),
      () => router.refresh(),
    );
    setPending(false);
    if (!result || !result.ok) {
      if (result && !result.ok) setError(result.formError);
      return;
    }
    onEmployer(withSite(employer, result.value));
  }

  return (
    <section className={styles.stack} aria-labelledby={`sites-${employer.employerId}`}>
      <h3 id={`sites-${employer.employerId}`} className={styles.formGroupTitle}>
        Sites
      </h3>
      <p className={styles.formGroupMeta}>
        Each site needs a postcode. Deactivating a site keeps it here. The last active site stays on the employer.
      </p>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      {employer.sites.length === 0 ? (
        <p className={styles.empty}>No sites yet.</p>
      ) : (
        <ul className={styles.pillList} data-site-list={employer.employerId}>
          {employer.sites.map((site) => (
            <li
              key={site.id}
              className={`${styles.pillRow} ${styles.employerRow} ${site.isActive ? "" : styles.siteInactive}`}
              data-site-postcode={site.postcode}
              data-site-active={site.isActive ? "true" : "false"}
            >
              <span>
                <span className={styles.pillName}>{site.postcode}</span>
                <span className={styles.pillMeta}>
                  <span>{site.areaName}</span>
                  {site.isActive ? null : <span>Inactive</span>}
                </span>
              </span>
              {canWrite ? (
                <span className={styles.rowActions}>
                  <button
                    type="button"
                    className={`${styles.secondaryBtn} ${styles.compactBtn}`}
                    disabled={pending}
                    onClick={() => {
                      setDraft({
                        id: site.id,
                        postcode: site.postcode,
                        areaName: site.areaName,
                        areaEdited: true,
                      });
                      setErrors({});
                      setError(null);
                    }}
                  >
                    Edit
                  </button>
                  {site.isActive && activeCount > 1 ? (
                    <button
                      type="button"
                      className={`${styles.dangerBtn} ${styles.compactBtn}`}
                      disabled={pending}
                      onClick={() => void onSetSiteActive(site.id, false)}
                    >
                      Deactivate
                    </button>
                  ) : null}
                  {site.isActive ? null : (
                    <button
                      type="button"
                      className={`${styles.secondaryBtn} ${styles.compactBtn}`}
                      disabled={pending}
                      onClick={() => void onSetSiteActive(site.id, true)}
                    >
                      Make active
                    </button>
                  )}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {canWrite && activeCount <= 1 ? <p className={styles.formGroupMeta}>{LAST_SITE_MESSAGE}</p> : null}
      {canWrite ? (
        <form onSubmit={(event) => void onSaveSite(event)} noValidate data-site-form={draft.id ? "edit" : "add"}>
          <h4 className={styles.formGroupTitle}>{draft.id ? "Edit site" : "Add site"}</h4>
          <div className={styles.learnerGrid}>
            <PostcodeFields
              idPrefix={`site-${employer.employerId}`}
              draft={draft}
              errors={errors}
              takenPostcodes={takenPostcodes}
              pending={pending}
              onDraft={setDraft}
              onErrors={setErrors}
            />
          </div>
          <div className={styles.learnerActions}>
            <button type="submit" className={styles.secondaryBtn} disabled={pending}>
              {draft.id ? "Save site" : "Add site"}
            </button>
            {draft.id ? (
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={pending}
                onClick={() => {
                  setDraft(BLANK_SITE);
                  setErrors({});
                }}
              >
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
    </section>
  );
}

export function EmployerManagersEditor({
  employer,
  canWrite,
  onEmployer,
  onCommitted,
}: {
  employer: EmployerListItem;
  canWrite: boolean;
  onEmployer: (employer: EmployerListItem) => void;
  onCommitted?: (commit: EmployerEditCommit, employer: EmployerListItem) => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<ManagerDraft>(BLANK_MANAGER);
  const [errors, setErrors] = useState<EmployerFieldErrors>({});
  const siteOptions = [
    { value: "", label: "No site" },
    ...employer.sites.map((site) => ({
      value: site.id,
      label: siteLabel(site, { markInactive: true }),
    })),
  ];

  function setManagerField(field: keyof ManagerDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    if (field === "id") return;
    const errorField = field as EmployerField;
    setErrors((current) => clearEmployerField(current, errorField));
  }

  async function onSaveManager(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const allowedSiteIds = employer.sites.map((site) => site.id);
    const parsed = validateManagerInput(draft, allowedSiteIds);
    if (!parsed.ok) {
      setErrors(parsed.fieldErrors);
      return;
    }
    setErrors({});
    setPending(true);
    const result = await runEmployerChange(
      () =>
        saveEmployerManagerAction({
          employerId: employer.employerId,
          managerId: draft.id,
          manager: draft,
          allowedSiteIds,
        }),
      () => router.refresh(),
    );
    setPending(false);
    if (!result || !result.ok) {
      if (result && !result.ok) {
        setErrors(result.fieldErrors);
        setError(result.formError);
      }
      return;
    }
    const next = withManager(employer, result.value);
    onEmployer(next);
    setDraft(BLANK_MANAGER);
    onCommitted?.({ kind: "manager", manager: result.value }, next);
  }

  async function onRemoveManager(managerId: string) {
    setError(null);
    setPending(true);
    const result = await runEmployerChange(
      () => removeEmployerManagerAction({ managerId }),
      () => router.refresh(),
    );
    setPending(false);
    if (!result || !result.ok) {
      if (result && !result.ok) setError(result.formError);
      return;
    }
    onEmployer(withoutManager(employer, managerId));
    if (draft.id === managerId) setDraft(BLANK_MANAGER);
  }

  return (
    <section className={styles.stack} aria-labelledby={`managers-${employer.employerId}`}>
      <h3 id={`managers-${employer.employerId}`} className={styles.formGroupTitle}>
        Managers
      </h3>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      {employer.managers.length === 0 ? (
        <p className={styles.empty}>No managers yet.</p>
      ) : (
        <ul className={styles.pillList} data-manager-list={employer.employerId}>
          {employer.managers.map((manager) => (
            <li key={manager.id} className={`${styles.pillRow} ${styles.employerRow}`} data-manager-id={manager.id}>
              <span>
                <span className={styles.pillName}>{formatManagerName(manager)}</span>
                <span className={styles.pillMeta}>
                  {[manager.phone, manager.email, managerSiteLabel(manager, employer.sites)].filter(Boolean).join(" · ")}
                </span>
              </span>
              {canWrite ? (
                <span className={styles.rowActions}>
                  <button
                    type="button"
                    className={`${styles.secondaryBtn} ${styles.compactBtn}`}
                    disabled={pending}
                    onClick={() => {
                      setDraft({
                        id: manager.id,
                        firstName: manager.firstName,
                        middleNames: manager.middleNames ?? "",
                        lastName: manager.lastName,
                        phone: manager.phone ?? "",
                        email: manager.email ?? "",
                        siteId: manager.siteId ?? "",
                      });
                      setErrors({});
                      setError(null);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className={`${styles.dangerBtn} ${styles.compactBtn}`}
                    disabled={pending}
                    onClick={() => void onRemoveManager(manager.id)}
                  >
                    Remove
                  </button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {canWrite ? (
        <form onSubmit={(event) => void onSaveManager(event)} noValidate data-manager-form={draft.id ? "edit" : "add"}>
          <h4 className={styles.formGroupTitle}>{draft.id ? "Edit manager" : "Add manager"}</h4>
          <div className={styles.learnerGrid}>
            <ManagerText
              field="firstName"
              label="First name"
              required
              value={draft.firstName}
              error={errors.firstName}
              disabled={pending}
              autoComplete="given-name"
              onChange={setManagerField}
            />
            <ManagerText
              field="middleNames"
              label="Middle name"
              value={draft.middleNames}
              error={errors.middleNames}
              disabled={pending}
              autoComplete="additional-name"
              onChange={setManagerField}
            />
            <ManagerText
              field="lastName"
              label="Last name"
              required
              value={draft.lastName}
              error={errors.lastName}
              disabled={pending}
              autoComplete="family-name"
              onChange={setManagerField}
            />
            <ManagerText
              field="phone"
              label="Phone"
              value={draft.phone}
              error={errors.phone}
              disabled={pending}
              autoComplete="tel"
              inputMode="tel"
              onChange={setManagerField}
            />
            <ManagerText
              field="email"
              label="Email"
              value={draft.email}
              error={errors.email}
              disabled={pending}
              autoComplete="email"
              type="email"
              onChange={setManagerField}
            />
            <div className={styles.learnerField} data-entry-field="siteId">
              <span>Site</span>
              <Select
                aria-label="Manager site"
                value={draft.siteId}
                disabled={pending}
                invalid={Boolean(errors.siteId)}
                options={siteOptions}
                onChange={(value) => setManagerField("siteId", value)}
              />
              {errors.siteId ? (
                <p className={styles.error} role="alert">
                  {errors.siteId}
                </p>
              ) : null}
            </div>
          </div>
          <div className={styles.learnerActions}>
            <button type="submit" className={styles.primaryBtn} disabled={pending}>
              {draft.id ? "Save manager" : "Add manager"}
            </button>
            {draft.id ? (
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={pending}
                onClick={() => {
                  setDraft(BLANK_MANAGER);
                  setErrors({});
                }}
              >
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
    </section>
  );
}

export function PostcodeFields({
  idPrefix,
  draft,
  errors,
  takenPostcodes,
  pending,
  onDraft,
  onErrors,
}: {
  idPrefix: string;
  draft: SiteDraft;
  errors: EmployerFieldErrors;
  takenPostcodes: readonly string[];
  pending: boolean;
  onDraft: Dispatch<SetStateAction<SiteDraft>>;
  onErrors: Dispatch<SetStateAction<EmployerFieldErrors>>;
}) {
  const [lookupNote, setLookupNote] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);

  useEffect(() => {
    if (draft.areaEdited) return;
    const normalised = normaliseUkPostcode(draft.postcode);
    if (!isUkPostcode(normalised)) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        setLooking(true);
        const result = await lookupEmployerPostcodeAction(normalised);
        if (cancelled) return;
        setLooking(false);
        if (result.ok) {
          setLookupNote(null);
          onDraft((current) => {
            if (current.areaEdited || normaliseUkPostcode(current.postcode) !== normalised) return current;
            return { ...current, areaName: result.areaName };
          });
          return;
        }
        if (result.message !== POSTCODE_FORMAT_MESSAGE) setLookupNote(result.message);
      })();
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [draft.areaEdited, draft.postcode, onDraft]);

  function onPostcodeChange(value: string) {
    const previous = normaliseUkPostcode(draft.postcode);
    const next = normaliseUkPostcode(value);
    onDraft({
      ...draft,
      postcode: value,
      areaEdited: previous === next ? draft.areaEdited : false,
    });
    onErrors(clearEmployerField(errors, "postcode"));
    if (!isUkPostcode(next)) setLookupNote(null);
  }

  function onPostcodeBlur() {
    const normalised = normaliseUkPostcode(draft.postcode);
    if (!normalised) {
      onErrors({ ...clearEmployerField(errors, "postcode"), postcode: "Enter a postcode." });
      return;
    }
    if (!isUkPostcode(normalised)) {
      onErrors({ ...clearEmployerField(errors, "postcode"), postcode: POSTCODE_FORMAT_MESSAGE });
      setLookupNote(null);
      return;
    }
    if (takenPostcodes.some((existing) => normaliseUkPostcode(existing) === normalised)) {
      onErrors({ ...clearEmployerField(errors, "postcode"), postcode: DUPLICATE_POSTCODE });
      return;
    }
    onErrors(clearEmployerField(errors, "postcode"));
  }

  const postcodeHintId = `${idPrefix}-postcode-hint`;
  const areaHintId = `${idPrefix}-area-hint`;

  return (
    <>
      <label className={styles.learnerField} data-entry-field="postcode">
        <span>
          Postcode <em className={styles.fieldRequired}>required</em>
        </span>
        <input
          type="text"
          value={draft.postcode}
          required
          disabled={pending}
          autoComplete="postal-code"
          spellCheck={false}
          aria-invalid={errors.postcode ? true : undefined}
          aria-describedby={postcodeHintId}
          onChange={(event) => onPostcodeChange(event.target.value)}
          onBlur={onPostcodeBlur}
        />
        {errors.postcode ? (
          <p id={postcodeHintId} className={styles.error} role="alert">
            {errors.postcode}
          </p>
        ) : looking ? (
          <p id={postcodeHintId} className={styles.fieldHint} role="status">
            Looking up the location…
          </p>
        ) : lookupNote ? (
          <p id={postcodeHintId} className={styles.fieldHint} role="status" data-postcode-lookup={idPrefix}>
            {lookupNote}
          </p>
        ) : (
          <p id={postcodeHintId} className={styles.fieldHint}>
            The location fills in from the postcode. You can change it.
          </p>
        )}
      </label>
      <label className={styles.learnerField} data-entry-field="areaName">
        <span>
          Location <em className={styles.fieldRequired}>required</em>
        </span>
        <input
          type="text"
          value={draft.areaName}
          required
          disabled={pending}
          aria-invalid={errors.areaName ? true : undefined}
          aria-describedby={errors.areaName ? areaHintId : undefined}
          onChange={(event) => {
            onDraft({ ...draft, areaName: event.target.value, areaEdited: true });
            onErrors(clearEmployerField(errors, "areaName"));
          }}
        />
        {errors.areaName ? (
          <p id={areaHintId} className={styles.error} role="alert">
            {errors.areaName}
          </p>
        ) : null}
      </label>
    </>
  );
}

function ManagerText({
  field,
  label,
  value,
  error,
  required = false,
  disabled,
  autoComplete,
  type = "text",
  inputMode,
  onChange,
}: {
  field: "firstName" | "middleNames" | "lastName" | "phone" | "email";
  label: string;
  value: string;
  error?: string;
  required?: boolean;
  disabled: boolean;
  autoComplete: string;
  type?: "text" | "email";
  inputMode?: "tel";
  onChange: (field: "firstName" | "middleNames" | "lastName" | "phone" | "email", value: string) => void;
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
        inputMode={inputMode}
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
