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

  it("keeps the menu at least as wide as the trigger and expands for longer options", () => {
    const matched = placeSelectMenu(
      { top: 40, left: 24, bottom: 80, width: 120 },
      { width: 1280, height: 800 },
      180,
    );
    expect(matched.width).toBe(120);
    expect(matched.minWidth).toBe(120);
    expect(matched.maxWidth).toBe(420);

    const expanded = placeSelectMenu(
      { top: 40, left: 24, bottom: 80, width: 120 },
      { width: 1280, height: 800 },
      180,
      280,
    );
    expect(expanded.width).toBe(280);
    expect(expanded.minWidth).toBe(120);
    expect(expanded.left).toBe(24);
  });

  it("caps an expanded menu and shifts it left so it stays inside the viewport", () => {
    const capped = placeSelectMenu(
      { top: 40, left: 24, bottom: 80, width: 120 },
      { width: 1280, height: 800 },
      180,
      640,
    );
    expect(capped.width).toBe(420);
    expect(capped.maxWidth).toBe(420);

    const nearRight = placeSelectMenu(
      { top: 40, left: 1100, bottom: 80, width: 120 },
      { width: 1280, height: 800 },
      180,
      360,
    );
    expect(nearRight.width).toBe(360);
    expect(nearRight.left).toBe(1280 - 360 - 8);
    expect(nearRight.left + nearRight.width).toBeLessThanOrEqual(1280 - 8);

    const narrowViewport = placeSelectMenu(
      { top: 40, left: 40, bottom: 80, width: 120 },
      { width: 360, height: 800 },
      180,
      400,
    );
    expect(narrowViewport.maxWidth).toBe(360 - 16);
    expect(narrowViewport.width).toBe(360 - 16);
    expect(narrowViewport.left).toBe(8);
    expect(narrowViewport.left + narrowViewport.width).toBeLessThanOrEqual(360 - 8);
  });

  it("lets a wide trigger keep a menu at least as wide as itself", () => {
    const wide = placeSelectMenu(
      { top: 40, left: 24, bottom: 80, width: 520 },
      { width: 1280, height: 800 },
      180,
      300,
    );
    expect(wide.minWidth).toBe(520);
    expect(wide.width).toBe(520);
    expect(wide.maxWidth).toBe(520);
  });
});
