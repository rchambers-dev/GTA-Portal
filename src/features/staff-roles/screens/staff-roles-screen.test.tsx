/** @vitest-environment happy-dom */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StaffRoleRow } from "../domain/filter-staff";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const assignStaffRole = vi.hoisted(() =>
  vi.fn(async (_id: string, role: string) => ({ ok: true as const, role, updatedAt: "2026-12-22T09:00:00.000Z" })),
);

vi.mock("./staff-roles-actions", () => ({
  assignStaffRole,
}));

import { StaffRolesEditor } from "./StaffRolesEditor";

const staff: StaffRoleRow[] = [
  { id: "you", name: "Reiss Chambers", initials: "RC", jobTitle: "Director", status: "Active", role: "Management" },
  { id: "anne", name: "Anne-Marie Sanderson", initials: "AS", jobTitle: "Administration Manager", status: "Active", role: "Admin" },
  { id: "ben", name: "Ben Walsh", initials: "BW", jobTitle: "Apprenticeship Tutor", status: "Invited", role: "Staff" },
];

function renderClient(element: React.ReactElement) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(element);
  });
  return { host, root };
}

describe("Staff roles screen", () => {
  let roots: Array<{ host: HTMLDivElement; root: Root }> = [];

  afterEach(() => {
    for (const item of roots) {
      act(() => item.root.unmount());
      item.host.remove();
    }
    roots = [];
    document.body.innerHTML = "";
    assignStaffRole.mockClear();
  });

  function mount() {
    const rendered = renderClient(
      createElement(StaffRolesEditor, {
        staff,
        currentUserId: "you",
        loadError: null,
      }),
    );
    roots.push(rendered);
    return rendered.host;
  }

  it("shows the header, counts, locked You row, and staff list", () => {
    const host = mount();
    expect(host.textContent).toContain("Staff Management › Staff roles");
    expect(host.textContent).toContain("Staff roles");
    expect(host.textContent).toContain("Reiss Chambers");
    expect(host.textContent).toContain("You");
    expect(host.textContent).toContain("Locked (your account)");
    expect(host.textContent).toContain("Anne-Marie Sanderson");
    expect(host.textContent).toContain("Invited");
    expect(host.textContent).toContain("Showing 3 of 3");
    expect(host.textContent).toContain("Changes save automatically");
    const youButtons = [...host.querySelectorAll('[aria-label="Reiss Chambers role"] button')] as HTMLButtonElement[];
    expect(youButtons.every((button) => button.disabled)).toBe(true);
  });

  it("filters and sorts in place", () => {
    const host = mount();
    const search = host.querySelector('input[aria-label="Search staff by name or job title"]') as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    act(() => {
      setValue?.call(search, "tutor");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host.textContent).toContain("Ben Walsh");
    expect(host.textContent).not.toContain("Anne-Marie Sanderson");
    expect(host.textContent).toContain("Showing 1 of 3");

    act(() => {
      setValue?.call(search, "");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const adminCard = [...host.querySelectorAll("button")].find((button) => button.textContent?.includes("Admin") && button.getAttribute("aria-pressed") != null);
    act(() => adminCard?.click());
    expect(host.textContent).toContain("Anne-Marie Sanderson");
    expect(host.textContent).not.toContain("Ben Walsh");
  });

  it("saves a role change in place and updates the counts", async () => {
    const host = mount();
    const staffButtons = [...host.querySelectorAll('[aria-label="Anne-Marie Sanderson role"] button')] as HTMLButtonElement[];
    const toStaff = staffButtons.find((button) => button.textContent === "Staff");
    await act(async () => {
      toStaff?.click();
    });
    expect(assignStaffRole).toHaveBeenCalledWith("anne", "Staff");
    expect(host.textContent).toContain("✓ Saved · just now");
    const counts = [...host.querySelectorAll("button[aria-pressed]")].map((button) => button.textContent);
    expect(counts.some((text) => text?.includes("2") && text.includes("Staff"))).toBe(true);
    expect(counts.some((text) => text?.includes("0") && text.includes("Admin"))).toBe(true);
  });
});
