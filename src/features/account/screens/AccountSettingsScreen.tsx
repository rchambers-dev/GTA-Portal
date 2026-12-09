"use client";

import { useEffect, useState } from "react";
import { logoutAction } from "@/app/logout/actions";
import type { ReviewerTimeOff } from "@/features/reviews/domain/reviewer-time-off";
import { TimeOffPanel } from "@/features/reviews/screens/TimeOffPanel";
import layout from "@/features/reviews/screens/plan.module.css";
import { ACCOUNT_TABS, type AccountTab } from "../account-tabs";
import styles from "./account-settings.module.css";

export function AccountSettingsScreen({
  name,
  email,
  role,
  viewerId,
  today,
  entries,
  canWrite,
  initialTab,
}: {
  name: string;
  email: string;
  role: string;
  viewerId: string;
  today: string;
  entries: ReviewerTimeOff[];
  canWrite: boolean;
  initialTab: AccountTab;
}) {
  const [tab, setTab] = useState<AccountTab>(initialTab);

  useEffect(() => {
    const previous = document.title;
    document.title = "Account settings · GTA Apprenticeship Portal";
    return () => {
      document.title = previous;
    };
  }, []);

  function select(next: AccountTab) {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "profile") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    const nextUrl = `${url.pathname}${url.search}`;
    window.history.replaceState(null, "", nextUrl);
  }

  return (
    <div className={layout.settingsPage}>
      <h1 className={layout.srOnly}>Account settings</h1>
      <nav className={layout.settingsNav} aria-label="Account settings">
        {ACCOUNT_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={tab === item.id ? layout.settingsOn : layout.settingsTab}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => select(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <div className={layout.settingsMain}>
        <h2 className={layout.srOnly}>{ACCOUNT_TABS.find((item) => item.id === tab)?.label}</h2>
        {tab === "profile" ? (
          <section aria-label="Profile">
            <h2>Profile</h2>
            <div className={styles.profileDetails}>
              <p className={styles.profileName}>{name || "Signed in"}</p>
              {role ? <p className={layout.meta}>{role}</p> : null}
              <p>{email}</p>
            </div>
            <form action={logoutAction}>
              <button type="submit" className={layout.solid}>Sign out</button>
            </form>
          </section>
        ) : null}
        {tab === "time-off" ? (
          <TimeOffPanel today={today} viewerId={viewerId} entries={entries} canWrite={canWrite} />
        ) : null}
        {tab === "accessibility" ? <AccessibilityPanel /> : null}
        {tab === "feedback" ? <FeedbackPanel /> : null}
      </div>
    </div>
  );
}

function AccessibilityPanel() {
  const [text, setText] = useState("default");
  const [font, setFont] = useState("outfit");
  const [theme, setTheme] = useState("default");
  useEffect(() => {
    document.documentElement.dataset.text = text;
    document.documentElement.dataset.font = font;
    document.documentElement.dataset.theme = theme;
  }, [text, font, theme]);
  return (
    <section aria-label="Accessibility">
      <h2>Text size</h2>
      <p className={layout.meta}>Make the words on screen bigger if they are hard to read.</p>
      <div className={layout.presets}>
        {[["default", "Default"], ["large", "Large"], ["xl", "Extra large"]].map(([value, label]) => (
          <button key={value} type="button" className={text === value ? layout.choiceOn : layout.pill} onClick={() => setText(value)}>{label}</button>
        ))}
      </div>
      <h2>Text font</h2>
      <p className={layout.meta}>Pick a font that is easier for you to read.</p>
      <div className={layout.presets}>
        {[["outfit", "Outfit"], ["system", "System"], ["verdana", "Verdana"], ["atkinson", "Atkinson"], ["georgia", "Georgia"]].map(([value, label]) => (
          <button key={value} type="button" className={font === value ? layout.choiceOn : layout.pill} onClick={() => setFont(value)}>{label}</button>
        ))}
      </div>
      <h2>Colour scheme</h2>
      <p className={layout.meta}>Change the colours across the whole app.</p>
      <div className={layout.presets}>
        {[["default", "Warm"], ["calm", "Calm"], ["dark", "Dark"], ["contrast", "High contrast"]].map(([value, label]) => (
          <button key={value} type="button" className={theme === value ? layout.choiceOn : layout.pill} onClick={() => setTheme(value)}>{label}</button>
        ))}
      </div>
    </section>
  );
}

function FeedbackPanel() {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <section aria-label="Feedback">
      <h2>Suggest an improvement</h2>
      <p className={layout.meta}>Tell us what would make the Portal easier. We read these and use them to improve the app.</p>
      {message ? <p role="status">{message}</p> : null}
      <form
        className={layout.inline}
        onSubmit={(event) => {
          event.preventDefault();
          setMessage("Suggestions are not stored in the Portal yet.");
        }}
      >
        <label>
          Your suggestion
          <textarea rows={7} maxLength={2000} required placeholder="e.g. The date picker is hard to use on a phone because…" />
        </label>
        <button type="submit" className={layout.solid}>Send suggestion</button>
      </form>
    </section>
  );
}
