import {
  Children,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
  group?: string;
};

export type SelectMenuPlacement = {
  top: number;
  left: number;
  width: number;
  minWidth: number;
  maxWidth: number;
  maxHeight: number;
  placement: "bottom" | "top";
};

const MENU_GAP = 6;
const MENU_MAX_HEIGHT = 280;
const MENU_MAX_WIDTH = 420;
const VIEWPORT_PAD = 8;

export function nodeText(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (isValidElement(node)) {
    return nodeText((node.props as { children?: ReactNode }).children);
  }
  return "";
}

function isOptionElement(child: ReactElement): boolean {
  return child.type === "option";
}

function isOptgroupElement(child: ReactElement): boolean {
  return child.type === "optgroup";
}

export function parseSelectChildren(children: ReactNode): SelectOption[] {
  const options: SelectOption[] = [];

  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;

    if (isOptionElement(child)) {
      const props = child.props as {
        value?: string | number;
        disabled?: boolean;
        children?: ReactNode;
        label?: string;
      };
      const label = props.label ?? nodeText(props.children);
      const value =
        props.value !== undefined && props.value !== null
          ? String(props.value)
          : label;
      options.push({
        value,
        label,
        disabled: Boolean(props.disabled),
      });
      return;
    }

    if (isOptgroupElement(child)) {
      const props = child.props as {
        label?: string;
        children?: ReactNode;
      };
      for (const option of parseSelectChildren(props.children)) {
        options.push({ ...option, group: props.label });
      }
      return;
    }

    const nested = (child.props as { children?: ReactNode }).children;
    if (nested != null) {
      options.push(...parseSelectChildren(nested));
    }
  });

  return options;
}

export function stripSelectPrefix(label: string, prefix?: string): string {
  if (!prefix) return label;
  const needle = `${prefix}: `;
  return label.startsWith(needle) ? label.slice(needle.length) : label;
}

export function prefixedSelectLabel(
  label: string,
  prefix?: string,
): string {
  if (!prefix) return label;
  const stripped = stripSelectPrefix(label, prefix);
  return `${prefix}: ${stripped}`;
}

export function firstEnabledIndex(options: SelectOption[]): number {
  const index = options.findIndex((option) => !option.disabled);
  return index >= 0 ? index : 0;
}

export function lastEnabledIndex(options: SelectOption[]): number {
  for (let index = options.length - 1; index >= 0; index -= 1) {
    if (!options[index]?.disabled) return index;
  }
  return Math.max(options.length - 1, 0);
}

export function nextEnabledIndex(
  options: SelectOption[],
  from: number,
  direction: 1 | -1,
): number {
  if (options.length === 0) return 0;
  let index = from;
  for (let step = 0; step < options.length; step += 1) {
    index = (index + direction + options.length) % options.length;
    if (!options[index]?.disabled) return index;
  }
  return from;
}

export function matchTypeahead(
  options: SelectOption[],
  query: string,
  fromIndex: number,
): number {
  const needle = query.trim().toLowerCase();
  if (!needle) return fromIndex;
  const start = Math.max(fromIndex, 0);
  for (let offset = 0; offset < options.length; offset += 1) {
    const index = (start + offset) % options.length;
    const option = options[index];
    if (!option || option.disabled) continue;
    if (option.label.toLowerCase().startsWith(needle)) return index;
  }
  return fromIndex;
}

export function resolveSelectValue(
  value: string | undefined,
  defaultValue: string | undefined,
  options: SelectOption[],
): string {
  if (value !== undefined) return value;
  if (defaultValue !== undefined) return defaultValue;
  const first = options.find((option) => !option.disabled) ?? options[0];
  return first?.value ?? "";
}

export function placeSelectMenu(
  trigger: { top: number; left: number; bottom: number; width: number },
  viewport: { width: number; height: number },
  menuHeight = MENU_MAX_HEIGHT,
  menuWidth?: number,
): SelectMenuPlacement {
  const minWidth = Math.max(trigger.width, 8);
  const viewportMax = Math.max(viewport.width - VIEWPORT_PAD * 2, 8);
  const maxWidth = Math.max(minWidth, Math.min(MENU_MAX_WIDTH, viewportMax));
  const desiredWidth = Math.max(minWidth, menuWidth ?? minWidth);
  const width = Math.min(desiredWidth, maxWidth);
  const left = Math.min(
    Math.max(VIEWPORT_PAD, trigger.left),
    Math.max(VIEWPORT_PAD, viewport.width - width - VIEWPORT_PAD),
  );
  const spaceBelow = viewport.height - trigger.bottom - MENU_GAP - VIEWPORT_PAD;
  const spaceAbove = trigger.top - MENU_GAP - VIEWPORT_PAD;
  const desired = Math.min(MENU_MAX_HEIGHT, Math.max(menuHeight, 48));
  const openUp = spaceBelow < Math.min(desired, 160) && spaceAbove > spaceBelow;
  const available = Math.max(openUp ? spaceAbove : spaceBelow, 48);
  const maxHeight = Math.min(MENU_MAX_HEIGHT, available);
  const top = openUp
    ? Math.max(VIEWPORT_PAD, trigger.top - MENU_GAP - Math.min(menuHeight, maxHeight))
    : trigger.bottom + MENU_GAP;

  return {
    top,
    left,
    width,
    minWidth,
    maxWidth,
    maxHeight,
    placement: openUp ? "top" : "bottom",
  };
}
