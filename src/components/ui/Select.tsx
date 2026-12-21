"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import {
  firstEnabledIndex,
  lastEnabledIndex,
  matchTypeahead,
  nextEnabledIndex,
  parseSelectChildren,
  placeSelectMenu,
  prefixedSelectLabel,
  resolveSelectValue,
  stripSelectPrefix,
  type SelectMenuPlacement,
  type SelectOption,
} from "./select-options";
import styles from "./Field.module.css";

export type { SelectOption };

type SelectProps = {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  options?: SelectOption[];
  children?: ReactNode;
  onChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  className?: string;
  prefix?: string;
  variant?: "default" | "pill";
  size?: "default" | "compact";
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "data-active"?: string;
};

function optionId(listId: string, index: number) {
  return `${listId}-option-${index}`;
}

export function Select({
  id,
  name,
  value,
  defaultValue,
  options,
  children,
  onChange,
  placeholder = "Select…",
  disabled,
  required,
  invalid,
  className,
  prefix,
  variant = "default",
  size = "default",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "data-active": dataActive,
}: SelectProps) {
  const autoId = useId();
  const triggerId = id ?? autoId;
  const listId = `${triggerId}-listbox`;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const hiddenRef = useRef<HTMLInputElement>(null);
  const typeaheadRef = useRef({ query: "", timer: 0 });
  const parsedChildren = useMemo(
    () => (options ? options : parseSelectChildren(children)),
    [options, children],
  );
  const resolvedOptions = useMemo(
    () =>
      parsedChildren.map((option) => ({
        ...option,
        label: stripSelectPrefix(option.label, prefix),
      })),
    [parsedChildren, prefix],
  );

  const isControlled = value !== undefined;
  const [uncontrolled, setUncontrolled] = useState(() =>
    resolveSelectValue(value, defaultValue, resolvedOptions),
  );
  const uncontrolledValue = resolvedOptions.some((option) => option.value === uncontrolled)
    ? uncontrolled
    : resolveSelectValue(undefined, defaultValue, resolvedOptions);
  const currentValue = isControlled ? value : uncontrolledValue;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(
      0,
      resolvedOptions.findIndex((option) => option.value === currentValue),
    ),
  );
  const [menuStyle, setMenuStyle] = useState<SelectMenuPlacement | null>(null);

  const selected = resolvedOptions.find((option) => option.value === currentValue);
  const triggerLabel = selected
    ? prefixedSelectLabel(selected.label, prefix)
    : placeholder;

  useEffect(() => {
    if (isControlled) return;
    const form = rootRef.current?.closest("form");
    if (!form) return;
    function onReset() {
      setUncontrolled(resolveSelectValue(undefined, defaultValue, resolvedOptions));
    }
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [defaultValue, isControlled, resolvedOptions]);

  function updateMenuPosition() {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menu = menuRef.current;
    if (menu) {
      menu.style.minWidth = `${Math.max(rect.width, 8)}px`;
      menu.style.width = "max-content";
    }
    const measuredHeight = menu?.scrollHeight ?? 280;
    const measuredWidth = menu?.offsetWidth || rect.width;
    setMenuStyle(
      placeSelectMenu(
        rect,
        { width: window.innerWidth, height: window.innerHeight },
        measuredHeight,
        measuredWidth,
      ),
    );
  }

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
  }, [open, currentValue, resolvedOptions]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    }
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function onReposition() {
      updateMenuPosition();
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const active = menuRef.current?.querySelector<HTMLElement>(
      `[data-active="true"]`,
    );
    active?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  function commit(next: string) {
    if (hiddenRef.current) hiddenRef.current.value = next;
    if (!isControlled) setUncontrolled(next);
    onChange?.(next);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function openMenu(nextIndex?: number) {
    if (disabled) return;
    const selectedIdx = resolvedOptions.findIndex(
      (option) => option.value === currentValue && !option.disabled,
    );
    setActiveIndex(
      nextIndex ?? (selectedIdx >= 0 ? selectedIdx : firstEnabledIndex(resolvedOptions)),
    );
    setOpen(true);
  }

  function moveActive(direction: 1 | -1) {
    setActiveIndex((index) => nextEnabledIndex(resolvedOptions, index, direction));
  }

  function chooseActive() {
    const option = resolvedOptions[activeIndex];
    if (option && !option.disabled) commit(option.value);
  }

  function onTypeahead(key: string) {
    const state = typeaheadRef.current;
    window.clearTimeout(state.timer);
    state.query = `${state.query}${key}`.slice(-24);
    const from = open ? activeIndex + 1 : 0;
    const match = matchTypeahead(resolvedOptions, state.query, from);
    if (!open) openMenu(match);
    else setActiveIndex(match);
    state.timer = window.setTimeout(() => {
      state.query = "";
    }, 500);
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) openMenu();
      else moveActive(1);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) openMenu();
      else moveActive(-1);
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      if (!open) openMenu(firstEnabledIndex(resolvedOptions));
      else setActiveIndex(firstEnabledIndex(resolvedOptions));
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      if (!open) openMenu(lastEnabledIndex(resolvedOptions));
      else setActiveIndex(lastEnabledIndex(resolvedOptions));
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) openMenu();
      else chooseActive();
      return;
    }
    if (event.key === "Escape") {
      if (!open) return;
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === "Tab") {
      setOpen(false);
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      onTypeahead(event.key);
    }
  }

  const menu =
    open ? (
      <ul
        ref={menuRef}
        id={listId}
        className={styles.selectMenu}
        role="listbox"
        tabIndex={-1}
        aria-labelledby={ariaLabelledBy ?? triggerId}
        data-placement={menuStyle?.placement ?? "bottom"}
        style={
          {
            position: "fixed",
            top: menuStyle?.top ?? 0,
            left: menuStyle?.left ?? 0,
            width: "max-content",
            minWidth: menuStyle ? `${menuStyle.minWidth}px` : undefined,
            maxWidth: menuStyle ? `${menuStyle.maxWidth}px` : "min(420px, calc(100vw - 16px))",
            maxHeight: menuStyle?.maxHeight ?? 280,
            visibility: menuStyle ? "visible" : "hidden",
          } satisfies CSSProperties
        }
      >
        {resolvedOptions.map((option, index) => {
          const isActive = index === activeIndex;
          const isSelected = option.value === currentValue;
          const showGroup =
            Boolean(option.group) && option.group !== resolvedOptions[index - 1]?.group;
          return (
            <li key={`${option.group ?? ""}:${option.value}:${index}`} role="presentation">
              {showGroup ? (
                <div className={styles.selectGroup} role="presentation">
                  {option.group}
                </div>
              ) : null}
              <div
                id={optionId(listId, index)}
                role="option"
                className={styles.selectOption}
                aria-selected={isSelected}
                aria-disabled={option.disabled ? "true" : undefined}
                data-selected={isSelected ? "true" : undefined}
                data-active={isActive ? "true" : undefined}
                onMouseEnter={() => {
                  if (!option.disabled) setActiveIndex(index);
                }}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  if (!option.disabled) commit(option.value);
                }}
              >
                <span className={styles.selectOptionLabel}>{option.label}</span>
                {isSelected ? (
                  <span className={styles.selectTick} aria-hidden>
                    <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
                      <path
                        d="M3.2 8.2 6.4 11.3 12.8 4.6"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    ) : null;

  return (
    <div
      className={cn(
        styles.selectWrap,
        variant === "pill" && styles.selectPill,
        size === "compact" && styles.selectCompact,
        className,
      )}
      ref={rootRef}
    >
      {name ? (
        <input ref={hiddenRef} type="hidden" name={name} value={currentValue} />
      ) : null}
      <button
        ref={triggerRef}
        type="button"
        id={triggerId}
        className={cn(styles.control, styles.selectTrigger)}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          open ? optionId(listId, activeIndex) : undefined
        }
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-required={required ? "true" : undefined}
        aria-invalid={invalid ? "true" : undefined}
        data-invalid={invalid ? "true" : undefined}
        data-active={dataActive}
        data-placeholder={selected ? undefined : "true"}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          if (open) setOpen(false);
          else openMenu();
        }}
        onKeyDown={onTriggerKeyDown}
      >
        <span className={styles.selectValue}>{triggerLabel}</span>
        <span className={styles.selectChevron} aria-hidden />
      </button>
      {menu && typeof document !== "undefined"
        ? createPortal(menu, document.body)
        : null}
    </div>
  );
}
