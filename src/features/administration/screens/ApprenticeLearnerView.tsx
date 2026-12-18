"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ApprenticePageShell } from "@/features/apprentice-portal/components/ApprenticePageShell";
import type { ApprenticeProgrammePage } from "../domain/apprentice-programme";
import type { ApprenticePlacementPage } from "../domain/apprentice-placement";
import type { LearnerExitPage } from "../domain/learner-exit";
import { ApprenticeProgrammePanel } from "./ApprenticeProgrammePanel";
import { EmailEditor, PhoneEditor, TutorPanel } from "./ApprenticeContactEditors";
import { EmployerDetailDrawer } from "./EmployerDetailDrawer";
import { LearnerEmployerPanel } from "./LearnerEmployerPanel";
import { LearnerExitPanel } from "./LearnerExitPanel";
import type { ApprenticeLearnerPage } from "../domain/apprentice-tutor-repository";
import { LearnerReviewsPanel } from "@/features/reviews/screens/LearnerReviewsPanel";
import type { LearnerReviews } from "@/features/reviews/domain/cycle-view";
import {
  employmentSiteLabel,
  type CurrentApprenticeEmployment,
  type EmployerListItem,
} from "../domain/employer-record";
import {
  LEARNER_SECTIONS,
  addApprenticePath,
  apprenticeLearnerPath,
  displayRequestedId,
  learnerSectionFromQuery,
  learnerSectionHref,
  type ApprenticeLearnerRecord,
} from "../domain/apprentice-tutor";
import styles from "./admin-pages.module.css";

