"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Select } from "@/components/ui";
import { ApprenticePageShell } from "@/features/apprentice-portal/components/ApprenticePageShell";
import {
  apprenticeLearnerPath,
  apprenticeListWorkspace,
  formatTutorDate,
} from "../domain/apprentice-tutor";
import { addEmployerAction, renameEmployerAction } from "./employer-actions";
import {
  EmployerManagersEditor,
  EmployerSitesEditor,
  PostcodeFields,
  clearEmployerField,
  type SiteDraft,
} from "./EmployerRecordEditors";
import {
  employerMatchesQuery,
  employerSummary,
  placementLocation,
  placementManagerLabel,
  placementPostcode,
  placementsForSite,
  siteChoiceLabel,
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
  const pathname = usePathname() ?? "/administration/onboarding/employer";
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
  const [nameDraft, setNameDraft] = useState(
    () => employers.find((employer) => employer.employerId === initialOpenId)?.companyName ?? "",
  );
  const [nameError, setNameError] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);

  if (loaded !== employers) {
    setLoaded(employers);
    setRows(employers);
  }

  const visible = rows.filter((employer) => employerMatchesQuery(employer, query));
  const openEmployer = rows.find((employer) => employer.employerId === openId) ?? null;

  function toggle(employer: EmployerListItem) {
    if (openId === employer.employerId) {
      setOpenId(null);
      return;
    }
    setOpenId(employer.employerId);
    setNameDraft(employer.companyName);
    setNameError(null);
    setPanelError(null);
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
    setNameDraft(result.value.companyName);
    setNameError(null);
    setPanelError(null);
  }

  async function onRename(event: FormEvent<HTMLFormElement>, employer: EmployerListItem) {
    event.preventDefault();
    setPanelError(null);
    const parsed = validateCompanyName(nameDraft);
    if (!parsed.ok) {
      setNameError(parsed.fieldErrors.companyName ?? "Enter a company name.");
      return;
    }
    if (parsed.companyName === employer.companyName) {
      setNameError(null);
      return;
    }
    setNameError(null);
    const result = await run(() =>
      renameEmployerAction({
        employerId: employer.employerId,
        companyName: parsed.companyName,
      }),
    );
    if (!result || result.ok === false) {
      if (result && !result.ok) {
        setNameError(result.fieldErrors.companyName ?? null);
        setPanelError(result.formError);
      }
      return;
    }
    replace(employer.employerId, { ...employer, companyName: result.value.companyName });
    setNameDraft(result.value.companyName);
  }

  return (
    <ApprenticePageShell
      eyebrow="Onboarding"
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
                      <EmployerEditor
                        employer={openEmployer}
                        workspace={workspace}
                        canWrite={canWrite}
                        pending={pending}
                        nameDraft={nameDraft}
                        nameError={nameError}
                        panelError={panelError}
                        onNameDraft={setNameDraft}
                        onClearNameError={() => setNameError(null)}
                        onRename={(event) => onRename(event, openEmployer)}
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

function EmployerEditor({
  employer,
  workspace,
  canWrite,
  pending,
  nameDraft,
  nameError,
  panelError,
  onNameDraft,
  onClearNameError,
  onRename,
  onEmployer,
}: {
  employer: EmployerListItem;
  workspace: "administration" | "management";
  canWrite: boolean;
  pending: boolean;
  nameDraft: string;
  nameError: string | null;
  panelError: string | null;
  onNameDraft: (value: string) => void;
  onClearNameError: () => void;
  onRename: (event: FormEvent<HTMLFormElement>) => void;
  onEmployer: (employer: EmployerListItem) => void;
}) {
  return (
    <div className={styles.panel} data-employer-detail={employer.employerId}>
      {canWrite ? (
        <form onSubmit={onRename} noValidate>
          <label className={styles.learnerField} data-entry-field="editCompanyName">
            <span>
              Company name <em className={styles.fieldRequired}>required</em>
            </span>
            <input
              type="text"
              value={nameDraft}
              required
              disabled={pending}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? "edit-company-error" : undefined}
              onChange={(event) => {
                onNameDraft(event.target.value);
                onClearNameError();
              }}
            />
            {nameError ? (
              <p id="edit-company-error" className={styles.error} role="alert">
                {nameError}
              </p>
            ) : null}
          </label>
          <div className={styles.learnerActions}>
            <button type="submit" className={styles.secondaryBtn} disabled={pending}>
              Save name
            </button>
          </div>
        </form>
      ) : null}

      {panelError ? (
        <p className={styles.error} role="alert">
          {panelError}
        </p>
      ) : null}

      <EmployerSitesEditor employer={employer} canWrite={canWrite} onEmployer={onEmployer} />
      <EmployerManagersEditor employer={employer} canWrite={canWrite} onEmployer={onEmployer} />

      <ApprenticesSection employer={employer} workspace={workspace} />
    </div>
  );
}

