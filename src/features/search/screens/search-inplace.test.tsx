/** @vitest-environment happy-dom */

import { act, createElement } from "react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EmployerListItem } from "@/features/administration/domain/employer-record";
import { emptySearchCriteria } from "../domain/search-criteria";
import type { SearchDirectoryCorpus, SearchLearner } from "../domain/search-directory";
import type { SearchPanelAccess } from "../domain/search-selection";
import { SearchView } from "./SearchView";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children?: import("react").ReactNode;
  }) => createElement("a", { ...props, href }, children),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: () => {
      throw new Error("Search must not refresh the page");
    },
    push: () => {
      throw new Error("Search must not navigate with the router");
    },
    replace: () => {
      throw new Error("Search must not navigate with the router");
    },
  }),
  usePathname: () => "/administration/search",
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

vi.mock("./search-actions", () => ({
  loadSearchEmployerAction: vi.fn(async (id: string) => ({
    employer: id === "GTA-EMP-000011" ? employer : null,
    loadError: id === "GTA-EMP-000011" ? null : "missing",
  })),
}));

vi.mock("../../administration/screens/employer-actions", () => ({
  addEmployerAction: vi.fn(),
  renameEmployerAction: vi.fn(),
  addEmployerSiteAction: vi.fn(),
  updateEmployerSiteAction: vi.fn(),
  setEmployerSiteActiveAction: vi.fn(),
  lookupEmployerPostcodeAction: vi.fn(),
  saveEmployerManagerAction: vi.fn(),
  removeEmployerManagerAction: vi.fn(),
}));

const employer: EmployerListItem = {
  employerId: "GTA-EMP-000011",
  companyName: "BCA",
  createdAt: "2026-11-09T12:00:00.000Z",
  updatedAt: "2026-11-09T12:00:00.000Z",
  sites: [],
  managers: [],
  placements: [],
  pastPlacements: [],
};

const learners: SearchLearner[] = [
  {
    gtaId: "GTA-000012",
    name: "Joel Richardson",
    detail: "BCA",
    searchText: "Joel Richardson GTA-000012 BCA",
    status: "in_learning",
    programmeId: "prog-1",
    tutorId: "tutor-1",
    inLearning: true,
    reviewDue: true,
    concern: false,
    statusLabel: "In learning",
  },
  {
    gtaId: "GTA-000044",
    name: "Amina Shah",
    detail: "BCA",
    searchText: "Amina Shah GTA-000044 BCA",
    status: "completed",
    programmeId: "prog-1",
    tutorId: "tutor-2",
    inLearning: false,
    reviewDue: false,
    concern: true,
    statusLabel: "Completed",
  },
  {
    gtaId: "GTA-000087",
    name: "Fiona Blake",
    detail: "Don Valley",
    searchText: "Fiona Blake GTA-000087 Don Valley Autocare",
    status: "in_learning",
    programmeId: "prog-2",
    tutorId: "tutor-1",
    inLearning: true,
    reviewDue: false,
    concern: false,
    statusLabel: "In learning",
  },
];

const corpus: SearchDirectoryCorpus = {
  programmes: [
    { id: "prog-1", name: "Level 3 Engineering Technician" },
    { id: "prog-2", name: "Level 2 Autocare" },
  ],
  tutors: [
    { id: "tutor-1", name: "Priya Shah" },
    { id: "tutor-2", name: "Mark Reid" },
  ],
  learners,
  employers: [
    { id: "GTA-EMP-000011", name: "BCA", detail: "1 site", searchText: "BCA GTA-EMP-000011" },
    { id: "GTA-EMP-000002", name: "Don Valley", detail: "1 site", searchText: "Don Valley GTA-EMP-000002" },
  ],
  candidates: [
    {
      id: "GTA-C-000042",
      name: "Maya Henshaw",
      detail: "BCA",
      searchText: "Maya Henshaw GTA-C-000042 BCA",
      programmeId: "prog-1",
      statusLabel: "Active",
      active: true,
      reviewDue: true,
    },
    {
      id: "GTA-C-000043",
      name: "Owen Clarke",
      detail: "Autocare",
      searchText: "Owen Clarke GTA-C-000043 Autocare",
      programmeId: "prog-2",
      statusLabel: "Active",
      active: true,
      reviewDue: false,
    },
  ],
  loadError: null,
};

const access: SearchPanelAccess = {
  canEditEmployers: true,
  canEditApprentice: true,
  canAssignTutor: true,
};

