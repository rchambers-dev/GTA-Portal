"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./search.module.css";

/** On a narrow screen, bring the open record into view. The list stays above it. */
export function SearchDetailFrame({
  selectionKey,
  children,
}: {
  selectionKey: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!selectionKey) return;
    if (!window.matchMedia("(max-width: 800px)").matches) return;
    ref.current?.scrollIntoView({ block: "start" });
  }, [selectionKey]);

  return (
    <aside ref={ref} className={styles.detail} aria-label="Record" id="search-record">
      {children}
    </aside>
  );
}
