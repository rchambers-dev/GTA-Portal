"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { apprenticeLearnerPath } from "@/features/administration/domain/apprentice-tutor";
import { CYCLE_STEPS } from "../domain/cycle";
import { peersFor, type CycleLearner, type CyclePage } from "../domain/cycle-view";
import { releaseReviewToTutorAction, signSafeguardingAction } from "./cycle-actions";
import styles from "./cycle.module.css";
import { Select } from "@/components/ui/Select";

function signCountLabel(count: number) {
  return `Sign ${count} ${count === 1 ? "apprentice" : "apprentices"}`;
}

export function CycleView({
  workspace,
  page,
}: {
  workspace: "administration" | "management";
  page: CyclePage;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [tutor, setTutor] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [accordion, setAccordion] = useState<{ key: string; open: string | null }>({ key: "", open: null });
  const [signing, setSigning] = useState<CycleLearner | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return page.learners.filter((learner) => {
      if (tutor !== "all" && learner.tutor !== tutor) return false;
      if (!needle) return true;
      return [learner.name, learner.tutor, learner.company, learner.postcode].join(" ").toLowerCase().includes(needle);
    });
  }, [page.learners, query, tutor]);

  const nameColumn = useMemo(() => {
    const longest = page.learners.reduce((max, learner) => Math.max(max, learner.name.length), 8);
    const width = Math.min(Math.max(longest + 1, 12), 28);
    return `${width}ch`;
  }, [page.learners]);

  const groups = CYCLE_STEPS.map((step) => ({
    ...step,
    rows: filtered.filter((learner) => learner.stepId === step.id),
  }));
  const visibleKey = `${query}\0${tutor}`;
  const firstWithLearners = groups.find((group) => group.rows.length > 0)?.id ?? null;
  const openSection =
    accordion.key === visibleKey
      ? accordion.open
      : accordion.open && groups.some((group) => group.id === accordion.open)
        ? accordion.open
        : firstWithLearners;

  function toggleSection(id: string) {
    setAccordion({ key: visibleKey, open: openSection === id ? null : id });
  }

  function openSign(learner: CycleLearner) {
    setError("");
    setSigning(learner);
    setPicked([learner.gtaId]);
  }

  async function confirmSign() {
    if (!signing) return;
    setBusy(true);
    setError("");
    const result = await signSafeguardingAction({ gtaIds: picked });
    setBusy(false);
    if (!result.ok) {
      setError(result.formError);
      return;
    }
    setSigning(null);
    router.refresh();
  }

  return (
    <div className={styles.page} style={{ ["--cycle-name" as string]: nameColumn }}>
      <header className={styles.head}>
        <h1>Review cycle</h1>
        <p>Search a name, tutor, company or postcode.</p>
      </header>
      {page.loadError ? <p className={styles.error} role="alert">{page.loadError}</p> : null}
      {page.loadError ? null : (
      <>
      {notice ? <p className={styles.error} role="status">{notice}</p> : null}
      <div className={styles.tools}>
        <input
          className={styles.search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search a name, tutor, company or postcode"
          aria-label="Search learners"
        />
        <Select className={styles.select} value={tutor} onChange={(event) => setTutor(event)} aria-label="All tutors">
          <option value="all">All tutors</option>
          {(page.tutors.includes("No tutor set") ? page.tutors : [...page.tutors, "No tutor set"]).map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </Select>
        <span className={styles.count}>{filtered.length} learners</span>
      </div>
      {!filtered.length ? <p className={styles.emptyStep}>No learners match that search.</p> : null}
      <div className={styles.sections}>
      {groups.filter((group) => group.rows.length > 0).map((group) => {
        const sectionOpen = openSection === group.id;
        return (
        <section key={group.id} className={sectionOpen ? styles.group : `${styles.group} ${styles.groupClosed}`}>
          <h2 className={styles.groupHead}>
            <button
              type="button"
              className={styles.groupToggle}
              aria-expanded={sectionOpen}
              onClick={() => toggleSection(group.id)}
            >
              <span className={sectionOpen ? styles.groupChevronOpen : styles.groupChevron} aria-hidden="true">▸</span>
              {group.label}
              <span className={styles.badge}>{group.rows.length}</span>
            </button>
          </h2>
          {sectionOpen && group.rows.length === 0 ? (
            <p className={styles.emptyStep}>No learners at this step</p>
          ) : null}
          {sectionOpen && group.rows.length > 0 ? group.rows.map((learner) => {
            const expanded = openId === learner.gtaId;
            return (
              <article key={learner.gtaId} className={styles.row}>
                <div className={styles.line}>
                  <button
                    type="button"
                    className={styles.expand}
                    aria-expanded={expanded}
                    aria-label={expanded ? `Hide ${learner.name}` : `Show ${learner.name}`}
                    onClick={() => setOpenId(expanded ? null : learner.gtaId)}
                  >
                    {expanded ? "▾" : "▸"}
                  </button>
                  <span className={styles.name} title={learner.name}>{learner.name}</span>
                  <button
                    type="button"
                    className={styles.reviewBtn}
                    onClick={() => router.push(`${apprenticeLearnerPath(workspace, learner.gtaId)}?tab=reviews`)}
                  >
                    {learner.reviewCountLabel}
                  </button>
                  <span
                    className={
                      learner.dueTone === "overdue"
                        ? `${styles.chip} ${styles.late}`
                        : learner.dueTone === "soon"
                          ? `${styles.chip} ${styles.current}`
                          : styles.chip
                    }
                  >
                    {learner.dueChip}
                  </span>
                  <span className={styles.chip}>{learner.stepLabel}</span>
                  <span className={styles.grow} />
                  {learner.stepId === "waiting" && learner.packId ? (
                    <button
                      type="button"
                      className={styles.signBtn}
                      disabled={!learner.tutorId || sending === learner.gtaId}
                      title={learner.tutorId ? "Send this review to the tutor now" : "Set a tutor before sending this review"}
                      onClick={() => {
                        if (!learner.packId) return;
                        setNotice("");
                        setSending(learner.gtaId);
                        void releaseReviewToTutorAction({ packId: learner.packId }).then((result) => {
                          setSending(null);
                          if (!result.ok) {
                            setNotice(result.formError);
                            return;
                          }
                          setNotice(`${learner.name} was sent to ${learner.tutor}.`);
                          router.refresh();
                        });
                      }}
                    >
                      {sending === learner.gtaId ? "Sending…" : "Send to tutor"}
                    </button>
                  ) : null}
                  {learner.signedLabel ? (
                    <span className={styles.signed}>{learner.signedLabel}</span>
                  ) : (
                    <button type="button" className={styles.signBtn} onClick={() => openSign(learner)}>
                      Sign safeguarding
                    </button>
                  )}
                </div>
                {expanded ? (
                  <div className={styles.steps}>
                    {learner.steps.map((step) => (
                      <div
                        key={step.id}
                        className={`${styles.step} ${
                          step.tone === "done"
                            ? styles.toneDone
                            : step.tone === "current"
                              ? styles.toneCurrent
                              : step.tone === "late"
                                ? styles.toneLate
                                : ""
                        }`}
                      >
                        <strong>{step.label}</strong>
                        <span>{step.detail}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </article>
            );
          }) : null}
        </section>
        );
      })}
      </div>
      {signing ? (
        <div className={styles.popup} role="presentation">
          <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="sign-title">
            <h2 id="sign-title">Sign safeguarding</h2>
            <p>
              Today is recorded against each ticked apprentice. Only learners with the same manager and the same programme are listed. This cannot be undone.
            </p>
            <div className={styles.checks}>
              <label>
                <input type="checkbox" checked disabled={signing.signedOn != null} readOnly />
                <span>{signing.name}</span>
              </label>
              {peersFor(signing, page.learners).map((peer) => (
                <label key={peer.gtaId} className={peer.signedOn ? styles.locked : undefined}>
                  <input
                    type="checkbox"
                    disabled={Boolean(peer.signedOn)}
                    checked={Boolean(peer.signedOn) || picked.includes(peer.gtaId)}
                    onChange={(event) => {
                      setPicked((current) =>
                        event.target.checked ? [...current, peer.gtaId] : current.filter((id) => id !== peer.gtaId),
                      );
                    }}
                  />
                  <span>
                    {peer.name}
                    {peer.signedOn ? ` · ${peer.signedLabel}` : ""}
                  </span>
                </label>
              ))}
            </div>
            {error ? <p className={styles.error} role="alert">{error}</p> : null}
            <div className={styles.actions}>
              <button type="button" className={styles.cancel} onClick={() => setSigning(null)}>Cancel</button>
              <button type="button" className={styles.confirm} disabled={busy} onClick={confirmSign}>
                {signCountLabel(picked.filter((id) => {
                  const person = id === signing.gtaId ? signing : page.learners.find((learner) => learner.gtaId === id);
                  return person && !person.signedOn;
                }).length)}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      </>
      )}
    </div>
  );
}
