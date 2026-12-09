export const ACCOUNT_TABS = [
  { id: "profile", label: "Profile" },
  { id: "time-off", label: "Time off" },
  { id: "accessibility", label: "Accessibility" },
  { id: "feedback", label: "Feedback" },
] as const;

export type AccountTab = (typeof ACCOUNT_TABS)[number]["id"];

export const REVIEW_TABS = [
  { id: "plan", label: "Plan" },
  { id: "out", label: "Out" },
  { id: "limits", label: "Limits" },
] as const;

export type ReviewTab = (typeof REVIEW_TABS)[number]["id"];

const MOVED_REVIEW_TABS: Record<string, AccountTab> = {
  account: "profile",
  profile: "profile",
  accessibility: "accessibility",
  feedback: "feedback",
  "time-off": "time-off",
  timeoff: "time-off",
};

/** Review settings tabs that now live on Account settings. */
export function accountTabFromReviewSettings(tab: string | undefined): AccountTab | null {
  if (!tab) return null;
  return MOVED_REVIEW_TABS[tab.trim().toLowerCase()] ?? null;
}

export function parseAccountTab(value: string | undefined): AccountTab {
  return accountTabFromReviewSettings(value) ?? "profile";
}

export function parseReviewTab(value: string | undefined): ReviewTab {
  const tab = value?.trim().toLowerCase();
  if (tab === "out" || tab === "limits" || tab === "plan") return tab;
  return "plan";
}

/** Profile is the page itself. Other tabs keep a query so old links can land on them. */
export function accountSettingsPath(workspace: string, tab?: AccountTab): string {
  const base = `/${workspace}/account`;
  if (!tab || tab === "profile") return base;
  return `${base}?tab=${tab}`;
}
