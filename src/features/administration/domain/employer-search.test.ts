import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmployerSearchField } from "../screens/EmployerSearchField";
import { filterEmployers, employerHighlightIndex, type EmployerSearchChoice } from "./employer-search";

const employers: EmployerSearchChoice[] = [
  { id: "bca", name: "BCA" },
  { id: "north", name: "Northside Truck & Van Ltd" },
  { id: "oc", name: "OC Motor Repair Ltd" },
  { id: "key", name: "Key Kars Workshops Ltd" },
];

describe("employer search", () => {
  it("matches anywhere in the name and ignores case", () => {
    expect(filterEmployers(employers, "motor").map((item) => item.id)).toEqual(["oc"]);
    expect(filterEmployers(employers, "LTD").map((item) => item.id)).toEqual(["north", "oc", "key"]);
    expect(filterEmployers(employers, "  ka  ").map((item) => item.id)).toEqual(["key"]);
  });

  it("returns every employer when the query is empty, and none when nothing matches", () => {
    expect(filterEmployers(employers, "   ")).toEqual(employers);
    expect(filterEmployers(employers, "zzz")).toEqual([]);
  });

  it("shows the current employer on a closed dropdown", () => {
    const picked = renderToStaticMarkup(
      createElement(EmployerSearchField, {
        employers: [
          { employerId: "bca", companyName: "BCA" },
          { employerId: "oc", companyName: "OC Motor Repair Ltd" },
        ],
        value: "oc",
        onChange: () => undefined,
      }),
    );
    expect(picked).toContain("OC Motor Repair Ltd");
    expect(picked).toContain('aria-haspopup="listbox"');
    expect(picked).toContain('aria-expanded="false"');
    expect(picked).not.toContain("Search employers");
    const empty = renderToStaticMarkup(
      createElement(EmployerSearchField, {
        employers: [{ employerId: "bca", companyName: "BCA" }],
        value: "",
        onChange: () => undefined,
      }),
    );
    expect(empty).toContain("Choose an employer");
  });

  it("moves the highlight without leaving the list", () => {
    expect(employerHighlightIndex(0, 3, "down")).toBe(1);
    expect(employerHighlightIndex(2, 3, "down")).toBe(2);
    expect(employerHighlightIndex(0, 3, "up")).toBe(0);
    expect(employerHighlightIndex(2, 0, "down")).toBe(0);
  });
});
