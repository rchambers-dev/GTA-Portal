"use client";

import { Select } from "@/components/ui/Select";

export function PrintReport() {
  return (
    <button type="button" onClick={() => window.print()}>
      Reports
    </button>
  );
}

export function JumpSelect({ label, value, options }: { label: string; value: string; options: { href: string; label: string }[] }) {
  return (
    <Select aria-label={label} value={value} onChange={(event) => { window.location.assign(event); }}>
      {options.map((option) => (
        <option key={option.href} value={option.href}>{option.label}</option>
      ))}
    </Select>
  );
}
