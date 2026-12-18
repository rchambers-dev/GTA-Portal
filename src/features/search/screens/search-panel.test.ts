import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ApprenticeProgrammePage } from "@/features/administration/domain/apprentice-programme";
import type { EmployerListItem } from "@/features/administration/domain/employer-record";
import type { ApprenticeLearnerPage } from "@/features/administration/domain/apprentice-tutor-repository";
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

vi.mock("../../administration/screens/apprentice-email-actions", () => ({
  setApprenticeEmailAction: vi.fn(),
}));

vi.mock("../../administration/screens/apprentice-phone-actions", () => ({
  setApprenticePhoneAction: vi.fn(),
}));

vi.mock("../../administration/screens/apprentice-tutor-actions", () => ({
  assignApprenticeTutorAction: vi.fn(),
}));

vi.mock("../../administration/screens/apprentice-programme-actions", () => ({
  saveApprenticeCourseDatesAction: vi.fn(),
  saveApprenticeCentreAction: vi.fn(),
  saveApprenticeCollegeDayAction: vi.fn(),
  requestPlannedDateChangeAction: vi.fn(),
  approvePlannedDateChangeAction: vi.fn(),
  rejectPlannedDateChangeAction: vi.fn(),
  setExtensionPaperworkAction: vi.fn(),
  startBreakInLearningAction: vi.fn(),
  recordReturnCheckResultAction: vi.fn(),
  signOffReturnToLearningAction: vi.fn(),
  returnFromBreakAction: vi.fn(),
}));

const siteId = "80f06b62-c953-4acd-aacf-630db3a861c4";
const managerId = "11111111-1111-4111-8111-111111111111";
const tutorId = "22222222-2222-4222-8222-222222222222";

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

const directory: SearchDirectory = {
  query: "bca",
  filter: "all",
  learners: [
    {
      gtaId: "GTA-000002",
      name: "Jack Elliot",
      detail: "BCA · DN2 4SF",
      searchText: "Jack Elliot BCA DN2 4SF",
      inLearning: true,
      reviewDue: false,
      concern: false,
      statusLabel: "In learning",
    },
  ],
  employers: [
    { id: "GTA-EMP-000011", name: "BCA", detail: "1 site · DN2 4SF", searchText: "BCA DN2 4SF" },
  ],
  candidates: [
    {
      id: "GTA-C-000042",
      name: "Maya Henshaw",
      detail: "BCA",
      searchText: "Maya Henshaw",
      statusLabel: "Active",
      active: true,
      reviewDue: false,
    },
  ],
  totals: { learners: 1, employers: 1, applicants: 1 },
  loadError: null,
};

function learnerPage(): ApprenticeLearnerPage {
  return {
    requestedId: "GTA-000002",
    apprentice: {
      gtaId: "GTA-000002",
      name: "Jack Elliot",
      programmeLabel: "Vehicle Damage Panel L3 (ST0403)",
      programmeName: "Vehicle Damage Panel Level 3",
      standardCode: "ST0403",
      status: "in_learning",
      statusLabel: "In learning",
      email: "jack@example.com",
      phone: "07700900123",
    },
    currentTutor: {
      id: "open",
      tutorId,
      displayName: "Alex Tutor",
      email: "alex@example.com",
      startDate: "2025-01-27",
      endDate: null,
    },
    tutorHistory: [],
    tutorOptions: [{ id: tutorId, displayName: "Alex Tutor", email: "alex@example.com" }],
    currentEmployment: {
      employerId: "GTA-EMP-000011",
      companyName: "BCA",
      postcode: "DN2 4SF",
      areaName: "Barnby Dun with Kirk Sandall",
      managerName: "Jane Smith",
      startDate: "2024-09-02",
    },
    loadError: null,
  };
}

function programme(): ApprenticeProgrammePage {
  return {
    today: "2026-12-17",
    dates: {
      courseStart: "2025-09-01",
      plannedCourseEnd: null,
      actualCourseEnd: null,
      plannedGateway1: null,
      actualGateway1: null,
      plannedGateway2: null,
      actualGateway2: null,
      plannedEpa: null,
      actualEpa: null,
    },
    effective: null,
    changes: [],
    dateChangeReasons: [],
    breaks: null,
    releaseDay: null,
    centreId: null,
    centreName: null,
    centres: [],
    loadError: null,
  };
}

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

