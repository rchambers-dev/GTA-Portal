import { createElement } from "react";
import { describe, expect, it } from "vitest";
import {
  matchTypeahead,
  parseSelectChildren,
  placeSelectMenu,
  prefixedSelectLabel,
  stripSelectPrefix,
} from "./select-options";

describe("select option helpers", () => {
  it("parses option and optgroup children, using text as the value when needed", () => {
    const options = parseSelectChildren([
      createElement("option", { value: "all" }, "All tutors"),
      createElement(
        "optgroup",
        { label: "Sites" },
        createElement("option", null, "Doncaster"),
        createElement("option", { value: "sheffield", disabled: true }, "Sheffield"),
      ),
    ]);
    expect(options).toEqual([
      { value: "all", label: "All tutors", disabled: false },
      { value: "Doncaster", label: "Doncaster", disabled: false, group: "Sites" },
      { value: "sheffield", label: "Sheffield", disabled: true, group: "Sites" },
    ]);
  });

  it("strips a pill prefix from menu labels and restores it on the trigger", () => {
    expect(stripSelectPrefix("Tutor: All tutors", "Tutor")).toBe("All tutors");
    expect(stripSelectPrefix("Dan Hanmer", "Tutor")).toBe("Dan Hanmer");
    expect(prefixedSelectLabel("All tutors", "Tutor")).toBe("Tutor: All tutors");
    expect(prefixedSelectLabel("Dan Hanmer", "Tutor")).toBe("Tutor: Dan Hanmer");
  });

  it("matches type-ahead against option labels", () => {
    const options = [
      { value: "", label: "All tutors" },
      { value: "a", label: "Andrew Ross" },
      { value: "b", label: "Anne-Marie Sanderson" },
    ];
    expect(matchTypeahead(options, "an", 0)).toBe(1);
    expect(matchTypeahead(options, "anne", 0)).toBe(2);
  });

  it("opens below the trigger and flips upward near the bottom edge", () => {
    const below = placeSelectMenu(
      { top: 40, left: 24, bottom: 80, width: 220 },
      { width: 1280, height: 800 },
      180,
    );
    expect(below.placement).toBe("bottom");
    expect(below.left).toBe(24);
    expect(below.top).toBe(86);

    const above = placeSelectMenu(
      { top: 740, left: 24, bottom: 780, width: 220 },
      { width: 1280, height: 800 },
      180,
    );
    expect(above.placement).toBe("top");
    expect(above.top).toBeLessThan(740);
  });
});
