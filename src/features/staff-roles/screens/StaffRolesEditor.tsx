"use client";

import { useMemo, useState } from "react";
import { Select } from "@/components/ui/Select";
import {
  countStaffByRole,
  filterAndSortStaffRoles,
  type StaffRoleFilter,
  type StaffRoleRow,
  type StaffRoleSort,
} from "../domain/filter-staff";
import { STAFF_ROLE_OPTIONS, type StaffRoleOption } from "../domain/role-mapping";
import { assignStaffRole } from "./staff-roles-actions";
import styles from "./staff-roles.module.css";

type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "error"; message: string };

type Props = {
  staff: StaffRoleRow[];
  currentUserId: string;
  loadError: string | null;
};

const ROLE_FILTER_OPTIONS = [
  { value: "all", label: "All roles" },
  { value: "Management", label: "Management" },
  { value: "Admin", label: "Admin" },
  { value: "Staff", label: "Staff" },
];

const SORT_OPTIONS = [
  { value: "name-asc", label: "Name A–Z" },
  { value: "name-desc", label: "Name Z–A" },
  { value: "role", label: "Role" },
];

function staffCountLabel(count: number): string {
  return count === 1 ? "1 staff" : `${count} staff`;
}

function RoleIcon({ role }: { role: StaffRoleOption }) {
  if (role === "Management") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3.5 14.4 9l6 .5-4.6 3.9 1.5 5.8L12 16.4 6.7 19.2l1.5-5.8L3.6 9.5l6-.5L12 3.5z" />
      </svg>
    );
  }
  if (role === "Admin") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="5" width="16" height="14" rx="2" />
        <path d="M8 9h8M8 13h5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5.5 19a6.5 6.5 0 0 1 13 0" />
    </svg>
  );
}