describe("search record panel", () => {
  it("opens an employer in the panel and switches to a placed apprentice without leaving search", () => {
    const html = render({
      selection: { kind: "employer", id: "GTA-EMP-000011" },
      record: { kind: "employer", employer, loadError: null },
    });
    expect(html).toContain('data-search-panel="employer"');
    expect(html).toContain('data-employer-detail="GTA-EMP-000011"');
    expect(html).toContain("Save name");
    expect(html).toContain("Add site");
    expect(html).toContain("Add manager");
    expect(html).toContain("Current apprentices");
    expect(html).toContain('data-current-apprentice="GTA-000002"');
    expect(html).toContain('href="/administration/search?q=bca&amp;open=apprentice%3AGTA-000002"');
    expect(html).not.toContain('href="/administration/apprentices/GTA-000002"');
    expect(html).toContain('href="/administration/onboarding/candidates/GTA-C-000042"');
    expect(html).toContain("Open applicant");
    expect(html).toContain('data-search-back="true"');
    expect(html).toContain('href="/administration/search?q=bca"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("Learners · 1");
    expect(html).toContain("Applicants · 1");
  });

  it("opens an apprentice and links the employer name back to that employer", () => {
    const html = render({
      selection: { kind: "apprentice", id: "GTA-000002" },
      record: { kind: "apprentice", page: learnerPage(), programme: programme() },
    });
    expect(html).toContain('data-search-panel="apprentice"');
    expect(html).toContain("Jack Elliot");
    expect(html).toContain('data-learner-email-form="GTA-000002"');
    expect(html).toContain("Save email");
    expect(html).toContain("Save phone");
    expect(html).toContain('data-tutor-assign="live"');
    expect(html).toContain('data-learner-programme-name="Vehicle Damage Panel Level 3"');
    expect(html).toContain('data-save-course-dates="live"');
    expect(html).toContain('data-search-employer-link="GTA-EMP-000011"');
    expect(html).toContain('href="/administration/search?q=bca&amp;open=employer%3AGTA-EMP-000011"');
    expect(html).toContain("DN2 4SF, Barnby Dun with Kirk Sandall");
    expect(html).toContain("Jane Smith");
    expect(html).toContain('href="/administration/onboarding/candidates/GTA-C-000042"');
  });

  it("hides edit controls when the person can only view", () => {
    const employerHtml = render({
      selection: { kind: "employer", id: "GTA-EMP-000011" },
      record: { kind: "employer", employer, loadError: null },
      access: reader,
    });
    expect(employerHtml).toContain("You can view this employer. Only Administrator and Management can change it.");
    expect(employerHtml).not.toContain("Save name");
    expect(employerHtml).not.toContain("Add site");
    expect(employerHtml).not.toContain("Add manager");
    expect(employerHtml).toContain('href="/administration/search?q=bca&amp;open=apprentice%3AGTA-000002"');

    const apprenticeHtml = render({
      selection: { kind: "apprentice", id: "GTA-000002" },
      record: { kind: "apprentice", page: learnerPage(), programme: programme() },
      access: reader,
    });
    expect(apprenticeHtml).toContain("You can view this apprentice. Only Administrator and Management can change the record.");
    expect(apprenticeHtml).toContain("You can view the tutor. Only Administrator and Management can assign or change one.");
    expect(apprenticeHtml).toContain("You can view these dates. Administrator and Management can change them.");
    expect(apprenticeHtml).not.toContain("Save email");
    expect(apprenticeHtml).not.toContain("Save phone");
    expect(apprenticeHtml).not.toContain('data-tutor-assign="live"');
    expect(apprenticeHtml).not.toContain('data-save-course-dates="live"');
    expect(apprenticeHtml).toContain('data-learner-email="jack@example.com"');
    expect(apprenticeHtml).toContain('data-search-employer-link="GTA-EMP-000011"');
  });

  it("keeps the open record when showing more, and leaves the panel empty until someone is chosen", () => {
    const more = render({
      selection: { kind: "employer", id: "GTA-EMP-000011" },
      record: { kind: "employer", employer, loadError: null },
      page: {
        ...directory,
        learners: directory.learners,
        totals: { learners: 30, employers: 1, applicants: 1 },
      },
    });
    expect(more).toContain('name="open" value="employer:GTA-EMP-000011"');
    expect(more).toContain(">Show more<");

    const empty = render();
    expect(empty).toContain('data-search-panel="empty"');
    expect(empty).toContain("Applicants open in Onboarding.");
    expect(empty).not.toContain("Save email");
  });
});
