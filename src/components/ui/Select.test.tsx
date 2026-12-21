/** @vitest-environment happy-dom */

import { act, createElement } from "react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Select } from "./Select";

const OPTIONS = [
  { value: "", label: "All tutors" },
  { value: "andrew", label: "Andrew Ross" },
  { value: "anne", label: "Anne-Marie Sanderson" },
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

describe("Select", () => {
  let roots: Array<{ host: HTMLDivElement; root: Root }> = [];

  afterEach(() => {
    for (const item of roots) {
      act(() => item.root.unmount());
      item.host.remove();
    }
    roots = [];
    document.body.innerHTML = "";
  });

  it("renders a hidden named input for native form submission", () => {
    const html = renderToStaticMarkup(
      createElement(Select, {
        name: "tutor",
        defaultValue: "andrew",
        options: OPTIONS,
      }),
    );
    expect(html).toContain('type="hidden"');
    expect(html).toContain('name="tutor"');
    expect(html).toContain('value="andrew"');
    expect(html).toContain('role="combobox"');
    expect(html).toContain("Andrew Ross");
    expect(html).not.toContain("<select");
  });

  it("shows a prefixed pill label while keeping menu labels clean", () => {
    const html = renderToStaticMarkup(
      createElement(Select, {
        value: "",
        prefix: "Tutor",
        variant: "pill",
        options: OPTIONS,
        onChange: () => undefined,
      }),
    );
    expect(html).toContain("Tutor: All tutors");
  });

  it("opens a portalled listbox, supports keyboard choice, and writes the named value", async () => {
    const onChange = vi.fn();
    const view = renderClient(
      createElement(
        "form",
        null,
        createElement(Select, {
          name: "status",
          value: "",
          options: OPTIONS,
          onChange,
          "aria-label": "Tutor",
        }),
      ),
    );
    roots.push(view);

    const trigger = view.host.querySelector('[role="combobox"]') as HTMLButtonElement;
    expect(trigger).toBeTruthy();
    await act(async () => {
      trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });

    const list = document.body.querySelector('[role="listbox"]');
    expect(list).toBeTruthy();
    expect(list?.parentElement).toBe(document.body);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect((list as HTMLElement).style.width).toBe("max-content");
    expect((list as HTMLElement).style.minWidth).toMatch(/px$/);

    await act(async () => {
      trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
    await act(async () => {
      trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });

    expect(onChange).toHaveBeenCalledWith("andrew");
  });

  it("updates an uncontrolled named field when a choice is made", async () => {
    const view = renderClient(
      createElement(Select, {
        name: "status",
        defaultValue: "",
        options: OPTIONS,
        "aria-label": "Tutor",
      }),
    );
    roots.push(view);
    const trigger = view.host.querySelector('[role="combobox"]') as HTMLButtonElement;
    await act(async () => {
      trigger.click();
    });
    const andrew = [...document.body.querySelectorAll('[role="option"]')].find((option) =>
      option.textContent?.includes("Andrew Ross"),
    ) as HTMLElement;
    await act(async () => {
      andrew.click();
    });
    const hidden = view.host.querySelector('input[type="hidden"]') as HTMLInputElement;
    expect(hidden.value).toBe("andrew");
    expect(trigger.textContent).toContain("Andrew Ross");
  });

  it("closes on Escape and outside click", async () => {
    const view = renderClient(
      createElement(Select, {
        value: "andrew",
        options: OPTIONS,
        onChange: () => undefined,
        "aria-label": "Tutor",
      }),
    );
    roots.push(view);
    const trigger = view.host.querySelector('[role="combobox"]') as HTMLButtonElement;

    await act(async () => {
      trigger.click();
    });
    expect(document.body.querySelector('[role="listbox"]')).toBeTruthy();

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(document.body.querySelector('[role="listbox"]')).toBeNull();

    await act(async () => {
      trigger.click();
    });
    await act(async () => {
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(document.body.querySelector('[role="listbox"]')).toBeNull();
  });
});
