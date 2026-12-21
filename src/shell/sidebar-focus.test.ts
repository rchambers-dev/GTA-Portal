import { createElement } from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { NavSection } from "@/lib/portal/types";
import { NavIcon } from "./nav-icons";
import { SidebarSections } from "./SidebarNavigation";
import {
  SIDEBAR_FOCUS_GROUPS,
  activeHref,
  focusAfterNavigation,
  groupForPath,
  initialFocus,
  toggleHeading,
} from "./sidebar-focus";

const sections: NavSection[] = [
  {
    items: [
      { href: "/administration/dashboard", label: "Administration Dashboard", permission: "admin.workspace.view" },
      { href: "/administration/messages", label: "Messages", permission: "messages.view" },
    ],
  },
  {
    title: "Apprenticeship Management",
    items: [
      { href: "/administration/programmes", label: "Apprenticeships", permission: "admin.records.manage" },
      { href: "/administration/enrolments", label: "Apprentice Enrolments", permission: "admin.records.manage" },
      { href: "/administration/apprentices/new", label: "Add apprentice", permission: "admin.records.manage" },
    ],
  },
  {
    title: "Staff Management",
    items: [{ href: "/staff-records?from=administration", label: "Staff Records", permission: "admin.users.manage" }],
  },
  {
    title: "Marketing & Recruitment",
    items: [{ href: "/administration/marketing", label: "Overview", permission: "admin.records.manage" }],
  },
  {
    title: "Onboarding",
    items: [
      { href: "/administration/onboarding", label: "Overview", permission: "admin.records.manage" },
      { href: "/administration/onboarding/candidates", label: "Applicants", permission: "admin.records.manage" },
      { href: "/administration/onboarding/directory", label: "Directory", permission: "admin.records.manage" },
    ],
  },
];

function renderNav(pathname: string, focused: string | null) {
  return renderToStaticMarkup(
    createElement(SidebarSections, {
      navigation: sections,
      pathname,
      focused,
      onToggle: () => undefined,
    }),
  );
}

