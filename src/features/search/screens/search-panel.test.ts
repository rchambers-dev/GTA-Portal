import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { EmployerListItem } from "@/features/administration/domain/employer-record";
import { emptySearchCriteria, parseSearchCriteria, type SearchCriteria } from "../domain/search-criteria";
import type { SearchDirectory } from "../domain/search-directory";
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
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
  usePathname: () => "/administration/search",
  useSearchParams: () => new URLSearchParams(),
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

const siteId = "80f06b62-c953-4acd-aacf-630db3a861c4";
const managerId = "11111111-1111-4111-8111-111111111111";

const employer: EmployerListItem = {
  employerId: "GTA-EMP-000011",
  companyName: "BCA",
  createdAt: "2026-11-09T12:00:00.000Z",
  updatedAt: "2026-11-09T12:00:00.000Z",
  sites: [
    { id: siteId, postcode: "DN2 4SF", areaName: "Barnby Dun with Kirk Sandall", isActive: true },
  ],
  managers: [
    {
      id: managerId,
      siteId,
      firstName: "Jane",
      middleNames: null,
      lastName: "Smith",
      phone: "01302 000000",
      email: "jane@example.test",
    },
  ],
  placements: [
    {
      id: "placement-current",
      gtaId: "GTA-000002",
      name: "Jack Elliot",
      status: "in_learning",
      statusLabel: "In learning",
      siteId,
      managerId,
      startDate: "2024-09-02",
      endDate: null,
      endReason: null,
    },
  ],
  pastPlacements: [],
};

const programmes = [{ id: "prog-1", name: "Level 3 Engineering Technician" }];
const tutors = [{ id: "tutor-1", name: "Priya Shah" }];

const directory: SearchDirectory = {
  query: "bca",
  criteria: emptySearchCriteria(),
  programmes,
  tutors,
  learners: [
    {
      gtaId: "GTA-000002",
      name: "Jack Elliot",
      detail: "BCA · Barnby Dun with Kirk Sandall · DN2 4SF · Jane Smith · Vehicle Damage Panel Level 3 · Alex Tutor",
      searchText: "Jack Elliot BCA DN2 4SF",
      status: "in_learning",
      programmeId: "prog-1",
      tutorId: "tutor-1",
      inLearning: true,
      reviewDue: true,
      concern: true,
      statusLabel: "In learning",
    },
  ],
  employers: [
    {
      id: "GTA-EMP-000011",
      name: "BCA",
      detail: "Barnby Dun with Kirk Sandall DN2 4SF · 1 site · 1 manager · 1 apprentice",
      searchText: "BCA DN2 4SF",
    },
  ],
  candidates: [
    {
      id: "GTA-C-000042",
      name: "Maya Henshaw",
      detail: "BCA",
      searchText: "Maya Henshaw",
      programmeId: "prog-1",
      statusLabel: "Active",
      active: true,
      reviewDue: false,
    },
  ],
  totals: { learners: 1, employers: 1, applicants: 1 },
  loadError: null,
};

const editor: SearchPanelAccess = {
  canEditEmployers: true,
  canEditApprentice: true,
  canAssignTutor: true,
};

const reader: SearchPanelAccess = {
  canEditEmployers: false,
  canEditApprentice: false,
  canAssignTutor: false,
};

function render(props: Partial<Parameters<typeof SearchView>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(SearchView, {
      workspace: "administration",
      page: directory,
      selection: null,
      selectionInvalid: false,
      record: null,
      access: editor,
      ...props,
    }),
  );
}

