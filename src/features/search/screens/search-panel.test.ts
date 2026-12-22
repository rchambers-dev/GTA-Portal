import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { EmployerListItem } from "@/features/administration/domain/employer-record";
import { emptySearchCriteria, parseSearchCriteria, type SearchCriteria } from "../domain/search-criteria";
import type { SearchDirectory, SearchDirectoryCorpus, SearchLearner } from "../domain/search-directory";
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
  useRouter: () => ({ refresh: () => undefined, push: () => undefined, replace: () => undefined }),
  usePathname: () => "/administration/search",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("./search-actions", () => ({
  loadSearchEmployerAction: vi.fn(async () => ({ employer: null, loadError: null })),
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
      searchText: "Maya Henshaw BCA",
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

function corpusFrom(page: SearchDirectory): SearchDirectoryCorpus {
  return {
    programmes: page.programmes,
    tutors: page.tutors,
    learners: page.learners,
    employers: page.employers,
    candidates: page.candidates,
    loadError: page.loadError,
  };
}

function render(
  props: Partial<Parameters<typeof SearchView>[0]> & {
    page?: SearchDirectory;
    selection?: Parameters<typeof SearchView>[0]["initialSelection"];
    record?: Parameters<typeof SearchView>[0]["initialRecord"];
  } = {},
) {
  const page = props.page ?? directory;
  return renderToStaticMarkup(
    createElement(SearchView, {
      workspace: "administration",
      corpus: props.corpus ?? corpusFrom(page),
      initialQuery: props.initialQuery ?? page.query,
      initialCriteria: props.initialCriteria ?? page.criteria,
      initialSelection: props.initialSelection ?? props.selection ?? null,
      selectionInvalid: props.selectionInvalid ?? false,
      initialRecord: props.initialRecord ?? props.record ?? null,
      access: props.access ?? editor,
    }),
  );
}

function apprentice(index: number): SearchLearner {
  const n = String(index).padStart(3, "0");
  return {
    gtaId: `GTA-000${n}`,
    name: `Learner ${n}`,
    detail: "BCA",
    searchText: `Learner ${n}`,
    status: "in_learning",
    programmeId: "prog-1",
    tutorId: "tutor-1",
    inLearning: true,
    reviewDue: false,
    concern: false,
    statusLabel: "In learning",
  };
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
    expect(html).toContain('data-search-toolbar="true"');
    expect(html).toContain('placeholder="Search apprentices, employers and applicants"');
    expect(html).toContain(">Status<");
    expect(html).toContain('aria-label="Status"');
    expect(html).toContain(">Programme<");
    expect(html).toContain('aria-label="Programme"');
    expect(html).toContain(">Tutor<");
    expect(html).toContain('aria-label="Tutor"');
    expect(html).toContain('role="combobox"');
    expect(html).not.toContain("<select");
    expect(html).not.toContain("Status: Any status");
    expect(html).not.toContain("Programme: All programmes");
    expect(html).not.toContain("Tutor: All tutors");
    expect(html).not.toContain(">Search</button>");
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
    expect(html).not.toContain("RECORD TYPE");
    expect(html).not.toContain("Show more");
  });

  it("lists full-width apprentices, employers, and applicants once there is a search", () => {
    const html = render();
    expect(html).toContain('data-search-layout="full"');
    expect(html).toContain("3 results · A–Z");
    expect(html).toContain("Select a row to open");
    expect(html).toContain("Apprentices · 1");
    expect(html).not.toContain("Learners ·");
    expect(html).toContain("Jack Elliot");
    expect(html).toContain("GTA-000002");
    expect(html).toContain(
      "BCA · Barnby Dun with Kirk Sandall · DN2 4SF · Jane Smith · Vehicle Damage Panel Level 3 · Alex Tutor",
    );
    expect(html).toContain("In learning");
    expect(html).toContain("Review due");
    expect(html).toContain("Concern");
    expect(html).toContain('href="/administration/apprentices/GTA-000002"');
    expect(html).toContain('data-search-result="apprentice:GTA-000002"');
    expect(html).not.toContain("open=apprentice");
    expect(html).toContain("Employers · 1");
    expect(html).toContain("Barnby Dun with Kirk Sandall DN2 4SF · 1 site · 1 manager · 1 apprentice");
    expect(html).toContain('href="/administration/search?q=bca&amp;open=employer%3AGTA-EMP-000011"');
    expect(html).toContain("Applicants · 1");
    expect(html).toContain('href="/administration/onboarding/candidates/GTA-C-000042"');
    expect(html).not.toContain(">Open<");
    expect(html).not.toContain("Open panel");
    expect(html).not.toContain("Open applicant");
    expect(html).not.toContain("Show more");
    expect(html).not.toContain("Nothing open");
    expect(html).not.toContain('data-search-panel="empty"');
    const apprenticeRow = html.match(/<a[^>]*data-search-result="apprentice:GTA-000002"[^>]*>/)?.[0] ?? "";
    expect(apprenticeRow).toContain('href="/administration/apprentices/GTA-000002"');
    const employerRow = html.match(/<a[^>]*data-search-result="employer:GTA-EMP-000011"[^>]*>/)?.[0] ?? "";
    expect(employerRow).toContain('href="/administration/search?q=bca&amp;open=employer%3AGTA-EMP-000011"');
    const applicantRow = html.match(/<a[^>]*data-search-result="applicant:GTA-C-000042"[^>]*>/)?.[0] ?? "";
    expect(applicantRow).toContain('href="/administration/onboarding/candidates/GTA-C-000042"');
  });

  it("makes every matching row available without a 10-item Show more slice", () => {
    const learners = Array.from({ length: 12 }, (_, index) => apprentice(index + 1));
    const html = render({
      page: {
        ...directory,
        query: "",
        criteria: { ...emptySearchCriteria(), recordType: "apprentices" },
        learners,
        employers: [],
        candidates: [],
        totals: { learners: 12, employers: 0, applicants: 0 },
      },
    });
    expect(html).toContain("12 apprentices · A–Z");
    expect(html).toContain("Learner 001");
    expect(html).toContain("Learner 012");
    expect(html.match(/data-search-result="apprentice:/g)?.length).toBe(12);
    expect(html).not.toContain("Show more");
    expect(html).not.toContain("Apprentices · 12");
  });

  it("filters the result list without leaving search", () => {
    const html = render({ page: { ...directory, criteria: { ...emptySearchCriteria(), concern: true } } });
    expect(html).toContain('name="concern" value="1"');
    expect(html).toContain('name="q"');
    expect(html).toContain('value="bca"');
    expect(html).toContain("Jack Elliot");
    expect(html).toContain('data-filter-toggle="Concern"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('data-clear-filters="true"');
    expect(html).toContain(">Clear<");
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
    expect(html).toContain("Jack Elliot");
    expect(html).toContain("In learning");
    expect(html).toContain('data-clear-filters="true"');
  });

  it("shows a legacy filter url as the matching new filter", () => {
    const html = render({ page: { ...directory, criteria: parseSearchCriteria({ filter: "review_due" }) } });
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('data-filter-toggle="Review due"');
    const concern = render({ page: { ...directory, criteria: parseSearchCriteria({ filter: "concern" }) } });
    expect(concern).toContain('data-filter-toggle="Concern"');
    const learning = render({ page: { ...directory, criteria: parseSearchCriteria({ filter: "in_learning" }) } });
    expect(learning).toContain("In learning");
    expect(learning).toContain('data-active="true"');
  });

  it("keeps combined filters on the employer drawer and drops Show more paging", () => {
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
        employers: [],
        candidates: [],
        totals: { learners: 30, employers: 0, applicants: 0 },
      },
    });
    expect(html).toContain("1 apprentice · A–Z");
    expect(html).toContain("In learning");
    expect(html).toContain("Level 3 Engineering Technician");
    expect(html).toContain("Priya Shah");
    expect(html).toContain('data-filter-toggle="Review due"');
    expect(html).toContain('data-filter-toggle="Concern"');
    expect(html).toContain('data-clear-filters="true"');
    expect(html).not.toContain("Show more");
    expect(html).not.toContain("data-show-more");
    expect(html).toContain(
      'href="/administration/search?q=bca&amp;type=apprentices&amp;status=in_learning&amp;programme=prog-1&amp;tutor=tutor-1&amp;review=1&amp;concern=1&amp;open=employer%3AGTA-EMP-000011"',
    );
    expect(html).toContain('data-employer-close="true"');
    expect(html).toContain('data-employer-slideover="search"');
    expect(html).toContain('name="open" value="employer:GTA-EMP-000011"');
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
    expect(html).not.toContain('aria-label="Status"');
    expect(html).not.toContain('aria-label="Programme"');
    expect(html).not.toContain('data-filter-toggle="Review due"');
    expect(html).not.toContain("left out for employers");
    expect(html).toContain("1 employer · A–Z");
    expect(html).toContain("BCA");
  });

  it("keeps programme and review due on the applicants tab", () => {
    const html = render({
      page: {
        ...directory,
        criteria: { ...emptySearchCriteria(), recordType: "applicants" },
        learners: [],
        employers: [],
        totals: { learners: 0, employers: 0, applicants: 1 },
      },
    });
    expect(html).toContain('aria-label="Programme"');
    expect(html).toContain('data-filter-toggle="Review due"');
    expect(html).not.toContain('aria-label="Status"');
    expect(html).not.toContain('aria-label="Tutor"');
    expect(html).not.toContain('data-filter-toggle="Concern"');
    expect(html).toContain("1 applicant · A–Z");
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

  it("keeps the open employer on the current results instead of a Show more control", () => {
    const html = render({
      selection: { kind: "employer", id: "GTA-EMP-000011" },
      record: { employer, loadError: null },
      page: {
        ...directory,
        totals: { learners: 30, employers: 1, applicants: 1 },
      },
    });
    expect(html).toContain('name="open" value="employer:GTA-EMP-000011"');
    expect(html).not.toContain("Show more");
    expect(html).toContain('data-employer-slideover="search"');
    expect(html).toContain('aria-current="page"');
  });

  it("uses a third-width drawer on desktop and the full width on a narrow screen", () => {
    const css = readFileSync(new URL("../../administration/screens/employer-slide-over.module.css", import.meta.url), "utf8");
    expect(css).toContain("width: clamp(420px, 34vw, 520px)");
    expect(css).toContain("border-left: 1px solid #d1d5de");
    expect(css).toMatch(/@media \(max-width: 800px\) \{[\s\S]*width: 100%/);
    const search = readFileSync(new URL("./search.module.css", import.meta.url), "utf8");
    expect(search).not.toContain(".split");
    expect(search).toContain("grid-template-columns: minmax(0, 1fr) auto");
    expect(search).toContain("padding: 8px 12px 10px");
    expect(search).toContain("border-bottom: 2px solid #24324f");
    expect(search).toContain("height: calc(100dvh - 188px)");
    expect(search).toContain(".rscroll");
    expect(search).toContain("background: #f5f7fb");
    expect(search).toContain("box-shadow: inset 3px 0 0 #24324f");
    expect(search).toContain("#ffffff");
    expect(search).toContain("#d1d5de");
    expect(search).toContain("#24324f");
    expect(search).toContain("flex: 0 1 340px");
    expect(search).toContain("min-width: 14rem");
    expect(search).toContain("gap: 6px");
    expect(search).toMatch(/\.toolbarSelect \{[\s\S]*flex: none;/);
    expect(search).toContain("padding: 0 10px");
    expect(search).toMatch(/@media \(max-width: 800px\) \{[\s\S]*\.searchField \{[\s\S]*flex: 1 1 100%/);
    const menu = readFileSync(new URL("../../../components/ui/Field.module.css", import.meta.url), "utf8");
    expect(menu).toContain("width: max-content");
    expect(menu).toContain("max-width: min(420px, calc(100vw - 16px))");
    const view = readFileSync(new URL("./SearchView.tsx", import.meta.url), "utf8");
    expect(view).not.toContain("Show more");
    expect(view).not.toContain("Open panel");
    expect(view).not.toContain("Open applicant");
    const toolbar = readFileSync(new URL("./SearchToolbar.tsx", import.meta.url), "utf8");
    expect(toolbar).not.toContain('from "@/components/ui/Select"');
    expect(toolbar).toContain("FilterSelect");
    expect(toolbar).not.toContain("useRouter");
    expect(toolbar).not.toContain("router.replace");
    expect(toolbar).not.toContain("router.push");
    expect(view).toContain("filterSearchDirectory");
    expect(view).toContain("writeSearchUrl");
    expect(view).toContain("popstate");
    const filter = readFileSync(new URL("./FilterSelect.tsx", import.meta.url), "utf8");
    expect(filter).toContain('from "@/components/ui/Select"');
  });
});