export function StaffRolesEditor({ staff: initialStaff, currentUserId, loadError }: Props) {
  const [staff, setStaff] = useState(initialStaff);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<StaffRoleFilter>("all");
  const [sort, setSort] = useState<StaffRoleSort>("name-asc");
  const [saveState, setSaveState] = useState<Record<string, SaveState>>({});

  const counts = useMemo(() => countStaffByRole(staff), [staff]);
  const visible = useMemo(
    () => filterAndSortStaffRoles(staff, { query, role: roleFilter, sort, currentUserId }),
    [staff, query, roleFilter, sort, currentUserId],
  );

  async function changeRole(row: StaffRoleRow, nextRole: StaffRoleOption) {
    if (row.id === currentUserId || row.role === nextRole) return;
    const previous = row.role;
    setStaff((current) => current.map((item) => (item.id === row.id ? { ...item, role: nextRole } : item)));
    setSaveState((current) => ({ ...current, [row.id]: { kind: "saving" } }));
    const result = await assignStaffRole(row.id, nextRole);
    if (!result.ok) {
      setStaff((current) => current.map((item) => (item.id === row.id ? { ...item, role: previous } : item)));
      setSaveState((current) => ({ ...current, [row.id]: { kind: "error", message: result.error } }));
      return;
    }
    setStaff((current) => current.map((item) => (item.id === row.id ? { ...item, role: result.role } : item)));
    setSaveState((current) => ({ ...current, [row.id]: { kind: "saved" } }));
  }

  function toggleRoleFilter(role: StaffRoleOption) {
    setRoleFilter((current) => (current === role ? "all" : role));
  }

  return (
    <div className={styles.page}>
      <p className={styles.crumb}>Staff Management › Staff roles</p>
      <h1 className={styles.title}>Staff roles</h1>

      <div className={styles.counts}>
        {STAFF_ROLE_OPTIONS.map((role) => (
          <button
            key={role}
            type="button"
            className={`${styles.countCard} ${roleFilter === role ? styles.countCardOn : ""}`}
            onClick={() => toggleRoleFilter(role)}
            aria-pressed={roleFilter === role}
          >
            <span className={styles.countIcon}>
              <RoleIcon role={role} />
            </span>
            <span className={styles.countCopy}>
              <strong>{counts[role]}</strong>
              <span>{role}</span>
            </span>
          </button>
        ))}
      </div>

      <section className={styles.card}>
        <div className={styles.toolbar}>
          <label className={styles.search}>
            <span className={styles.srOnly}>Search staff by name or job title</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search staff by name or job title"
              aria-label="Search staff by name or job title"
            />
          </label>
          <div className={styles.toolbarSelect}>
            <Select
              aria-label="Role"
              prefix="Role"
              size="compact"
              value={roleFilter}
              options={ROLE_FILTER_OPTIONS}
              onChange={(value) => setRoleFilter(value as StaffRoleFilter)}
            />
          </div>
          <div className={styles.toolbarSelect}>
            <Select
              aria-label="Sort"
              prefix="Sort"
              size="compact"
              value={sort}
              options={SORT_OPTIONS}
              onChange={(value) => setSort(value as StaffRoleSort)}
            />
          </div>
          <p className={styles.total}>{staffCountLabel(visible.length)}</p>
        </div>

        <div className={styles.tableHead} role="row">
          <span>Staff member</span>
          <span>Account</span>
          <span>Role</span>
          <span>Last change</span>
        </div>

        <div className={styles.rows}>
          {loadError ? <p className={styles.empty}>{loadError}</p> : null}
          {!loadError && visible.length === 0 ? <p className={styles.empty}>No staff match those filters.</p> : null}
          {visible.map((row) => {
            const you = row.id === currentUserId;
            const state = saveState[row.id] ?? { kind: "idle" };
            return (
              <div key={row.id} className={`${styles.row} ${you ? styles.rowYou : ""}`} role="row">
                <div className={styles.member}>
                  <span className={`${styles.avatar} ${row.role === "Management" ? styles.avatarMgmt : ""}`}>
                    {row.initials}
                  </span>
                  <span className={styles.memberCopy}>
                    <span className={styles.nameLine}>
                      <strong>{row.name}</strong>
                      {you ? <em className={styles.youPill}>You</em> : null}
                    </span>
                    <span className={styles.jobTitle}>{row.jobTitle || "—"}</span>
                  </span>
                </div>
                <div className={styles.account}>
                  <span
                    className={`${styles.dot} ${
                      row.status === "Active" ? styles.dotActive : styles.dotInvited
                    }`}
                  />
                  <span>{row.status}</span>
                </div>
                <div className={styles.roleCell}>
                  <div
                    className={`${styles.segment} ${you ? styles.segmentLocked : ""}`}
                    role="group"
                    aria-label={`${row.name} role`}
                  >
                    {STAFF_ROLE_OPTIONS.map((role) => (
                      <button
                        key={role}
                        type="button"
                        className={row.role === role ? styles.segmentOn : ""}
                        aria-pressed={row.role === role}
                        disabled={you || state.kind === "saving"}
                        onClick={() => changeRole(row, role)}
                      >
                        {role}
                      </button>
                    ))}
                  </div>
                </div>
                <div className={styles.lastChange}>
                  {you ? (
                    <span className={styles.locked}>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <rect x="6" y="11" width="12" height="9" rx="1.6" />
                        <path d="M8.5 11V8.2a3.5 3.5 0 0 1 7 0V11" />
                      </svg>
                      Locked (your account)
                    </span>
                  ) : state.kind === "saving" ? (
                    <span className={styles.saving}>Saving…</span>
                  ) : state.kind === "saved" ? (
                    <span className={styles.saved}>✓ Saved · just now</span>
                  ) : state.kind === "error" ? (
                    <span className={styles.error}>{state.message}</span>
                  ) : (
                    <span className={styles.muted}>—</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <footer className={styles.footer}>
          <span>
            Showing {visible.length} of {staff.length}
          </span>
          <span>Changes save automatically</span>
        </footer>
      </section>
    </div>
  );
}
