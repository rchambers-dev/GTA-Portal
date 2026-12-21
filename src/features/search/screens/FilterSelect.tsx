"use client";

import { useRef } from "react";
import Link from "next/link";
import { Select } from "@/components/ui/Select";
import { stripSelectPrefix } from "@/components/ui/select-options";
import styles from "./search.module.css";

export function FilterSelect({
  action,
  name,
  label,
  value,
  options,
  disabled,
  clearHref,
  hidden,
}: {
  action: string;
  name: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  disabled?: boolean;
  clearHref?: string | null;
  hidden: { name: string; value: string }[];
}) {
  const active = Boolean(value);
  const formRef = useRef<HTMLFormElement>(null);
  const menuOptions = options.map((option) => ({
    value: option.value,
    label: stripSelectPrefix(option.label, label),
  }));

  return (
    <div className={active ? `${styles.picker} ${styles.pickerOn}` : styles.picker} data-disabled={disabled ? "true" : undefined}>
      {disabled ? (
        <Select
          aria-label={label}
          disabled
          value={value}
          prefix={label}
          variant="pill"
          data-active={active ? "true" : undefined}
          options={menuOptions}
        />
      ) : (
        <form ref={formRef} action={action} method="get">
          {hidden.map((field) => (
            <input key={field.name} type="hidden" name={field.name} value={field.value} />
          ))}
          <Select
            name={name}
            aria-label={label}
            value={value}
            prefix={label}
            variant="pill"
            data-active={active ? "true" : undefined}
            options={menuOptions}
            onChange={() => formRef.current?.requestSubmit()}
          />
        </form>
      )}
      {active && clearHref ? (
        <Link className={styles.pickerClear} href={clearHref} aria-label={`Clear ${label.toLowerCase()}`}>
          ×
        </Link>
      ) : null}
    </div>
  );
}
