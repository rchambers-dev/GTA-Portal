"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { EmployerListItem } from "../domain/employer-record";
import { apprenticeLearnerPath } from "../domain/apprentice-tutor";
import { EmployerDetailEditor } from "./EmployerDetailEditor";
import styles from "./employer-slide-over.module.css";

function useClientPortal(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

/**
 * Employer editor in a right-hand drawer. Search closes by returning to the
 * same results. The learner page closes in place and keeps the open tab.
 */
export function EmployerDetailDrawer({
  employer,
  loadError,
  requestedId,
  canWrite,
  placementHref,
  placementWorkspace,
  closeHref,
  onClose,
  context,
}: {
  employer: EmployerListItem | null;
  loadError: string | null;
  requestedId: string;
  canWrite: boolean;
  /** Built on the client. Server pages pass placementWorkspace instead. */
  placementHref?: (gtaId: string) => string;
  placementWorkspace?: "administration" | "management" | "staff";
  closeHref?: string;
  onClose?: () => void;
  context: "search" | "learner";
}) {
  const router = useRouter();
  const portal = useClientPortal();
  const [current, setCurrent] = useState(employer);
  const [seen, setSeen] = useState(employer);
  if (seen !== employer) {
    setSeen(employer);
    setCurrent(employer);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (onClose) onClose();
      else if (closeHref) router.push(closeHref);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [closeHref, onClose, router]);

  const shown = current;
  const title = shown?.companyName || "Employer";
  const titleId = `employer-slide-title-${requestedId || context}`;
  const node = (
    <>
      {closeHref ? (
        <a className={styles.backdrop} href={closeHref} aria-label="Close" data-employer-backdrop="true" />
      ) : (
        <button type="button" className={styles.backdrop} aria-label="Close" data-employer-backdrop="true" onClick={onClose} />
      )}
      <aside
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        id="employer-slide-over"
        data-employer-slideover={context}
        data-search-panel={context === "search" ? (shown ? "employer" : "missing") : undefined}
        data-search-employer={shown?.employerId}
      >
        <header className={styles.head}>
          <div>
            <p className={styles.kicker}>Employer</p>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {shown ? <p className={styles.meta}>{shown.employerId}</p> : null}
          </div>
          {closeHref ? (
            <a className={styles.close} href={closeHref} aria-label="Close" data-employer-close="true">
              <span aria-hidden="true">×</span>
            </a>
          ) : (
            <button type="button" className={styles.close} aria-label="Close" data-employer-close="true" onClick={onClose}>
              <span aria-hidden="true">×</span>
            </button>
          )}
        </header>
        <div className={styles.body}>
          {loadError ? (
            <p className={styles.warn} role="alert">
              {loadError}
            </p>
          ) : null}
          {!shown && !loadError ? (
            <p className={styles.warn} role="alert">
              {requestedId ? `No employer has the ID ${requestedId}.` : "Employer details could not be loaded."}
            </p>
          ) : null}
          {shown && !canWrite ? (
            <p className={styles.note} role="status">
              You can view this employer. Only Administrator and Management can change it.
            </p>
          ) : null}
          {shown ? (
            <EmployerDetailEditor
              employer={shown}
              canWrite={canWrite}
              placementHref={
                placementHref ??
                ((gtaId) => apprenticeLearnerPath(placementWorkspace ?? "administration", gtaId))
              }
              onEmployer={setCurrent}
            />
          ) : null}
        </div>
      </aside>
    </>
  );

  if (portal && typeof document !== "undefined") return createPortal(node, document.body);
  return node;
}
