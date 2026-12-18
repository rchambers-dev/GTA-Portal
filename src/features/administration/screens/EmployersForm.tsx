"use client";

import { useState, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ApprenticePageShell } from "@/features/apprentice-portal/components/ApprenticePageShell";
import { apprenticeLearnerPath, apprenticeListWorkspace } from "../domain/apprentice-tutor";
import { addEmployerAction } from "./employer-actions";
import { EmployerDetailEditor } from "./EmployerDetailEditor";
import {
  PostcodeFields,
  clearEmployerField,
  type SiteDraft,
} from "./EmployerRecordEditors";
import {
  employerMatchesQuery,
  employerSummary,
  sortEmployers,
  validateCompanyName,
  validateSiteInput,
  type EmployerFieldErrors,
  type EmployerListItem,
  type EmployerMutationResult,
} from "../domain/employer-record";
import styles from "./admin-pages.module.css";

const BLANK_SITE: SiteDraft = {
  id: null,
  postcode: "",
  areaName: "",
  areaEdited: false,
};

export function EmployersForm({
  canWrite,
  employers,
  loadError,
  initialOpenId = null,
}: {
  canWrite: boolean;
  employers: EmployerListItem[];
  loadError: string | null;
  initialOpenId?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "/administration/employers/new";
  const workspace = apprenticeListWorkspace(pathname);
  const [rows, setRows] = useState(employers);
  const [loaded, setLoaded] = useState(employers);
  const [query, setQuery] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [newSite, setNewSite] = useState<SiteDraft>(BLANK_SITE);
  const [addErrors, setAddErrors] = useState<EmployerFieldErrors>({});
  const [addError, setAddError] = useState<string | null>(null);
  const [assignedId, setAssignedId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(initialOpenId);
  const [pending, setPending] = useState(false);

  if (loaded !== employers) {
    setLoaded(employers);
    setRows(employers);
  }

  const visible = rows.filter((employer) => employerMatchesQuery(employer, query));
  const openEmployer = rows.find((employer) => employer.employerId === openId) ?? null;

  function toggle(employer: EmployerListItem) {
    setOpenId(openId === employer.employerId ? null : employer.employerId);
  }

  function replace(employerId: string, next: EmployerListItem) {
    setRows((current) =>
      sortEmployers(current.map((row) => (row.employerId === employerId ? next : row))),
    );
  }

  async function run<T>(
    work: () => Promise<EmployerMutationResult<T>>,
  ): Promise<EmployerMutationResult<T> | null> {
    setPending(true);
    try {
      const result = await work();
      if (result.ok) router.refresh();
      return result;
    } catch (error) {
      return {
        ok: false,
        fieldErrors: {},
        formError: error instanceof Error ? error.message : "The change could not be saved.",
      };
    } finally {
      setPending(false);
    }
  }

  async function onAddEmployer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddError(null);
    const company = validateCompanyName(companyName);
    const site = validateSiteInput(newSite, []);
    if (!company.ok || !site.ok) {
      setAddErrors({
        ...(company.ok ? {} : company.fieldErrors),
        ...(site.ok ? {} : site.fieldErrors),
      });
      setAssignedId(null);
      return;
    }
    setAddErrors({});
    const result = await run(() =>
      addEmployerAction({
        companyName: company.companyName,
        site: newSite,
      }),
    );
    if (!result) return;
    if (!result.ok) {
      setAddErrors(result.fieldErrors);
      setAddError(result.formError);
      setAssignedId(null);
      return;
    }
    setAssignedId(result.value.employerId);
    setCompanyName("");
    setNewSite(BLANK_SITE);
    setQuery("");
    setRows((current) => sortEmployers([...current, result.value]));
    setOpenId(result.value.employerId);
  }

  return (
    <ApprenticePageShell
      eyebrow="Apprenticeship Management"
      title="Add employers"
      description="Company name is required, and so is a first site with a postcode. The database assigns the employer ID."
    >
      <div className={styles.stack} data-employers="live">
        {loadError ? (
          <p className={styles.error} role="alert">
            {loadError}
          </p>
        ) : null}

        {canWrite ? null : (
          <p className={styles.formGroupMeta} role="status">
            You can view employers. Only Administrator and Management can change them.
          </p>
        )}

        {assignedId ? (
          <div
            className={styles.successPanel}
            role="status"
            data-save-result="success"
            data-assigned-employer-id={assignedId}
          >
            <p className={styles.confirmTitle}>Employer saved</p>
            <p className={styles.successMeta}>
              The employer ID is <strong className={styles.assignedId}>{assignedId}</strong>.
            </p>
          </div>
        ) : null}

        {canWrite ? (
          <section className={styles.learnerAdd} data-add-panel="employer">
            <p className={styles.learnerKicker}>Manual entry</p>
            <h2 className={styles.learnerHeading}>Add employer</h2>
            <p className={styles.learnerMuted}>
              The first site is saved with the employer. The location fills in from the postcode, and you can change it.
            </p>
            <article className={styles.learnerCard}>
              <form onSubmit={onAddEmployer} noValidate>
                <div className={styles.learnerGrid}>
                  <label className={`${styles.learnerField} ${styles.learnerFieldWide}`} data-entry-field="companyName">
                    <span>
                      Company name <em className={styles.fieldRequired}>required</em>
                    </span>
                    <input
                      type="text"
                      value={companyName}
                      required
                      disabled={pending}
                      autoComplete="organization"
                      aria-invalid={addErrors.companyName ? true : undefined}
                      aria-describedby={addErrors.companyName ? "companyName-error" : undefined}
                      onChange={(event) => {
                        setCompanyName(event.target.value);
                        setAddErrors((current) => clearEmployerField(current, "companyName"));
                      }}
                    />
                    {addErrors.companyName ? (
                      <p id="companyName-error" className={styles.error} role="alert">
                        {addErrors.companyName}
                      </p>
                    ) : null}
                  </label>
                  <PostcodeFields
                    idPrefix="new-site"
                    draft={newSite}
                    errors={addErrors}
                    takenPostcodes={[]}
                    pending={pending}
                    onDraft={setNewSite}
                    onErrors={setAddErrors}
                  />
                </div>
                {addError ? (
                  <p className={styles.error} role="alert">
                    {addError}
                  </p>
                ) : null}
                <div className={styles.learnerActions}>
                  <button type="submit" className={styles.primaryBtn} disabled={pending}>
                    Add employer
                  </button>
                </div>
              </form>
            </article>
          </section>
        ) : null}

        <section className={styles.stack} aria-labelledby="employer-list-heading">
          <h2 id="employer-list-heading" className={styles.formGroupTitle}>
            Employers
          </h2>
          <label className={styles.registrySearch}>
            <span className={styles.registrySearchLabel}>Search employers</span>
            <input
              type="search"
              value={query}
              placeholder="Search by company, postcode, site, apprentice, or manager"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          {rows.length === 0 ? (
            <p className={styles.empty} role="status">
              No employers yet.
            </p>
          ) : visible.length === 0 ? (
            <p className={styles.empty} role="status">
              No employers match this search.
            </p>
          ) : (
            <ul className={styles.pillList} data-employer-list="live">
              {visible.map((employer) => {
                const open = employer.employerId === openId;
                return (
                  <li
                    key={employer.employerId}
                    className={styles.employerBlock}
                    data-employer-id={employer.employerId}
                  >
                    <button
                      type="button"
                      className={`${styles.pillRow} ${styles.employerRow} ${styles.rowButton}`}
                      aria-expanded={open}
                      onClick={() => toggle(employer)}
                    >
                      <span className={styles.pillName}>{employer.companyName}</span>
                      <span className={styles.pillMeta}>
                        <span className={styles.assignedId}>{employer.employerId}</span>
                        <span>{employerSummary(employer)}</span>
                      </span>
                    </button>
                    {open && openEmployer ? (
                      <EmployerDetailEditor
                        key={openEmployer.employerId}
                        employer={openEmployer}
                        canWrite={canWrite}
                        placementHref={(gtaId) => apprenticeLearnerPath(workspace, gtaId)}
                        onEmployer={(next) => replace(openEmployer.employerId, next)}
                      />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </ApprenticePageShell>
  );
}
