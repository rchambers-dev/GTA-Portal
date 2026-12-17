"use client";

import { useState } from "react";
import type { EmployerListItem } from "@/features/administration/domain/employer-record";
import { EmployerDetailEditor } from "@/features/administration/screens/EmployerDetailEditor";

export function SearchEmployerPanel({
  employer,
  canWrite,
  placementHrefs,
}: {
  employer: EmployerListItem;
  canWrite: boolean;
  placementHrefs: Record<string, string>;
}) {
  const [current, setCurrent] = useState(employer);
  const [seen, setSeen] = useState(employer);
  if (seen !== employer) {
    setSeen(employer);
    setCurrent(employer);
  }

  return (
    <EmployerDetailEditor
      employer={current}
      canWrite={canWrite}
      placementHref={(gtaId) => placementHrefs[gtaId] ?? "#"}
      onEmployer={setCurrent}
    />
  );
}