describe("search in-place filters", () => {
  let roots: Array<{ host: HTMLDivElement; root: Root }> = [];

  afterEach(() => {
    for (const item of roots) {
      act(() => item.root.unmount());
      item.host.remove();
    }
    roots = [];
    document.body.innerHTML = "";
  });

  async function mount(search = "/administration/search") {
    window.history.replaceState({}, "", search);
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    roots.push({ host, root });
    const params = new URLSearchParams(window.location.search);
    await act(async () => {
      root.render(
        createElement(SearchView, {
          workspace: "administration",
          corpus,
          initialQuery: params.get("q") ?? "",
          initialCriteria: {
            ...emptySearchCriteria(),
            recordType: (params.get("type") as "apprentices" | "employers" | "applicants" | null) ?? "all",
            status: (params.get("status") as SearchLearner["status"] | null) ?? null,
            programmeId: params.get("programme"),
            tutorId: params.get("tutor"),
            reviewDue: params.get("review") === "1",
            concern: params.get("concern") === "1",
          },
          initialSelection: null,
          selectionInvalid: false,
          initialRecord: null,
          access,
        }),
      );
    });
    return host;
  }

  function names(host: HTMLElement): string[] {
    return [...host.querySelectorAll("[data-search-result]")].map((row) => row.querySelector("span")?.textContent ?? "");
  }

  function typeSearch(input: HTMLInputElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  async function chooseFilter(host: HTMLElement, label: string, option: string) {
    const trigger = host.querySelector(`[aria-label="${label}"]`) as HTMLButtonElement;
    await act(async () => {
      trigger.click();
    });
    const choice = [...document.body.querySelectorAll('[role="option"]')].find((item) =>
      item.textContent?.includes(option),
    ) as HTMLElement;
    await act(async () => {
      choice.click();
    });
  }

  it("filters by status, programme, tutor, review due, and concern without remounting the page", async () => {
    const host = await mount("/administration/search?q=bca");
    const header = host.querySelector("h1");
    const toolbar = host.querySelector("[data-search-toolbar]");
    const input = host.querySelector('input[name="q"]') as HTMLInputElement;
    input.focus();

    expect(names(host)).toEqual(["Amina Shah", "Joel Richardson", "BCA", "Maya Henshaw"]);

    await chooseFilter(host, "Status", "In learning");
    expect(names(host)).toEqual(["Joel Richardson"]);
    expect(window.location.search).toContain("status=in_learning");
    expect(host.querySelector("h1")).toBe(header);
    expect(host.querySelector("[data-search-toolbar]")).toBe(toolbar);
    expect(host.querySelector('input[name="q"]')).toBe(input);
    expect(input.value).toBe("bca");

    await act(async () => {
      (host.querySelector("[data-clear-filters]") as HTMLAnchorElement).click();
    });
    await act(async () => {
      typeSearch(input, "bca");
    });
    await chooseFilter(host, "Programme", "Level 3 Engineering Technician");
    expect(names(host)).toEqual(["Amina Shah", "Joel Richardson", "Maya Henshaw"]);
    expect(window.location.search).toContain("programme=prog-1");
    expect(host.textContent).not.toContain("Don Valley");

    await chooseFilter(host, "Tutor", "Mark Reid");
    expect(names(host)).toEqual(["Amina Shah"]);
    expect(window.location.search).toContain("tutor=tutor-2");

    await act(async () => {
      (host.querySelector("[data-clear-filters]") as HTMLAnchorElement).click();
    });
    await chooseFilter(host, "Status", "Completed");
    expect(names(host)).toEqual(["Amina Shah"]);

    await act(async () => {
      (host.querySelector("[data-clear-filters]") as HTMLAnchorElement).click();
    });
    await act(async () => {
      (host.querySelector('[data-filter-toggle="Review due"]') as HTMLAnchorElement).click();
    });
    expect(names(host)).toEqual(["Joel Richardson", "Maya Henshaw"]);
    expect(window.location.search).toContain("review=1");

    await act(async () => {
      (host.querySelector("[data-clear-filters]") as HTMLAnchorElement).click();
    });
    await act(async () => {
      (host.querySelector('[data-filter-toggle="Concern"]') as HTMLAnchorElement).click();
    });
    expect(names(host)).toEqual(["Amina Shah"]);
    expect(window.location.search).toContain("concern=1");
    expect(host.querySelector("h1")).toBe(header);
  });

  it("updates results as the search box changes and keeps the typed focus", async () => {
    const host = await mount("/administration/search");
    const input = host.querySelector('input[name="q"]') as HTMLInputElement;
    const header = host.querySelector("h1");
    input.focus();

    await act(async () => {
      typeSearch(input, "fiona");
    });
    expect(host.textContent).toContain("Fiona Blake");
    expect(host.textContent).not.toContain("Joel Richardson");
    expect(document.activeElement).toBe(input);
    expect(host.querySelector("h1")).toBe(header);

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 250));
    });
    expect(window.location.search).toContain("q=fiona");
    expect(document.activeElement).toBe(input);
  });

  it("switches record-type tabs in place and restores filters on Back", async () => {
    const host = await mount("/administration/search?q=bca");
    const header = host.querySelector("h1");

    await act(async () => {
      (host.querySelector('[data-record-type="employers"]') as HTMLAnchorElement).click();
    });
    expect(names(host)).toEqual(["BCA"]);
    expect(window.location.search).toContain("type=employers");
    expect(host.querySelector('[aria-label="Status"]')).toBeNull();
    expect(host.querySelector("h1")).toBe(header);

    await act(async () => {
      (host.querySelector('[data-record-type="applicants"]') as HTMLAnchorElement).click();
    });
    expect(names(host)).toEqual(["Maya Henshaw"]);
    expect(window.location.search).toContain("type=applicants");

    await act(async () => {
      window.history.replaceState({}, "", "/administration/search?q=bca&status=completed");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(names(host)).toEqual(["Amina Shah"]);
    expect((host.querySelector('input[name="q"]') as HTMLInputElement).value).toBe("bca");
  });

  it("opens and closes the employer panel without a full navigation", async () => {
    const host = await mount("/administration/search?q=bca");
    const header = host.querySelector("h1");
    const row = host.querySelector('[data-search-result="employer:GTA-EMP-000011"]') as HTMLAnchorElement;

    await act(async () => {
      row.click();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(window.location.search).toContain("open=employer");
    expect(document.body.querySelector('[data-employer-slideover="search"]')).not.toBeNull();
    expect(host.querySelector("h1")).toBe(header);

    await act(async () => {
      (document.body.querySelector("[data-employer-close]") as HTMLButtonElement).click();
    });
    expect(window.location.search).not.toContain("open=");
    expect(document.body.querySelector('[data-employer-slideover="search"]')).toBeNull();
    expect(host.querySelector("h1")).toBe(header);
  });
});