function ApprenticesSection({
  employer,
  workspace,
}: {
  employer: EmployerListItem;
  workspace: "administration" | "management";
}) {
  const [siteId, setSiteId] = useState("");
  const current = placementsForSite(employer.placements, siteId);
  const past = placementsForSite(employer.pastPlacements, siteId);
  const atSite = Boolean(siteId);

  return (
    <section className={styles.stack} aria-labelledby={`apprentices-${employer.employerId}`}>
      <h3 id={`apprentices-${employer.employerId}`} className={styles.formGroupTitle}>
        Apprentices
      </h3>
      <div className={styles.learnerField} data-apprentice-filter="site">
        <span>Site</span>
        <Select
          aria-label="Site"
          value={siteId}
          placeholder="All sites"
          options={[
            { value: "", label: "All sites" },
            ...employer.sites.map((site) => ({ value: site.id, label: siteChoiceLabel(site) })),
          ]}
          onChange={setSiteId}
        />
      </div>
      <h4 className={styles.formGroupTitle}>Current apprentices</h4>
      {current.length === 0 ? (
        <p className={styles.empty} role="status">
          {atSite ? "No current apprentices at this site." : "No current apprentices."}
        </p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table} data-current-apprentices={employer.employerId}>
            <thead>
              <tr>
                <th>Learner</th>
                <th>GTA ID</th>
                <th>Postcode</th>
                <th>Location</th>
                <th>Manager</th>
                <th>Start</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {current.map((placement) => (
                <tr
                  key={placement.id}
                  data-current-apprentice={placement.gtaId}
                  data-placement-site={placement.siteId}
                >
                  <td>
                    <Link
                      className={styles.placementLink}
                      href={apprenticeLearnerPath(workspace, placement.gtaId)}
                    >
                      {placement.name}
                    </Link>
                  </td>
                  <td>{placement.gtaId}</td>
                  <td>{placementPostcode(placement, employer.sites)}</td>
                  <td>{placementLocation(placement, employer.sites)}</td>
                  <td>{placementManagerLabel(placement, employer.managers)}</td>
                  <td>{formatTutorDate(placement.startDate)}</td>
                  <td>{placement.statusLabel || "Status unavailable"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h4 className={styles.formGroupTitle}>Past apprentices</h4>
      {past.length === 0 ? (
        <p className={styles.empty} role="status">
          {atSite ? "No past apprentices at this site." : "No past apprentices."}
        </p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table} data-past-apprentices={employer.employerId}>
            <thead>
              <tr>
                <th>Learner</th>
                <th>GTA ID</th>
                <th>Postcode</th>
                <th>Location</th>
                <th>Manager</th>
                <th>Start</th>
                <th>End</th>
                <th>End reason</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {past.map((placement) => (
                <tr
                  key={placement.id}
                  data-past-apprentice={placement.gtaId}
                  data-placement-site={placement.siteId}
                >
                  <td>
                    <Link
                      className={styles.placementLink}
                      href={apprenticeLearnerPath(workspace, placement.gtaId)}
                    >
                      {placement.name}
                    </Link>
                  </td>
                  <td>{placement.gtaId}</td>
                  <td>{placementPostcode(placement, employer.sites)}</td>
                  <td>{placementLocation(placement, employer.sites)}</td>
                  <td>{placementManagerLabel(placement, employer.managers)}</td>
                  <td>{formatTutorDate(placement.startDate)}</td>
                  <td>{placement.endDate ? formatTutorDate(placement.endDate) : "No end date"}</td>
                  <td>{placement.endReason?.trim() || "No end reason"}</td>
                  <td>{placement.statusLabel || "Status unavailable"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

