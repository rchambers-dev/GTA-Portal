"use client";

import Link from "next/link";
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
  return (
    <div className={active ? `${styles.picker} ${styles.pickerOn}` : styles.picker} data-disabled={disabled ? "true" : undefined}>
      {disabled ? (
        <select aria-label={label} disabled defaultValue={value} data-active={active ? "true" : undefined}>
          {options.map((option) => (
            <option key={option.value || "any"} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <form action={action} method="get">
          {hidden.map((field) => (
            <input key={field.name} type="hidden" name={field.name} value={field.value} />
          ))}
          <select
            name={name}
            aria-label={label}
            defaultValue={value}
            data-active={active ? "true" : undefined}
            onChange={(event) => event.currentTarget.form?.requestSubmit()}
          >
            {options.map((option) => (
              <option key={option.value || "any"} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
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
