import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ClosedDaysEditor } from "./ClosedDaysEditor";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
}));

vi.mock("./closed-days-actions", () => ({
  lockClosureAction: vi.fn(),
  previewClosureAction: vi.fn(),
  saveClosureAction: vi.fn(),
  syncBankHolidaysAction: vi.fn(),
}));

describe("Closed days navigation", () => {
  it("places the page under Staff Management", () => {
    const html = renderToStaticMarkup(
      createElement(ClosedDaysEditor, {
        rows: [],
        lastChecked: null,
        canWrite: false,
      }),
    );
    expect(html).toContain("Staff Management › Closed days");
    expect(html).not.toContain("Management › Settings › Closed days");
    expect(html).toContain(">Closed days<");
  });
});
