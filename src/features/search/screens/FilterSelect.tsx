"use client";

import { Select } from "@/components/ui/Select";
import styles from "./search.module.css";

export function FilterSelect({
  name,
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  name: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const active = Boolean(value);
  return (
    <div
      className={active ? `${styles.toolbarSelect} ${styles.toolbarSelectOn}` : styles.toolbarSelect}
      data-disabled={disabled ? "true" : undefined}
      data-filter-select={name}
    >
      <Select
        name={name}
        aria-label={label}
        value={value}
        placeholder={label}
        size="compact"
        disabled={disabled}
        data-active={active ? "true" : undefined}
        options={options}
        onChange={onChange}
      />
    </div>
  );
}
