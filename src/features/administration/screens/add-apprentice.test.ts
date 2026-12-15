import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AddApprenticeForm } from "./AddApprenticeForm";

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
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => "/administration/apprentices/new",
}));

vi.mock("./add-apprentice-actions", () => ({
  addApprenticeAction: vi.fn(),
}));

const autocare = {
  id: "80f06b62-c953-4acd-aacf-630db3a861c4",
  name: "Autocare Level 2",
  standardCode: "ST0499",
};

describe("Add apprentice page", () => {
  it("asks only for name, programme, and status", () => {
    const html = renderToStaticMarkup(
      createElement(AddApprenticeForm, {
        canAdd: true,
        programmes: [autocare],
        apprentices: [
          {
            gtaId: "GTA-000169",
            firstName: "Alex",
            middleNames: null,
            lastName: "Example",
            programmeId: autocare.id,
            programmeLabel: "Autocare L2 (ST0499)",
            status: "in_learning",
            createdAt: "2026-11-09T12:00:00.000Z",
            updatedAt: "2026-11-09T12:00:00.000Z",
          },
        ],
        loadError: null,
      }),
    );

    expect(html).toContain('data-add-apprentice="live"');
    expect(html).toContain('data-entry-field="firstName"');
    expect(html).toContain('data-entry-field="lastName"');
    expect(html).toContain('data-entry-field="middleNames"');
    expect(html).toContain('data-entry-field="email"');
    expect(html).toContain(">Email<");
    expect(html).toContain('data-entry-field="phone"');
    expect(html).toContain(">Phone<");
    expect(html).toContain('data-entry-field="programmeId"');
    expect(html).toContain('data-entry-field="status"');
    expect(html).toContain("In learning");
    expect(html).toContain("No programme");
    expect(html).toContain("GTA-000169");
    expect(html).toContain('href="/administration/apprentices/GTA-000169"');
    expect(html).toContain("Apprenticeship Management");
    expect(html).toContain("Autocare L2 (ST0499)");
    expect(html).toContain(">Add apprentice<");
    expect(html).toContain("Search apprentices");
    expect(html).toContain("Search by GTA ID, name, programme, or status");
    expect(html).not.toContain("EXAMPLE DATA");
    expect(html).not.toContain("Saving is disabled");
    expect(html).not.toContain("Future reviews");
    expect(html).not.toContain("reviewer");
    expect(html).not.toContain("Planned review");
    expect(html).not.toContain("Employer");
    expect(html).not.toContain("Start date");
    expect(html).not.toContain("Tutor");
    expect(html).not.toContain("Notes");
  });

  it("hides the form when the signed-in person cannot add", () => {
    const html = renderToStaticMarkup(
      createElement(AddApprenticeForm, {
        canAdd: false,
        programmes: [autocare],
        apprentices: [],
        loadError: "Apprentices could not be loaded. permission denied",
      }),
    );
    expect(html).toContain("Only Administrator and Management can add one.");
    expect(html).toContain("Apprentices could not be loaded. permission denied");
    expect(html).not.toContain("data-add-panel");
    expect(html).not.toContain('type="submit"');
    expect(html).toContain("No apprentices yet.");
  });

  it("shows each existing apprentice with the same name and does not offer a plain save", () => {
    const html = renderToStaticMarkup(
      createElement(AddApprenticeForm, {
        canAdd: true,
        programmes: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            name: "Heavy Vehicle Technician Level 3",
            standardCode: "ST0001",
          },
        ],
        apprentices: [],
        loadError: null,
        initialEntry: {
          firstName: "Dawid",
          lastName: "Kalinowski",
          programmeId: "11111111-1111-4111-8111-111111111111",
        },
        initialNameClash: [
          {
            gtaId: "GTA-000183",
            firstName: "Dawid",
            middleNames: null,
            lastName: "Kalinowski",
            programmeName: "Heavy Vehicle Technician Level 3",
            status: "in_learning",
            createdAt: "2026-12-14T12:00:00.000Z",
          },
          {
            gtaId: "GTA-000187",
            firstName: "Dawid",
            middleNames: "James",
            lastName: "Kalinowski",
            programmeName: null,
            status: "break_in_learning",
            createdAt: "2026-12-15T10:27:00.000Z",
          },
        ],
      }),
    );

    expect(html).toContain('data-name-clash="warning"');
    expect(html).toContain("This name is already on the Portal");
    expect(html).toContain(
      "An apprentice called Dawid Kalinowski already exists. Check this is not the same person before adding another record.",
    );
    expect(html).toContain("Dawid Kalinowski · GTA-000183");
    expect(html).toContain("Heavy Vehicle Technician Level 3 · added 14 Dec 2026");
    expect(html).toContain("In learning");
    expect(html).toContain('href="/administration/apprentices/GTA-000183"');
    expect(html).toContain(">Open record<");
    expect(html).toContain("Dawid James Kalinowski · GTA-000187");
    expect(html).toContain("No programme · added 15 Dec 2026");
    expect(html).toContain("Break in learning");
    expect(html).toContain('href="/administration/apprentices/GTA-000187"');
    expect(html).toContain('data-name-clash-cancel=""');
    expect(html).toContain(">Cancel<");
    expect(html).toContain('data-name-clash-confirm=""');
    expect(html).toContain("Add as a different person");
    expect(html).toContain('value="Dawid"');
    expect(html).toContain('value="Kalinowski"');
    expect(html).not.toContain(">Add apprentice</button>");
    expect(html).not.toContain("Learner");
    expect(html).toContain("Apprenticeship Management");
  });
});
