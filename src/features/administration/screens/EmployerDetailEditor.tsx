"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Select } from "@/components/ui";
import { formatTutorDate } from "../domain/apprentice-tutor";
import {
  placementLocation,
  placementManagerLabel,
  placementPostcode,
  placementsForSite,
  siteChoiceLabel,
  validateCompanyName,
  type EmployerListItem,
} from "../domain/employer-record";
import { renameEmployerAction } from "./employer-actions";
import { EmployerManagersEditor, EmployerSitesEditor } from "./EmployerRecordEditors";
import styles from "./admin-pages.module.css";

/**
 * Company name, sites, and managers from the employers page.
 * Each section keeps its own save. Apprentice names link wherever the caller says.
 */
export function EmployerDetailEditor({
  employer,
  canWrite,
  placementHref,
  onEmployer,
}: {
  employer: EmployerListItem;
  canWrite: boolean;
  placementHref: (gtaId: string) => string;
  onEmployer: (employer: EmployerListItem) => void;
}) {
  const router = useRouter();
  const signature = `${employer.employerId}\0${employer.companyName}`;
  const [nameFor, setNameFor] = useState(signature);
  const [nameDraft, setNameDraft] = useState(employer.companyName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (nameFor !== signature) {
    setNameFor(signature);
    setNameDraft(employer.companyName);
    setNameError(null);
    setPanelError(null);
  }

  async function onRename(event: FormEvent<HTMLFormElement>) {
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
    setPending(true);
    try {
      const result = await renameEmployerAction({
        employerId: employer.employerId,
        companyName: parsed.companyName,
      });
      if (!result.ok) {
        setNameError(result.fieldErrors.companyName ?? null);
        setPanelError(result.formError);
        return;
      }
      setNameDraft(result.value.companyName);
      onEmployer({ ...employer, companyName: result.value.companyName });
      router.refresh();
    } catch (error) {
      setPanelError(error instanceof Error ? error.message : "The change could not be saved.");
    } finally {
      setPending(false);
    }
  }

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
                setNameDraft(event.target.value);
                setNameError(null);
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
      <ApprenticesSection employer={employer} placementHref={placementHref} />
    </div>
  );
}

function ApprenticesSection({
  employer,
  placementHref,
}: {
  employer: EmployerListItem;
  placementHref: (gtaId: string) => string;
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
                    <Link className={styles.placementLink} href={placementHref(placement.gtaId)}>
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
                    <Link className={styles.placementLink} href={placementHref(placement.gtaId)}>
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
