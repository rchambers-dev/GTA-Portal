import { describe, expect, it } from "vitest";
import {
  ACCOUNT_TABS,
  REVIEW_TABS,
  accountSettingsPath,
  accountTabFromReviewSettings,
  parseAccountTab,
  parseReviewTab,
} from "./account-tabs";

describe("account settings tabs", () => {
  it("keeps personal settings on the account page and review rules on review settings", () => {
    expect(ACCOUNT_TABS.map((tab) => tab.id)).toEqual(["profile", "time-off", "accessibility", "feedback"]);
    expect(REVIEW_TABS.map((tab) => tab.id)).toEqual(["plan", "out", "limits"]);
  });

  it("sends the old review settings tabs to the account page", () => {
    expect(accountTabFromReviewSettings("account")).toBe("profile");
    expect(accountTabFromReviewSettings("Accessibility")).toBe("accessibility");
    expect(accountTabFromReviewSettings("feedback")).toBe("feedback");
    expect(accountTabFromReviewSettings("timeoff")).toBe("time-off");
    expect(accountTabFromReviewSettings("plan")).toBeNull();
    expect(accountTabFromReviewSettings("out")).toBeNull();
    expect(accountTabFromReviewSettings("limits")).toBeNull();
    expect(accountTabFromReviewSettings(undefined)).toBeNull();
  });

  it("builds the account route and keeps review tabs that stay", () => {
    expect(accountSettingsPath("management")).toBe("/management/account");
    expect(accountSettingsPath("administration", "profile")).toBe("/administration/account");
    expect(accountSettingsPath("management", "time-off")).toBe("/management/account?tab=time-off");
    expect(parseAccountTab("time-off")).toBe("time-off");
    expect(parseAccountTab("nope")).toBe("profile");
    expect(parseReviewTab("out")).toBe("out");
    expect(parseReviewTab("account")).toBe("plan");
  });
});
