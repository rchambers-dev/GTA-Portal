"use client";

import Link from "next/link";
import { ApprenticeProgrammePanel } from "@/features/administration/screens/ApprenticeProgrammePanel";
import {
  EmailEditor,
  PhoneEditor,
  TutorPanel,
} from "@/features/administration/screens/ApprenticeContactEditors";
import { employmentSiteLabel } from "@/features/administration/domain/employer-record";
import type { ApprenticeProgrammePage } from "@/features/administration/domain/apprentice-programme";
import type { ApprenticeLearnerPage } from "@/features/administration/domain/apprentice-tutor-repository";
import styles from "./search.module.css";

export function SearchApprenticePanel({
  page,
  programme,
  canEdit,
  canAssignTutor,
  employerHref,
}: {
  page: ApprenticeLearnerPage;
  programme: ApprenticeProgrammePage;
  canEdit: boolean;
  canAssignTutor: boolean;
  employerHref: string | null;
}) {
  const apprentice = page.apprentice;
  if (!apprentice) {
    return (
      <p className={styles.hint} role="status">
        {page.loadError ?? `No apprentice has the GTA ID ${page.requestedId}.`}
      </p>
    );
  }
  const employment = page.currentEmployment;

  return (
    <div className={styles.record} data-search-panel="apprentice" data-search-gta={apprentice.gtaId}>
      {page.loadError ? (
        <p className={styles.warn} role="alert">
          {page.loadError}
        </p>
      ) : null}
      {canEdit ? null : (
        <p className={styles.hint} role="status">
          You can view this apprentice. Only Administrator and Management can change the record.
        </p>
      )}
      <header className={styles.recordHead}>
        <p className={styles.kicker}>Apprentice</p>
        <h2 className={styles.recordTitle}>{apprentice.name}</h2>
        <p className={styles.meta}>
          {apprentice.gtaId} · {apprentice.statusLabel}
        </p>
      </header>

      <section className={styles.recordCard} aria-labelledby="search-placement-heading">
        <h3 id="search-placement-heading" className={styles.recordHeading}>
          Placement
        </h3>
        <dl className={styles.facts}>
          <dt>Employer</dt>
          <dd>
            {employment && employerHref ? (
              <Link
                className={styles.switch}
                href={employerHref}
                data-search-employer-link={employment.employerId ?? ""}
                data-learner-employer={employment.companyName}
              >
                {employment.companyName}
              </Link>
            ) : (
              <span data-learner-employer={employment?.companyName ?? ""}>
                {employment?.companyName ?? "No current employer"}
              </span>
            )}
          </dd>
          <dt>Site</dt>
          <dd data-learner-site={employment?.postcode ?? ""}>
            {employment ? employmentSiteLabel(employment) || "No site" : "No site"}
          </dd>
          <dt>Manager</dt>
          <dd data-learner-manager={employment?.managerName ?? ""}>
            {employment?.managerName || "No manager"}
          </dd>
        </dl>
      </section>

      <section className={styles.recordCard} aria-labelledby="search-contact-heading">
        <h3 id="search-contact-heading" className={styles.recordHeading}>
          Contact
        </h3>
        {canEdit ? (
          <>
            <EmailEditor gtaId={apprentice.gtaId} email={apprentice.email} />
            <PhoneEditor gtaId={apprentice.gtaId} phone={apprentice.phone} />
          </>
        ) : (
          <dl className={styles.facts}>
            <dt>Email</dt>
            <dd data-learner-email={apprentice.email ?? ""}>{apprentice.email || "No email"}</dd>
            <dt>Phone</dt>
            <dd data-learner-phone={apprentice.phone ?? ""}>{apprentice.phone || "No phone"}</dd>
          </dl>
        )}
      </section>

      <TutorPanel
        gtaId={apprentice.gtaId}
        canAssign={canAssignTutor}
        currentTutor={page.currentTutor}
        tutorHistory={page.tutorHistory}
        tutorOptions={page.tutorOptions}
      />

      <ApprenticeProgrammePanel canManage={canEdit} apprentice={apprentice} programme={programme} />
    </div>
  );
}