export function ApprenticeLearnerView({
  workspace,
  canAssign,
  canManageProgramme,
  canEditEmployers,
  page,
  programme,
  exits,
  placements,
  reviews,
  employerRecord = null,
  employerLoadError = null,
  initialEmployerPanel = false,
}: {
  workspace: "administration" | "management" | "staff";
  canAssign: boolean;
  canManageProgramme: boolean;
  canEditEmployers: boolean;
  page: ApprenticeLearnerPage;
  programme: ApprenticeProgrammePage | null;
  exits: LearnerExitPage;
  placements: ApprenticePlacementPage;
  reviews: LearnerReviews | null;
  employerRecord?: EmployerListItem | null;
  employerLoadError?: string | null;
  /** Opens the employer drawer on first render. The live page starts closed. */
  initialEmployerPanel?: boolean;
}) {
  const pathname = usePathname() ?? apprenticeLearnerPath(workspace, page.requestedId);
  const searchParams = useSearchParams();
  const section = learnerSectionFromQuery(searchParams.get("tab"));
  const [employerPanel, setEmployerPanel] = useState(initialEmployerPanel);
  const employerId =
    page.currentEmployment?.employerId?.trim() ||
    placements.current.find((row) => row.employerId)?.employerId?.trim() ||
    "";
  const openEmployer = employerId ? () => setEmployerPanel(true) : undefined;
  const drawerEmployer = employerRecord && employerRecord.employerId === employerId ? employerRecord : null;
  const basePath = pathname.split("?")[0] || apprenticeLearnerPath(workspace, page.requestedId);
  const listHref = workspace === "staff" ? "/staff/search" : addApprenticePath(workspace);
  const apprentice = page.apprentice;

  return (
    <ApprenticePageShell
      eyebrow="Apprentice"
      title={apprentice?.name ?? "Apprentice"}
      description={
        apprentice
          ? `${apprentice.gtaId} · ${apprentice.programmeLabel} · ${apprentice.statusLabel}`
          : page.loadError ??
            `No apprentice has the GTA ID ${displayRequestedId(page.requestedId)}.`
      }
      actions={
        <Link className={styles.secondaryBtn} href={listHref}>
          All apprentices
        </Link>
      }
    >
      <div className={styles.stack} data-learner-page="live">
        {page.loadError ? (
          <p className={styles.error} role="alert">
            {page.loadError}
          </p>
        ) : null}

        {apprentice ? (
          <>
            <nav className={styles.tabRow} aria-label="Learner sections">
              {LEARNER_SECTIONS.map((item) => {
                const active = item.id === section;
                return (
                  <Link
                    key={item.id}
                    href={learnerSectionHref(basePath, item.id)}
                    className={active ? styles.tabActive : styles.tab}
                    aria-current={active ? "page" : undefined}
                    data-learner-tab={item.id}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            {section === "tutor" ? (
              <TutorPanel
                gtaId={apprentice.gtaId}
                canAssign={canAssign}
                currentTutor={page.currentTutor}
                tutorHistory={page.tutorHistory}
                tutorOptions={page.tutorOptions}
              />
            ) : section === "employer" ? (
              <LearnerEmployerPanel
                canManage={canManageProgramme}
                canEditEmployers={canEditEmployers}
                gtaId={apprentice.gtaId}
                placements={placements}
                onEditEmployer={openEmployer}
              />
            ) : section === "reviews" ? (
              reviews ? (
                <LearnerReviewsPanel reviews={reviews} canChangeReviewer={canManageProgramme} />
              ) : (
                <p className={styles.error} role="alert">
                  Reviews could not be loaded.
                </p>
              )
            ) : section === "programme" ? (
              programme ? (
                <ApprenticeProgrammePanel
                  canManage={canManageProgramme}
                  apprentice={apprentice}
                  programme={programme}
                />
              ) : (
                <p className={styles.error} role="alert">
                  Programme details could not be loaded.
                </p>
              )
            ) : (
              <>
                <OverviewPanel
                  apprentice={apprentice}
                  canEdit={canManageProgramme}
                  employment={page.currentEmployment}
                  employerHref={learnerSectionHref(basePath, "employer")}
                />
                <LearnerExitPanel
                  canManage={canManageProgramme}
                  gtaId={apprentice.gtaId}
                  exits={exits}
                />
              </>
            )}
            {employerPanel && employerId ? (
              <EmployerDetailDrawer
                employer={drawerEmployer}
                loadError={drawerEmployer ? null : employerLoadError}
                requestedId={employerId}
                canWrite={canEditEmployers}
                placementHref={(gtaId) => apprenticeLearnerPath(workspace, gtaId)}
                onClose={() => setEmployerPanel(false)}
                context="learner"
              />
            ) : null}
          </>
        ) : (
          <p className={styles.empty} role="status">
            {page.loadError
              ? "This apprentice could not be opened."
              : `No apprentice has the GTA ID ${displayRequestedId(page.requestedId)}.`}
          </p>
        )}
      </div>
    </ApprenticePageShell>
  );
}

function OverviewPanel({
  apprentice,
  canEdit,
  employment,
  employerHref,
}: {
  apprentice: ApprenticeLearnerRecord;
  canEdit: boolean;
  employment: CurrentApprenticeEmployment | null;
  employerHref: string;
}) {
  const summary = employment
    ? `${employment.companyName} · ${employmentSiteLabel(employment)} · ${employment.managerName}`
    : "No current employer";
  return (
    <section className={styles.learnerCard} aria-labelledby="learner-overview-heading" data-learner-section="overview">
      <h2 id="learner-overview-heading" className={styles.formGroupTitle}>
        Details
      </h2>
      <dl className={styles.learnerFacts}>
        <dt>Name</dt>
        <dd>{apprentice.name}</dd>
        <dt>GTA ID</dt>
        <dd className={styles.assignedId} data-learner-gta-id={apprentice.gtaId}>
          {apprentice.gtaId}
        </dd>
        {apprentice.sourceCandidateId ? (
          <>
            <dt>Applicant ID</dt>
            <dd data-source-candidate-id={apprentice.sourceCandidateId}>{apprentice.sourceCandidateId}</dd>
          </>
        ) : null}
        <dt>Status</dt>
        <dd data-learner-status={apprentice.statusLabel}>{apprentice.statusLabel}</dd>
        <dt>Email</dt>
        <dd data-learner-email={apprentice.email ?? ""}>{apprentice.email || "No email"}</dd>
        <dt>Phone</dt>
        <dd data-learner-phone={apprentice.phone ?? ""}>{apprentice.phone || "No phone"}</dd>
        <dt>Employer</dt>
        <dd>
          <Link
            className={styles.placementLink}
            href={employerHref}
            data-learner-employer={employment?.companyName ?? ""}
            data-learner-site={employment?.postcode ?? ""}
            data-learner-manager={employment?.managerName ?? ""}
          >
            {summary}
          </Link>
        </dd>
      </dl>
      {canEdit ? (
        <>
          <EmailEditor gtaId={apprentice.gtaId} email={apprentice.email} />
          <PhoneEditor gtaId={apprentice.gtaId} phone={apprentice.phone} />
        </>
      ) : null}
    </section>
  );
}