describe("search page", () => {
  it("starts empty when the search box is blank, with no rows and no record panel", () => {
    const html = render({
      page: {
        ...directory,
        query: "   ",
        learners: directory.learners,
        employers: directory.employers,
        candidates: directory.candidates,
      },
    });
    expect(html).toContain('data-search-empty="start"');
    expect(html).toContain(
      "Start typing or pick a filter to search apprentices, employers, sites, managers, postcodes, or tutors.",
    );
    expect(html).toContain(">All<");
    expect(html).toContain("Apprentices");
    expect(html).toContain("Employers");
    expect(html).toContain("Applicants");
    expect(html).toContain("Status: Any status");
    expect(html).toContain('aria-label="Status"');
    expect(html).toContain("Programme: All programmes");
    expect(html).toContain('aria-label="Programme"');
    expect(html).toContain("Tutor: All tutors");
    expect(html).toContain('aria-label="Tutor"');
    expect(html).toContain('role="combobox"');
    expect(html).not.toContain("<select");
    const searchView = readFileSync("src/features/search/screens/SearchView.tsx", "utf8");
    expect(searchView).toContain("Status: ${status.label}");
    expect(searchView).toContain("Programme: ${programme.name}");
    expect(searchView).toContain("Tutor: ${tutor.name}");
    expect(html).toContain("Review due");
    expect(html).toContain("Concern");
    expect(html).not.toContain("data-clear-filters");
    expect(html).not.toContain("data-active-filter");
    expect(html).not.toContain("data-search-summary");
    expect(html).not.toContain("data-search-result");
    expect(html).not.toContain("data-search-layout");
    expect(html).not.toContain("Jack Elliot");
    expect(html).not.toContain("Nothing open");
    expect(html).not.toContain('data-search-panel="empty"');
    expect(html).not.toContain("Learners ·");
  });

  it("lists full-width apprentices, employers, and applicants once there is a search", () => {
    const html = render();
    expect(html).toContain('data-search-layout="full"');
    expect(html).toContain("Apprentices · 1");
    expect(html).not.toContain("Learners ·");
    expect(html).toContain("Jack Elliot · GTA-000002");
    expect(html).toContain(
      "BCA · Barnby Dun with Kirk Sandall · DN2 4SF · Jane Smith · Vehicle Damage Panel Level 3 · Alex Tutor",
    );
    expect(html).toContain("In learning");
    expect(html).toContain("Review due");
    expect(html).toContain("Concern");
    expect(html).toContain('href="/administration/apprentices/GTA-000002"');
    expect(html).not.toContain("open=apprentice");
    expect(html).toContain("Employers · 1");
    expect(html).toContain("Barnby Dun with Kirk Sandall DN2 4SF · 1 site · 1 manager · 1 apprentice");
    expect(html).toContain("Open panel");
    expect(html).toContain('href="/administration/search?q=bca&amp;open=employer%3AGTA-EMP-000011"');
    expect(html).toContain("Applicants · 1");
    expect(html).toContain('href="/administration/onboarding/candidates/GTA-C-000042"');
    expect(html).toContain("Open applicant");
    expect(html).not.toContain("Nothing open");
    expect(html).not.toContain('data-search-panel="empty"');
  });

  it("filters the result list without leaving search", () => {
    const html = render({ page: { ...directory, criteria: { ...emptySearchCriteria(), concern: true } } });
    expect(html.replace(/<[^>]+>/g, "")).toContain("Showing apprentices with an open concern.");
    expect(html).toContain('name="concern" value="1"');
    expect(html).toContain('name="q" value="bca"');
    expect(html).toContain("Jack Elliot · GTA-000002");
    expect(html).toContain('data-active-filter="concern"');
  });

  it("browses by filter when the search box is empty", () => {
    const html = render({
      page: {
        ...directory,
        query: "",
        criteria: { ...emptySearchCriteria(), status: "in_learning" },
      },
    });
    expect(html).not.toContain('data-search-empty="start"');
    expect(html).toContain('data-search-layout="full"');
    expect(html).toContain("Jack Elliot · GTA-000002");
    expect(html.replace(/<[^>]+>/g, "")).toContain(
      "Browsing by filter, no search term needed. Showing apprentices who are In learning.",
    );
  });

  it("shows a legacy filter url as the matching new filter", () => {
    const html = render({ page: { ...directory, criteria: parseSearchCriteria({ filter: "review_due" }) } });
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('data-active-filter="review"');
    expect(html.replace(/<[^>]+>/g, "")).toContain("Showing apprentices and applicants with a review due.");
    const concern = render({ page: { ...directory, criteria: parseSearchCriteria({ filter: "concern" }) } });
    expect(concern).toContain('data-active-filter="concern"');
    const learning = render({ page: { ...directory, criteria: parseSearchCriteria({ filter: "in_learning" }) } });
    expect(learning).toContain("Status: In learning");
    expect(learning).toContain('data-active-filter="status"');
  });

  it("keeps combined filters on show more and on the employer drawer", () => {
    const criteria: SearchCriteria = {
      recordType: "apprentices",
      status: "in_learning",
      programmeId: "prog-1",
      tutorId: "tutor-1",
      reviewDue: true,
      concern: true,
    };
    const html = render({
      selection: { kind: "employer", id: "GTA-EMP-000011" },
      record: { employer, loadError: null },
      page: {
        ...directory,
        criteria,
        totals: { learners: 30, employers: 1, applicants: 1 },
      },
    });
    const text = html.replace(/<[^>]+>/g, "");
    expect(text).toContain(
      "Showing apprentices who are In learning on Level 3 Engineering Technician tutored by Priya Shah with a review due and an open concern.",
    );
    expect(html).toContain('data-active-filter="type"');
    expect(html).toContain('data-active-filter="status"');
    expect(html).toContain('data-active-filter="programme"');
    expect(html).toContain('data-active-filter="tutor"');
    expect(html).toContain('data-active-filter="review"');
    expect(html).toContain('data-active-filter="concern"');
    expect(html).toContain('data-clear-filters="true"');
    const showMore = html.match(/<form[^>]*data-show-more="learners"[\s\S]*?<\/form>/)?.[0] ?? "";
    expect(showMore).toContain('name="q" value="bca"');
    expect(showMore).toContain('name="type" value="apprentices"');
    expect(showMore).toContain('name="status" value="in_learning"');
    expect(showMore).toContain('name="programme" value="prog-1"');
    expect(showMore).toContain('name="tutor" value="tutor-1"');
    expect(showMore).toContain('name="review" value="1"');
    expect(showMore).toContain('name="concern" value="1"');
    expect(showMore).toContain('name="open" value="employer:GTA-EMP-000011"');
    expect(showMore).toContain('name="learners" value="11"');
    expect(showMore).toContain(">Show more<");
    expect(html).toContain(
      'href="/administration/search?q=bca&amp;type=apprentices&amp;status=in_learning&amp;programme=prog-1&amp;tutor=tutor-1&amp;review=1&amp;concern=1&amp;open=employer%3AGTA-EMP-000011"',
    );
    const close = html.match(/<a[^>]*data-employer-close="true"[^>]*>/)?.[0] ?? "";
    expect(close).toContain(
      'href="/administration/search?q=bca&amp;type=apprentices&amp;status=in_learning&amp;programme=prog-1&amp;tutor=tutor-1&amp;review=1&amp;concern=1"',
    );
    expect(close).not.toContain("open=");
    expect(html).toContain('data-employer-slideover="search"');
  });

  it("leaves employer filters unused when the record type is employers", () => {
    const html = render({
      page: {
        ...directory,
        criteria: {
          ...emptySearchCriteria(),
          recordType: "employers",
          status: "in_learning",
          programmeId: "prog-1",
        },
      },
    });
    expect(html).toContain('data-record-type="employers"');
    expect(html).toContain('data-disabled="true"');
    expect(html).toContain("left out for employers");
    expect(html).not.toContain('data-active-filter="status"');
    expect(html).toContain('data-active-filter="type"');
    expect(html.replace(/<[^>]+>/g, "")).toContain("Showing employers that match.");
  });

  it("opens an employer in the slide-over and links a placed apprentice to their page", () => {
    const html = render({
      selection: { kind: "employer", id: "GTA-EMP-000011" },
      record: { employer, loadError: null },
    });
    expect(html).toContain('data-search-layout="full"');
    expect(html).toContain('data-employer-slideover="search"');
    expect(html).toContain('data-search-panel="employer"');
    expect(html).toContain('data-employer-detail="GTA-EMP-000011"');
    expect(html).toContain("Save name");
    expect(html).toContain("Add site");
    expect(html).toContain("Add manager");
    expect(html).toContain("Current apprentices");
    expect(html).toContain('data-current-apprentice="GTA-000002"');
    expect(html).toContain('href="/administration/apprentices/GTA-000002"');
    expect(html).not.toContain("open=apprentice");
    expect(html).toContain('data-employer-close="true"');
    expect(html).toContain('data-employer-backdrop="true"');
    expect(html).toContain('href="/administration/search?q=bca"');
    expect(html).toContain('aria-current="page"');
    expect(html).not.toContain("Nothing open");
  });

  it("hides employer edit controls when the person can only view", () => {
    const html = render({
      selection: { kind: "employer", id: "GTA-EMP-000011" },
      record: { employer, loadError: null },
      access: reader,
    });
    expect(html).toContain("You can view this employer. Only Administrator and Management can change it.");
    expect(html).not.toContain("Save name");
    expect(html).not.toContain("Add site");
    expect(html).not.toContain("Add manager");
    expect(html).toContain('href="/administration/apprentices/GTA-000002"');
  });

  it("keeps the open employer when showing more", () => {
    const html = render({
      selection: { kind: "employer", id: "GTA-EMP-000011" },
      record: { employer, loadError: null },
      page: {
        ...directory,
        totals: { learners: 30, employers: 1, applicants: 1 },
      },
    });
    expect(html).toContain('name="open" value="employer:GTA-EMP-000011"');
    expect(html).toContain(">Show more<");
    expect(html).toContain('data-employer-slideover="search"');
  });

  it("uses a third-width drawer on desktop and the full width on a narrow screen", () => {
    const css = readFileSync(new URL("../../administration/screens/employer-slide-over.module.css", import.meta.url), "utf8");
    expect(css).toContain("width: clamp(420px, 34vw, 520px)");
    expect(css).toContain("border-left: 1px solid #d1d5de");
    expect(css).toMatch(/@media \(max-width: 800px\) \{[\s\S]*width: 100%/);
    const search = readFileSync(new URL("./search.module.css", import.meta.url), "utf8");
    expect(search).not.toContain(".split");
    expect(search).toContain("grid-template-columns: minmax(0, 1fr) auto");
    expect(search).toContain(".search:focus-within");
    expect(search).toContain("box-shadow: 0 0 0 3px rgb(36 50 79 / 0.4)");
    expect(search).toMatch(/\.search input:focus-visible\s*\{[^}]*outline:\s*none/);
    expect(search).toContain("#ffffff");
    expect(search).toContain("#d1d5de");
    expect(search).toContain("#24324f");
  });
});