describe("sidebar category toggle", () => {
  it("opens only the clicked group and the same heading restores the full nav", () => {
    const closed = { focused: null, dismissed: null };
    const opened = toggleHeading(closed, "Onboarding");
    expect(opened).toEqual({ focused: "Onboarding", dismissed: null });
    expect(toggleHeading(opened, "Onboarding")).toEqual({
      focused: null,
      dismissed: "Onboarding",
    });

    const normal = renderNav("/administration/dashboard", null);
    expect(normal).toContain(">Onboarding<");
    expect(normal).toContain(">Marketing &amp; Recruitment<");
    expect(normal).toContain(">Staff Management<");
    expect(normal).not.toContain("Staff Records");
    expect(normal).toContain(">Apprenticeship Management<");
    expect(normal).toContain("Administration Dashboard");
    expect(normal).not.toContain("Add apprentice");
    expect(normal).toContain('aria-expanded="false"');
    expect(normal).toContain('data-chevron="right"');
    expect(normal).not.toContain('data-chevron="left"');

    const focused = renderNav("/administration/apprentices/new", "Apprenticeship Management");
    expect(focused).toContain(">Apprenticeship Management<");
    expect(focused).toContain("Add apprentice");
    expect(focused).toContain("Apprentice Enrolments");
    expect(focused).not.toContain("Administration Dashboard");
    expect(focused).not.toContain(">Onboarding<");
    expect(focused).toContain('aria-expanded="true"');
    expect(focused).toContain('data-chevron="left"');
    expect(focused).not.toContain('data-chevron="right"');
    expect(focused).toContain('href="/administration/apprentices/new"');
  });

  it("keeps one active leaf and stays focused across child routes", () => {
    const pathname = "/administration/apprentices/new";
    expect(groupForPath(sections, pathname)).toBe("Apprenticeship Management");
    expect(activeHref(pathname, sections[1].items)).toBe("/administration/apprentices/new");
    expect(initialFocus(sections, pathname).focused).toBe("Apprenticeship Management");
    const html = renderNav(pathname, "Apprenticeship Management");
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toContain('href="/administration/apprentices/new"');
    const record = "/administration/apprentices/GTA-000002";
    expect(groupForPath(sections, record)).toBe("Apprenticeship Management");
    expect(activeHref(record, sections[1].items)).toBeNull();
    expect(initialFocus(sections, record).focused).toBe("Apprenticeship Management");
    expect(groupForPath(sections, "/administration/onboarding/candidates/GTA-C-1")).toBe("Onboarding");
    const stayed = focusAfterNavigation(
      { focused: "Onboarding", dismissed: null },
      "Onboarding",
    );
    expect(stayed.focused).toBe("Onboarding");
    const dismissed = toggleHeading(stayed, "Onboarding");
    expect(focusAfterNavigation(dismissed, "Onboarding").focused).toBeNull();
    expect(focusAfterNavigation(dismissed, null)).toEqual({ focused: null, dismissed: null });
  });

  it("uses distinct category icons, wrapping labels, and a collapsed rail", () => {
    const css = readFileSync(
      path.join(process.cwd(), "src/shell/SidebarNavigation.module.css"),
      "utf8",
    );
    expect(css).toMatch(/\.categoryButton[\s\S]*min-height:\s*2\.5rem/);
    expect(css).toMatch(/\.categoryButton[\s\S]*grid-template-columns:\s*2\.5rem minmax\(0,\s*1fr\) auto/);
    expect(css).toMatch(/\.link,\s*\.linkActive\s*\{[^}]*grid-template-columns:\s*2\.5rem minmax\(0,\s*1fr\) auto/s);
    expect(css).toMatch(/\.link,\s*\.linkActive\s*\{[^}]*min-height:\s*2\.5rem/s);
    expect(css).toMatch(/\.categoryButton[\s\S]*text-transform:\s*none/);
    expect(css).toMatch(/\.categoryLabel\s*\{[^}]*white-space:\s*normal/s);
    expect(css).toMatch(/\.categoryLabel\s*\{[^}]*line-height:\s*1\.25/s);
    expect(css).toMatch(/\.label\s*\{[^}]*white-space:\s*normal/s);
    expect(css).toMatch(/\.sidebarInner\s*\{[^}]*width:\s*var\(--sidebar-width\)/s);
    expect(css).toMatch(/\.sectionTitle\s*\{[^}]*opacity:\s*0/s);
    expect(css).not.toMatch(/\.sectionTitle\s*\{[^}]*max-height:\s*0/s);
    expect(css).not.toMatch(/\.footer\s*\{[^}]*max-height:\s*0/s);
    expect(css).toMatch(/\.link,\s*\.linkActive\s*\{[^}]*height:\s*auto/s);
    expect(css).toMatch(/\.link,\s*\.linkActive\s*\{[^}]*line-height:\s*1\.25/s);
    expect(css).toMatch(/\.link,\s*\.linkActive\s*\{[^}]*align-items:\s*center/s);
    expect(css).not.toMatch(/text-overflow:\s*ellipsis/);
    expect(css).toMatch(/\.chevronTrail\s*\{[^}]*display:\s*grid/s);
    expect(css).toContain(".sidebarSlot:hover .chevronTrail");
    expect(css).toContain(".sidebarSlot:hover .sidebar");
    expect(css).not.toMatch(/\.categoryButtonOpen \.icon[\s\S]*display:\s*none/);
    expect(css).toContain("scrollbar-gutter: stable");
    const source = readFileSync(
      path.join(process.cwd(), "src/shell/SidebarNavigation.tsx"),
      "utf8",
    );
    expect(source).toContain("sidebarInner");
    expect(css).toMatch(/\.logoMark\s*\{[^}]*width:\s*2\.5rem/s);
    expect(css).toMatch(/\.logoMark\s*\{[^}]*background:\s*#fff/s);
    expect(source).toContain("logoMark");
    expect(source).toContain('src="/gta-logo.png"');
    expect(source).toContain("GTA Apprenticeship");
    expect(source).toContain('data-chevron={open ? "left" : "right"}');
    const html = renderNav("/administration/dashboard", null);
    const icons = [...html.matchAll(/data-category-icon="([^"]+)"([\s\S]*?)<\/span>/g)].map(
      (match) => [match[1], match[2]] as const,
    );
    expect(icons.map(([name]) => name)).toEqual([
      "Apprenticeship Management",
      "Staff Management",
      "Marketing &amp; Recruitment",
      "Onboarding",
    ]);
    expect(new Set(icons.map(([, svg]) => svg)).size).toBe(4);
    expect(icons.find(([name]) => name === "Staff Management")?.[1]).toContain(
      renderToStaticMarkup(createElement(NavIcon, { href: "/category/staff" })),
    );
    expect(SIDEBAR_FOCUS_GROUPS).toContain("Staff Management");
    expect(html).toContain('title="Apprenticeship Management"');
    expect(html).toContain('aria-label="Onboarding, show pages"');
    const open = renderNav("/administration/onboarding", "Onboarding");
    expect(open).toContain('aria-label="Onboarding, return to main navigation"');
    expect(open).toContain('data-chevron="left"');
  });

  it("focuses Apprenticeship Management for Add garage and Staff Management for Closed days", () => {
    const nav: NavSection[] = [
      {
        title: "Apprenticeship Management",
        items: [
          { href: "/management/apprentices/new", label: "Add apprentice", permission: "admin.records.manage" },
          { href: "/management/employers/new", label: "Add garage", permission: "admin.records.manage" },
        ],
      },
      {
        title: "Staff Management",
        items: [
          { href: "/staff-records?from=management", label: "Staff Records", permission: "admin.users.manage" },
          {
            href: "/management/settings/closed-days",
            label: "Closed days",
            permission: "management.workspace.view",
          },
        ],
      },
    ];
    expect(groupForPath(nav, "/management/employers/new")).toBe("Apprenticeship Management");
    expect(activeHref("/management/employers/new", nav[0].items)).toBe("/management/employers/new");
    expect(initialFocus(nav, "/management/employers/new").focused).toBe("Apprenticeship Management");
    expect(groupForPath(nav, "/management/settings/closed-days")).toBe("Staff Management");
    expect(initialFocus(nav, "/management/settings/closed-days").focused).toBe("Staff Management");
    const html = renderToStaticMarkup(
      createElement(SidebarSections, {
        navigation: nav,
        pathname: "/management/settings/closed-days",
        focused: "Staff Management",
        onToggle: () => undefined,
      }),
    );
    expect(html).toContain(">Staff Management<");
    expect(html).toContain('href="/management/settings/closed-days"');
    expect(html).toContain('aria-current="page"');
    expect(html).not.toContain("Add garage");
    const garage = renderToStaticMarkup(
      createElement(SidebarSections, {
        navigation: nav,
        pathname: "/management/employers/new",
        focused: "Apprenticeship Management",
        onToggle: () => undefined,
      }),
    );
    expect(garage).toContain("Add garage");
    expect(garage).toContain('href="/management/employers/new"');
    expect(garage).not.toContain("Closed days");
  });

  it("opens the Apprentice category for progression BRAG and uses the person icon", () => {
    const nav: NavSection[] = [
      {
        items: [
          { href: "/management/dashboard", label: "Management Dashboard", permission: "management.workspace.view" },
        ],
      },
      {
        title: "Apprentice",
        items: [
          {
            href: "/management/apprentice-brag",
            label: "Apprentice progression BRAG",
            permission: "management.programme.setup",
          },
        ],
      },
      {
        title: "Apprenticeship Management",
        items: [
          { href: "/management/programmes-records", label: "Apprenticeships", permission: "admin.records.manage" },
        ],
      },
    ];
    expect(SIDEBAR_FOCUS_GROUPS).toContain("Apprentice");
    expect(groupForPath(nav, "/management/apprentice-brag")).toBe("Apprentice");
    expect(groupForPath(nav, "/management/apprentice-brag/task/block-1")).toBe("Apprentice");
    expect(initialFocus(nav, "/management/apprentice-brag").focused).toBe("Apprentice");
    expect(activeHref("/management/apprentice-brag", nav[1].items)).toBe("/management/apprentice-brag");
    const html = renderToStaticMarkup(
      createElement(SidebarSections, {
        navigation: nav,
        pathname: "/management/dashboard",
        focused: null,
        onToggle: () => undefined,
      }),
    );
    const icons = [...html.matchAll(/data-category-icon="([^"]+)"([\s\S]*?)<\/span>/g)].map(
      (match) => [match[1], match[2]] as const,
    );
    expect(icons.map(([name]) => name)).toEqual(["Apprentice", "Apprenticeship Management"]);
    expect(icons[0]?.[1]).toContain(
      renderToStaticMarkup(createElement(NavIcon, { href: "/category/apprentice" })),
    );
    expect(icons[0]?.[1]).not.toBe(icons[1]?.[1]);
    const open = renderToStaticMarkup(
      createElement(SidebarSections, {
        navigation: nav,
        pathname: "/management/apprentice-brag",
        focused: "Apprentice",
        onToggle: () => undefined,
      }),
    );
    expect(open).toContain(">Apprentice<");
    expect(open).toContain("Apprentice progression BRAG");
    expect(open).toContain('href="/management/apprentice-brag"');
    expect(open).not.toContain("Apprenticeships");
  });
});
