"use client";

import { useEffect, useState } from "react";
import { accountSettingsPath, REVIEW_TABS, type ReviewTab } from "@/features/account/account-tabs";
import linkStyles from "@/features/account/screens/account-settings.module.css";
import type { PlanPageData } from "../domain/plan-repository";
import { savePlanSettingsAction } from "./plan-actions";
import { WeekLimitPanel, type WeekPreview } from "./WeekLimitPanel";
import styles from "./plan.module.css";

export function ReviewSettingsScreen({
  workspace,
  page,
  initialTab = "plan",
  initialPreview = null,
}: {
  workspace: "administration" | "management";
  page: PlanPageData;
  initialTab?: ReviewTab;
  initialPreview?: WeekPreview | null;
}) {
  const [tab, setTab] = useState<ReviewTab>(initialTab);
  const [message, setMessage] = useState<string | null>(null);
  const [skipToday, setSkipToday] = useState(page.settings.skipToday);
  const [officePostcode, setOffice] = useState(page.settings.officePostcode);
  const [startTime, setStart] = useState(page.settings.startTime);
  const [callMinutes, setCall] = useState(page.settings.callMinutes);
  const [lunchStart, setLunch] = useState(page.settings.lunchStart);
  const [returnBy, setReturn] = useState(page.settings.returnBy);
  const [stayMinutes, setStay] = useState(page.settings.stayMinutes);
  const [emails, setEmails] = useState(page.settings.extraEmails.join(", "));
  const [hidden, setHidden] = useState(page.settings.hiddenTutorIds);
  const [outEnabled, setOut] = useState(page.settings.outEnabled);

  useEffect(() => {
    const previous = document.title;
    document.title = "Review settings · GTA Apprenticeship Portal";
    return () => {
      document.title = previous;
    };
  }, []);

  async function save(next: {
    skipToday?: boolean;
    officePostcode?: string;
    startTime?: string;
    callMinutes?: number;
    lunchStart?: string;
    returnBy?: string;
    stayMinutes?: number;
    extraEmails?: string;
    hiddenTutorIds?: string[];
    outEnabled?: boolean;
  }) {
    if (!page.canWrite) return;
    const result = await savePlanSettingsAction({
      skipToday: next.skipToday ?? skipToday,
      officePostcode: next.officePostcode ?? officePostcode,
      startTime: next.startTime ?? startTime,
      callMinutes: next.callMinutes ?? callMinutes,
      lunchStart: next.lunchStart ?? lunchStart,
      lunchMinutes: page.settings.lunchMinutes,
      returnBy: next.returnBy ?? returnBy,
      stayMinutes: next.stayMinutes ?? stayMinutes,
      extraEmails: next.extraEmails ?? emails,
      hiddenTutorIds: next.hiddenTutorIds ?? hidden,
      outEnabled: next.outEnabled ?? outEnabled,
    });
    setMessage(result.ok ? null : result.formError || "The settings could not be saved.");
  }

  return (
    <div className={styles.settingsPage}>
      <h1 className={styles.srOnly}>Settings</h1>
      <nav className={styles.settingsNav} aria-label="Review settings">
        {REVIEW_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={tab === item.id ? styles.settingsOn : styles.settingsTab}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <div className={tab === "limits" ? styles.limitsMain : styles.settingsMain}>
        <h2 className={styles.srOnly}>Review settings</h2>
        {message ? <p role="alert">{message}</p> : null}
        {tab === "plan" ? (
          <>
          <form
            className={`${styles.inline} ${styles.fields}`}
            onSubmit={(event) => {
              event.preventDefault();
              void save({});
            }}
          >
            <label className={styles.skipBar}>
              <input
                type="checkbox"
                checked={skipToday}
                onChange={(event) => {
                  setSkipToday(event.target.checked);
                  void save({ skipToday: event.target.checked });
                }}
              />
              <span className={styles.checkBox} aria-hidden="true" />
              Skip today and plan from tomorrow
            </label>
            <label>
              Office
              <input value={officePostcode} onChange={(event) => setOffice(event.target.value)} onBlur={() => void save({})} />
            </label>
            <label>
              Start
              <input type="time" value={startTime} onChange={(event) => { setStart(event.target.value); void save({ startTime: event.target.value }); }} />
            </label>
            <label>
              Calls before start (min)
              <input type="number" min={0} max={60} step={5} value={callMinutes} onChange={(event) => { const value = Number(event.target.value); setCall(value); void save({ callMinutes: value }); }} />
            </label>
            <label>
              Lunch
              <input type="time" value={lunchStart} onChange={(event) => { setLunch(event.target.value); void save({ lunchStart: event.target.value }); }} />
            </label>
            <label>
              Back by
              <input type="time" value={returnBy} onChange={(event) => { setReturn(event.target.value); void save({ returnBy: event.target.value }); }} />
            </label>
            <label>
              Stay (min)
              <input type="number" min={15} max={120} step={5} value={stayMinutes} onChange={(event) => { const value = Number(event.target.value); setStay(value); void save({ stayMinutes: value }); }} />
            </label>
            <label>
              Extra email addresses
              <input value={emails} placeholder="e.g. colleague@gta.ac.uk, office@gta.ac.uk" onChange={(event) => setEmails(event.target.value)} onBlur={() => void save({})} />
            </label>
            <div className={styles.tutorBlock}>
              <h2>Hide a tutor’s reviews</h2>
              <p className={styles.meta}>Tick a tutor to take their reviews off Need booking and the planner. Booked or verified people stay where they are.</p>
              <div className={styles.tutorList}>
              {page.tutors.map((tutor) => (
                <label key={tutor.name} className={styles.tutorCard}>
                  <input
                    type="checkbox"
                    checked={Boolean(tutor.id) && hidden.includes(tutor.id)}
                    disabled={!tutor.id || !page.canWrite}
                    onChange={(event) => {
                      if (!tutor.id) return;
                      const next = event.target.checked ? [...hidden, tutor.id] : hidden.filter((id) => id !== tutor.id);
                      setHidden(next);
                      void save({ hiddenTutorIds: next });
                    }}
                  />
                  <span className={styles.checkBox} aria-hidden="true" />
                  <span className={styles.tutorCopy}>
                    <strong>{tutor.name}</strong>
                    <span className={styles.meta}>{tutor.department}</span>
                  </span>
                </label>
              ))}
              </div>
            </div>
          </form>
          <p className={styles.meta}>
            Your time off is set in <a className={linkStyles.link} href={accountSettingsPath(workspace, "time-off")}>Account settings</a>.
          </p>
          </>
        ) : null}
        {tab === "out" ? (
          <label className={styles.outBox}>
            <input
              type="checkbox"
              checked={outEnabled}
              onChange={(event) => {
                setOut(event.target.checked);
                void save({ outEnabled: event.target.checked });
              }}
            />
            <span className={styles.checkBox} aria-hidden="true" />
            Use the Out page on visit days
          </label>
        ) : null}
        {tab === "limits" ? <WeekLimitPanel canWrite={page.canWrite} initialPreview={initialPreview} /> : null}
      </div>
    </div>
  );
}
