import { describe, expect, it } from "vitest";
import { emptySearchCriteria, parseSearchCriteria, type SearchCriteria } from "./search-criteria";
import {
  buildProgrammeOptions,
  buildTutorOptions,
  formatApprenticeSearchDetail,
  formatEmployerSearchDetail,
  filterSearchDirectory,
  searchDirectoryRows,
  type SearchCandidate,
  type SearchDirectoryCorpus,
  type SearchEmployer,
  type SearchLearner,
} from "./search-directory";

function criteria(patch: Partial<SearchCriteria> = {}): SearchCriteria {
  return { ...emptySearchCriteria(), ...patch };
}

const learners: SearchLearner[] = [
  {
    gtaId: "GTA-000012",
    name: "Joel Richardson",
    detail: "BCA · Doncaster depot · DN1 2AA",
    searchText: "Joel Richardson GTA-000012 BCA Doncaster depot DN1 2AA Dan Hanmer",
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
    detail: "BCA · Balby site",
    searchText: "Amina Shah GTA-000044 BCA Balby",
    status: "completed",
    programmeId: "prog-1",
    tutorId: "tutor-2",
    inLearning: false,
    reviewDue: false,
    concern: true,
    statusLabel: "Completed",
  },
  {
    gtaId: "GTA-000055",
    name: "Callum Reid",
    detail: "BCA · Doncaster",
    searchText: "Callum Reid GTA-000055 BCA Doncaster",
    status: "in_learning",
    programmeId: "prog-1",
    tutorId: "tutor-1",
    inLearning: true,
    reviewDue: true,
    concern: true,
    statusLabel: "In learning",
  },
  {
    gtaId: "GTA-000087",
    name: "Fiona Blake",
    detail: "Don Valley · Autocare",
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

const employers: SearchEmployer[] = [
  { id: "GTA-EMP-000001", name: "BCA", detail: "4 sites", searchText: "BCA GTA-EMP-000001 Doncaster DN1 2AA" },
  { id: "GTA-EMP-000002", name: "Don Valley", detail: "1 site", searchText: "Don Valley GTA-EMP-000002" },
];

const candidates: SearchCandidate[] = [
  {
    id: "GTA-C-000042",
    name: "Maya Henshaw",
    detail: "BCA · employer needed",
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
];

const rows = { learners, employers, candidates };

const corpus: SearchDirectoryCorpus = {
  programmes: [
    { id: "prog-1", name: "Level 3 Engineering Technician" },
    { id: "prog-2", name: "Level 2 Autocare" },
  ],
  tutors: [
    { id: "tutor-1", name: "Priya Shah" },
    { id: "tutor-2", name: "Mark Reid" },
  ],
  ...rows,
  loadError: null,
};

describe("search directory", () => {
  it("searches learners, employers and candidates, and keeps people who have left", () => {
    const open = searchDirectoryRows({ needle: "bca", criteria: emptySearchCriteria(), ...rows });
    expect(open.learners.map((row) => row.name)).toEqual(["Amina Shah", "Callum Reid", "Joel Richardson"]);
    expect(open.employers.map((row) => row.name)).toEqual(["BCA"]);
    expect(open.candidates.map((row) => row.id)).toEqual(["GTA-C-000042"]);
  });

  it("returns every matching row unless a caller asks for a slice", () => {
    const many = Array.from({ length: 12 }, (_, index) => ({
      ...learners[0],
      gtaId: `GTA-0001${String(index).padStart(2, "0")}`,
      name: `Learner ${String(index).padStart(2, "0")}`,
    }));
    const open = searchDirectoryRows({
      needle: "",
      criteria: criteria({ recordType: "apprentices" }),
      learners: many,
      employers,
      candidates,
    });
    expect(open.learners).toHaveLength(12);
    expect(open.totals.learners).toBe(12);

    const sliced = searchDirectoryRows({
      needle: "",
      criteria: criteria({ recordType: "apprentices" }),
      learners: many,
      employers,
      candidates,
      limits: { learners: 10 },
    });
    expect(sliced.learners).toHaveLength(10);
    expect(sliced.totals.learners).toBe(12);
  });

  it("stays empty with no search and no filters, and browses as soon as a filter is on", () => {
    const open = searchDirectoryRows({
      needle: "  ",
      criteria: emptySearchCriteria(),
      ...rows,
      limits: { learners: 1, employers: 10, applicants: 10 },
    });
    expect(open.learners).toEqual([]);
    expect(open.employers).toEqual([]);
    expect(open.candidates).toEqual([]);
    expect(open.totals).toEqual({ learners: 0, employers: 0, applicants: 0 });

    const learning = searchDirectoryRows({ needle: "", criteria: criteria({ status: "in_learning" }), ...rows });
    expect(learning.learners.map((row) => row.name)).toEqual(["Callum Reid", "Fiona Blake", "Joel Richardson"]);
    expect(learning.employers).toEqual([]);
    expect(learning.candidates).toEqual([]);
    expect(learning.totals.learners).toBe(3);
  });

  it("combines record type, status, programme, tutor, review due, and concern", () => {
    const combined = searchDirectoryRows({
      needle: "",
      criteria: criteria({
        recordType: "apprentices",
        status: "in_learning",
        programmeId: "prog-1",
        tutorId: "tutor-1",
        reviewDue: true,
        concern: true,
      }),
      ...rows,
    });
    expect(combined.learners.map((row) => row.name)).toEqual(["Callum Reid"]);
    expect(combined.employers).toEqual([]);
    expect(combined.candidates).toEqual([]);

    const people = searchDirectoryRows({
      needle: "bca",
      criteria: criteria({ programmeId: "prog-1", reviewDue: true }),
      ...rows,
    });
    expect(people.learners.map((row) => row.name)).toEqual(["Callum Reid", "Joel Richardson"]);
    expect(people.candidates.map((row) => row.id)).toEqual(["GTA-C-000042"]);
    expect(people.employers).toEqual([]);

    const narrowed = searchDirectoryRows({
      needle: "",
      criteria: criteria({ status: "in_learning", programmeId: "prog-1", reviewDue: true, concern: true }),
      ...rows,
    });
    expect(narrowed.learners.map((row) => row.name)).toEqual(["Callum Reid"]);
    expect(narrowed.candidates).toEqual([]);
    expect(narrowed.employers).toEqual([]);
  });

  it("keeps review due and concern on the people who have them", () => {
    const due = searchDirectoryRows({
      needle: "bca",
      criteria: parseSearchCriteria({ filter: "review_due" }),
      ...rows,
    });
    expect(due.learners.map((row) => row.gtaId)).toEqual(["GTA-000055", "GTA-000012"]);
    expect(due.candidates.map((row) => row.id)).toEqual(["GTA-C-000042"]);
    expect(due.employers).toHaveLength(0);

    const concern = searchDirectoryRows({
      needle: "bca",
      criteria: parseSearchCriteria({ filter: "concern" }),
      ...rows,
    });
    expect(concern.learners.map((row) => row.name)).toEqual(["Amina Shah", "Callum Reid"]);
    expect(concern.employers).toHaveLength(0);
    expect(concern.candidates).toHaveLength(0);

    const legacyLearning = searchDirectoryRows({
      needle: "bca",
      criteria: parseSearchCriteria({ filter: "in_learning" }),
      ...rows,
    });
    expect(legacyLearning.learners.map((row) => row.name)).toEqual(["Callum Reid", "Joel Richardson"]);
    expect(legacyLearning.employers).toHaveLength(0);
    expect(legacyLearning.candidates).toHaveLength(0);
  });

  it("limits employers to employers and applicants to programme and review due", () => {
    const employerBrowse = searchDirectoryRows({
      needle: "",
      criteria: criteria({ recordType: "employers", status: "in_learning", programmeId: "prog-1", concern: true }),
      ...rows,
    });
    expect(employerBrowse.employers.map((row) => row.name)).toEqual(["BCA", "Don Valley"]);
    expect(employerBrowse.learners).toEqual([]);
    expect(employerBrowse.candidates).toEqual([]);

    const applicants = searchDirectoryRows({
      needle: "",
      criteria: criteria({ recordType: "applicants", status: "withdrawn", programmeId: "prog-2", reviewDue: true }),
      ...rows,
    });
    expect(applicants.candidates).toEqual([]);
    expect(applicants.learners).toEqual([]);
    const dueApplicants = searchDirectoryRows({
      needle: "",
      criteria: criteria({ recordType: "applicants", programmeId: "prog-1", reviewDue: true, tutorId: "tutor-1" }),
      ...rows,
    });
    expect(dueApplicants.candidates.map((row) => row.id)).toEqual(["GTA-C-000042"]);
    expect(dueApplicants.learners).toEqual([]);
  });

  it("filters a loaded directory corpus in memory for the Search page", () => {
    const blank = filterSearchDirectory(corpus, "  ", emptySearchCriteria());
    expect(blank.learners).toEqual([]);
    expect(blank.query).toBe("");

    const status = filterSearchDirectory(corpus, "", criteria({ status: "in_learning" }));
    expect(status.learners.map((row) => row.name)).toEqual(["Callum Reid", "Fiona Blake", "Joel Richardson"]);
    expect(status.employers).toEqual([]);
    expect(status.programmes).toHaveLength(2);

    const programme = filterSearchDirectory(corpus, "", criteria({ programmeId: "prog-2" }));
    expect(programme.learners.map((row) => row.name)).toEqual(["Fiona Blake"]);
    expect(programme.candidates.map((row) => row.id)).toEqual(["GTA-C-000043"]);

    const tutor = filterSearchDirectory(corpus, "", criteria({ tutorId: "tutor-2" }));
    expect(tutor.learners.map((row) => row.name)).toEqual(["Amina Shah"]);

    const due = filterSearchDirectory(corpus, "bca", criteria({ reviewDue: true }));
    expect(due.learners.map((row) => row.gtaId)).toEqual(["GTA-000055", "GTA-000012"]);
    expect(due.candidates.map((row) => row.id)).toEqual(["GTA-C-000042"]);

    const concern = filterSearchDirectory(corpus, "bca", criteria({ concern: true }));
    expect(concern.learners.map((row) => row.name)).toEqual(["Amina Shah", "Callum Reid"]);

    const employersOnly = filterSearchDirectory(corpus, "", criteria({ recordType: "employers" }));
    expect(employersOnly.employers.map((row) => row.name)).toEqual(["BCA", "Don Valley"]);
    expect(employersOnly.learners).toEqual([]);
  });

  it("sorts programme and tutor choices from the live lists", () => {
    expect(
      buildProgrammeOptions([
        { id: "b", name: "zeta" },
        { id: "a", name: " Alpha " },
        { id: "c", name: "" },
        { id: "d", name: "alpha two" },
      ]).map((option) => option.name),
    ).toEqual(["Alpha", "alpha two", "zeta"]);
    expect(
      buildTutorOptions(
        [{ tutor_id: "t2" }, { tutor_id: "t1" }, { tutor_id: "t2" }, { tutor_id: "t3" }],
        [
          { id: "t1", display_name: "Priya Shah", email: null },
          { id: "t2", display_name: " ", email: "mark@example.test" },
          { id: "t3", display_name: null, email: "  " },
          { id: "t9", display_name: "Not assigned", email: null },
        ],
      ).map((option) => option.name),
    ).toEqual(["mark@example.test", "Priya Shah"]);
  });

  it("formats an apprentice line and an employer line for the full-width rows", () => {
    expect(
      formatApprenticeSearchDetail({
        employer: "BCA",
        site: "Barnby Dun with Kirk Sandall",
        postcode: "DN2 4SF",
        manager: "Jane Smith",
        programme: "Vehicle Damage Panel Level 3",
        tutor: "Alex Tutor",
      }),
    ).toBe("BCA · Barnby Dun with Kirk Sandall · DN2 4SF · Jane Smith · Vehicle Damage Panel Level 3 · Alex Tutor");
    expect(
      formatEmployerSearchDetail({
        places: ["Barnby Dun with Kirk Sandall DN2 4SF", "Balby DN4 8AA", "Doncaster DN1 1AA", "Armthorpe DN3 3AA"],
        siteCount: 4,
        managerCount: 1,
        apprenticeCount: 2,
      }),
    ).toBe(
      "Barnby Dun with Kirk Sandall DN2 4SF, Balby DN4 8AA, Doncaster DN1 1AA and 1 more · 4 sites · 1 manager · 2 apprentices",
    );
  });
});
