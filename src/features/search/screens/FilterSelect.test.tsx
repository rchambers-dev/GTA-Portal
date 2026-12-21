/** @vitest-environment happy-dom */

import { act, createElement } from "react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FilterSelect } from "./FilterSelect";

const OPTIONS = [
  { value: "dan", label: "Dan Hanmer" },
  { value: "anne", label: "Anne-Marie Sanderson" },
];

describe("Search FilterSelect", () => {
  let roots: Array<{ host: HTMLDivElement; root: Root }> = [];

  afterEach(() => {
    for (const item of roots) {
      act(() => item.root.unmount());
      item.host.remove();
    }
    roots = [];
    document.body.innerHTML = "";
  });

  it("shows a short unset label and the selected option when a value is set", () => {
    const unset = renderToStaticMarkup(
      createElement(FilterSelect, {
        name: "tutor",
        label: "Tutor",
        value: "",
        options: OPTIONS,
        onChange: () => undefined,
      }),
    );
    expect(unset).toContain(">Tutor<");
    expect(unset).not.toContain("Tutor: All tutors");
    expect(unset).toContain('name="tutor"');
    expect(unset).not.toContain("<select");

    const set = renderToStaticMarkup(
      createElement(FilterSelect, {
        name: "tutor",
        label: "Tutor",
        value: "dan",
        options: OPTIONS,
        onChange: () => undefined,
      }),
    );
    expect(set).toContain("Dan Hanmer");
    expect(set).toContain('data-active="true"');
    expect(set).toContain('value="dan"');
  });

  it("opens a compact menu and reports the chosen tutor", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    roots.push({ host, root });
    const onChange = vi.fn();

    await act(async () => {
      root.render(
        createElement(FilterSelect, {
          name: "tutor",
          label: "Tutor",
          value: "",
          options: OPTIONS,
          onChange,
        }),
      );
    });

    const trigger = host.querySelector('[role="combobox"]') as HTMLButtonElement;
    expect(trigger.textContent).toContain("Tutor");

    await act(async () => {
      trigger.click();
    });

    const labels = [...document.body.querySelectorAll('[role="option"]')].map(
      (option) => option.textContent?.replace("✓", "").trim(),
    );
    expect(labels).toEqual(["Dan Hanmer", "Anne-Marie Sanderson"]);

    const dan = [...document.body.querySelectorAll('[role="option"]')].find((option) =>
      option.textContent?.includes("Dan Hanmer"),
    ) as HTMLElement;
    await act(async () => {
      dan.click();
    });

    expect(onChange).toHaveBeenCalledWith("dan");
  });
});
