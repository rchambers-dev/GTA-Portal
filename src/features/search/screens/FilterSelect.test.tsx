/** @vitest-environment happy-dom */

import { act, createElement } from "react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FilterSelect } from "./FilterSelect";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => createElement("a", { href, ...props }, children),
}));

const OPTIONS = [
  { value: "", label: "Tutor: All tutors" },
  { value: "dan", label: "Tutor: Dan Hanmer" },
  { value: "anne", label: "Tutor: Anne-Marie Sanderson" },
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

  it("keeps the prefixed pill label and GET field names", () => {
    const html = renderToStaticMarkup(
      createElement(FilterSelect, {
        action: "/administration/search",
        name: "tutor",
        label: "Tutor",
        value: "dan",
        options: OPTIONS,
        clearHref: "/administration/search",
        hidden: [{ name: "q", value: "bca" }],
      }),
    );
    expect(html).toContain("Tutor: Dan Hanmer");
    expect(html).toContain('name="tutor"');
    expect(html).toContain('value="dan"');
    expect(html).toContain('name="q"');
    expect(html).toContain('method="get"');
    expect(html).not.toContain("<select");
  });

  it("opens a menu of unprefixed labels and submits the GET form", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    roots.push({ host, root });

    await act(async () => {
      root.render(
        createElement(FilterSelect, {
          action: "/administration/search",
          name: "tutor",
          label: "Tutor",
          value: "",
          options: OPTIONS,
          hidden: [{ name: "q", value: "bca" }],
        }),
      );
    });

    const form = host.querySelector("form") as HTMLFormElement;
    let submittedTutor = "";
    const submit = vi.fn((event: Event) => {
      event.preventDefault();
      submittedTutor = (host.querySelector('input[name="tutor"]') as HTMLInputElement).value;
    });
    form.addEventListener("submit", submit);
    form.requestSubmit = () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    };

    const trigger = host.querySelector('[role="combobox"]') as HTMLButtonElement;
    expect(trigger.textContent).toContain("Tutor: All tutors");

    await act(async () => {
      trigger.click();
    });

    const labels = [...document.body.querySelectorAll('[role="option"]')].map(
      (option) => option.textContent?.replace("✓", "").trim(),
    );
    expect(labels).toEqual(["All tutors", "Dan Hanmer", "Anne-Marie Sanderson"]);
    expect(labels.some((label) => label?.includes("Tutor:"))).toBe(false);

    const dan = [...document.body.querySelectorAll('[role="option"]')].find((option) =>
      option.textContent?.includes("Dan Hanmer"),
    ) as HTMLElement;
    await act(async () => {
      dan.click();
    });

    expect(submit).toHaveBeenCalled();
    expect(submittedTutor).toBe("dan");
  });
});
