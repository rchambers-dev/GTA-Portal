"use client";

import { useMemo, useState } from "react";
import { Select } from "@/components/ui/Select";
import { PORTAL_CATEGORIES } from "../domain/catalog";
import {
  applyScopeValue,
  applyToggle,
  categoryGrantState,
  scopeSelectValue,
} from "../domain/resolve";
import { pageGrantBits } from "../domain/matrix-helpers";
import type {
  AccessPolicy,
  ChangeLogEntry,
  PolicyGrant,
  StaffMember,
  StaffOverride,
} from "../domain/types";
import {
  DELETION_POLICY_LABELS,
  PERMISSIONS_PAGE_KEY,
  RECORD_SCOPE_LABELS,
  SAFEGUARDING_LABELS,
} from "../domain/types";
import {
  copyPolicyGrantsAction,
  createCustomPolicyAction,
  deleteStaffOverrideAction,
  savePolicyAction,
  saveStaffOverrideAction,
  setStaffPolicyAssignmentAction,
} from "./permissions-actions";
import styles from "./permissions.module.css";

type Tab = "roles" | "overrides" | "log";

type Props = {
  policies: AccessPolicy[];
  grants: PolicyGrant[];
  staff: StaffMember[];
  overrides: StaffOverride[];
  changeLog: ChangeLogEntry[];
  loadError: string | null;
  migrated: boolean;
};

const SCOPE_OPTIONS = [
  { value: "custom_per_page", label: "Custom per page" },
  { value: "all", label: "All records" },
  { value: "assigned", label: "Assigned learners & employers only" },
  { value: "own", label: "Own records only" },
  { value: "soft_delete", label: "Soft delete only" },
  { value: "require_approval", label: "Requires approval" },
  { value: "permanent", label: "Allow permanent delete" },
  { value: "block", label: "Block deletion" },
  { value: "view_only", label: "View only" },
  { value: "management_only", label: "Management only" },
];

function Switch({
  state,
  disabled,
  label,
  onToggle,
}: {
  state: "on" | "off" | "mix" | "na" | "dis";
  disabled?: boolean;
  label: string;
  onToggle?: () => void;
}) {
  if (state === "na") return <span className={styles.na}>—</span>;
  const className = [
    styles.sw,
    state === "on" ? styles.swOn : "",
    state === "mix" ? styles.swMix : "",
    state === "dis" || disabled ? styles.swDis : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      aria-pressed={state === "on"}
      disabled={disabled || state === "dis"}
      onClick={onToggle}
    />
  );
}

export function PermissionsEditor({
  policies: initialPolicies,
  grants: initialGrants,
  staff,
  overrides: initialOverrides,
  changeLog,
  loadError,
  migrated,
}: Props) {
  const [tab, setTab] = useState<Tab>("roles");
  const [policies, setPolicies] = useState(initialPolicies);
  const [selectedId, setSelectedId] = useState(
    initialPolicies.find((policy) => policy.slug === "administrator")?.id ?? initialPolicies[0]?.id ?? "",
  );
  const selected = policies.find((policy) => policy.id === selectedId) ?? policies[0];
  const [grants, setGrants] = useState(initialGrants);
  const [draftPolicy, setDraftPolicy] = useState<AccessPolicy | null>(selected ?? null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ staff: true, onboarding: true });
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [showAllStaff, setShowAllStaff] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [cloneFrom, setCloneFrom] = useState(selected?.id ?? "");
  const [copyOpen, setCopyOpen] = useState(false);
  const [staffQuery, setStaffQuery] = useState("");
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [overrides, setOverrides] = useState(initialOverrides);
  const [overrideDraft, setOverrideDraft] = useState({
    targetType: "page" as "page" | "category",
    targetKey: "staff.records",
    viewMode: "inherit" as const,
    editMode: "inherit" as const,
    deleteMode: "inherit" as const,
    reason: "",
    expiresAt: "",
  });

  const rolePolicies = policies.filter((policy) => policy.kind === "role");
  const customPolicies = policies.filter((policy) => policy.kind === "custom");
  const policyGrants = grants.filter((grant) => grant.policyId === selected?.id);
  const roleStaff = staff.filter((member) => member.baseRole === selected?.baseRole);
  const visibleStaff = showAllStaff ? roleStaff : roleStaff.slice(0, 3);
  const lockedManagement = selected?.slug === "management";

  const staffCount = (policy: AccessPolicy) =>
    policy.kind === "role" ? staff.filter((member) => member.baseRole === policy.baseRole).length : staff.filter((member) => member.customPolicyIds.includes(policy.id)).length;

  function selectPolicy(policy: AccessPolicy) {
    setSelectedId(policy.id);
    setDraftPolicy(policy);
    setFeedback(null);
    setShowAllStaff(false);
  }

  function toggleCategory(categoryKey: string) {
    setExpanded((current) => ({ ...current, [categoryKey]: !current[categoryKey] }));
  }

  function toggleGrant(targetType: "category" | "page", targetKey: string, action: "view" | "edit" | "delete", currentlyOn: boolean) {
    if (!selected) return;
    setGrants((current) =>
      applyToggle({
        grants: current,
        policyId: selected.id,
        targetType,
        targetKey,
        action,
        next: !currentlyOn,
        lockedPermissions: lockedManagement,
      }),
    );
  }

  async function save() {
    if (!selected || !draftPolicy) return;
    setSaving(true);
    setFeedback(null);
    const result = await savePolicyAction({
      policyId: selected.id,
      version: selected.version,
      recordScope: draftPolicy.recordScope,
      deletionPolicy: draftPolicy.deletionPolicy,
      requireDeleteConfirmation: draftPolicy.requireDeleteConfirmation,
      auditChanges: draftPolicy.auditChanges,
      safeguardingScope: draftPolicy.safeguardingScope,
      grants: grants.filter((grant) => grant.policyId === selected.id),
    });
    setSaving(false);
    if (!result.ok) {
      setFeedback({ kind: "err", text: result.error });
      return;
    }
    setPolicies((current) =>
      current.map((policy) => (policy.id === selected.id ? { ...draftPolicy, version: result.version } : policy)),
    );
    setDraftPolicy((current) => (current ? { ...current, version: result.version } : current));
    setFeedback({ kind: "ok", text: "Changes saved." });
  }

  async function createPolicy() {
    const result = await createCustomPolicyAction({ name: newName, cloneFromPolicyId: cloneFrom || null });
    if (!result.ok) {
      setFeedback({ kind: "err", text: result.error });
      return;
    }
    window.location.reload();
  }

  async function copyFrom(sourceId: string) {
    if (!selected) return;
    const result = await copyPolicyGrantsAction({ targetPolicyId: selected.id, sourcePolicyId: sourceId });
    if (!result.ok) {
      setFeedback({ kind: "err", text: result.error });
      return;
    }
    setGrants((current) => [...current.filter((grant) => grant.policyId !== selected.id), ...result.grants]);
    setCopyOpen(false);
  }

  const filteredStaff = useMemo(() => {
    const term = staffQuery.trim().toLowerCase();
    if (!term) return staff;
    return staff.filter(
      (member) => member.name.toLowerCase().includes(term) || member.baseRole.toLowerCase().includes(term),
    );
  }, [staff, staffQuery]);

  const selectedStaff = staff.find((member) => member.id === selectedStaffId) ?? null;

  async function saveOverride() {
    if (!selectedStaff) return;
    const result = await saveStaffOverrideAction({
      profileId: selectedStaff.id,
      targetType: overrideDraft.targetType,
      targetKey: overrideDraft.targetKey,
      viewMode: overrideDraft.viewMode,
      editMode: overrideDraft.editMode,
      deleteMode: overrideDraft.deleteMode,
      reason: overrideDraft.reason,
      expiresAt: overrideDraft.expiresAt ? `${overrideDraft.expiresAt}T23:59:59.000Z` : null,
    });
    if (!result.ok) setFeedback({ kind: "err", text: result.error });
    else window.location.reload();
  }

  return (
    <div className={styles.page}>
      <p className={styles.crumb}>Staff Management › Permissions</p>
      <div className={styles.titleRow}>
        <h1 className={styles.title}>Permissions</h1>
        <nav className={styles.tabs}>
          <button type="button" className={`${styles.tab} ${tab === "roles" ? styles.tabOn : ""}`} onClick={() => setTab("roles")}>
            Roles &amp; policies
          </button>
          <button type="button" className={`${styles.tab} ${tab === "overrides" ? styles.tabOn : ""}`} onClick={() => setTab("overrides")}>
            Staff overrides
          </button>
          <button type="button" className={`${styles.tab} ${tab === "log" ? styles.tabOn : ""}`} onClick={() => setTab("log")}>
            Change log
          </button>
        </nav>
      </div>

      {loadError ? <p className={styles.note}>{loadError}</p> : null}
      {feedback ? <p className={`${styles.feedback} ${feedback.kind === "ok" ? styles.ok : styles.err}`}>{feedback.text}</p> : null}

      {tab === "roles" && selected && draftPolicy ? (
        <>
          <div className={styles.roleStrip}>
            <span className={styles.rsLabel}>Role</span>
            {rolePolicies.map((policy) => (
              <button
                key={policy.id}
                type="button"
                className={`${styles.rchip} ${policy.id === selected.id ? styles.rchipOn : ""}`}
                onClick={() => selectPolicy(policy)}
              >
                {policy.name} <em>{staffCount(policy)}</em>
              </button>
            ))}
            <span className={styles.rsSep} />
            <span className={styles.rsLabel}>Custom policies</span>
            {customPolicies.length === 0 ? <span className={styles.rsNone}>None yet</span> : null}
            {customPolicies.map((policy) => (
              <button
                key={policy.id}
                type="button"
                className={`${styles.rchip} ${policy.id === selected.id ? styles.rchipOn : ""}`}
                onClick={() => selectPolicy(policy)}
              >
                {policy.name}
              </button>
            ))}
            <button type="button" className={styles.rsNew} onClick={() => setNewOpen(true)}>
              + New policy
            </button>
          </div>

          <div className={styles.grid}>
            <section className={styles.card}>
              <div className={styles.mh}>
                <div className={styles.mhL}>
                  <span className={styles.mhT}>{selected.name}</span>
                  <span className={styles.mhS}>· {staffCount(selected)} staff</span>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className={`${styles.btn} ${styles.ghost}`} onClick={() => setCopyOpen(true)}>
                    Copy from role
                  </button>
                  <button type="button" className={`${styles.btn} ${styles.primary}`} onClick={save} disabled={saving || !migrated}>
                    Save changes
                  </button>
                </div>
              </div>
              <div className={`${styles.cols} ${styles.colh}`}>
                <span>Category / page</span>
                <span>View</span>
                <span>Edit</span>
                <span>Delete</span>
                <span>Policy / scope</span>
              </div>
              <div className={styles.mscroll}>
                {PORTAL_CATEGORIES.map((category) => {
                  const open = Boolean(expanded[category.key]);
                  const viewState = categoryGrantState(policyGrants, selected.id, category.key, "view");
                  const editState = categoryGrantState(policyGrants, selected.id, category.key, "edit");
                  const deleteState = categoryGrantState(policyGrants, selected.id, category.key, "delete");
                  return (
                    <div key={category.key}>
                      <div className={`${styles.cols} ${styles.crow}`}>
                        <button type="button" className={styles.nm} onClick={() => toggleCategory(category.key)}>
                          <span className={styles.cv}>{open ? "▾" : "▸"}</span>
                          {category.label}
                        </button>
                        <span className={styles.cell}>
                          <Switch
                            state={viewState}
                            label={`${category.label} view`}
                            onToggle={() => toggleGrant("category", category.key, "view", viewState === "on")}
                          />
                        </span>
                        <span className={styles.cell}>
                          <Switch
                            state={editState}
                            label={`${category.label} edit`}
                            onToggle={() => toggleGrant("category", category.key, "edit", editState === "on")}
                          />
                        </span>
                        <span className={styles.cell}>
                          <Switch
                            state={deleteState}
                            label={`${category.label} delete`}
                            onToggle={() => toggleGrant("category", category.key, "delete", deleteState === "on")}
                          />
                        </span>
                        <span className={styles.scope}>
                          <Select
                            size="compact"
                            aria-label={`${category.label} policy`}
                            value={scopeSelectValue(policyGrants, selected.id, "category", category.key, draftPolicy)}
                            options={SCOPE_OPTIONS}
                            onChange={(value) =>
                              setGrants((current) =>
                                applyScopeValue({
                                  grants: current,
                                  policyId: selected.id,
                                  targetType: "category",
                                  targetKey: category.key,
                                  value,
                                }),
                              )
                            }
                          />
                        </span>
                      </div>
                      {open
                        ? category.pages.map((page) => {
                            const bits = pageGrantBits(policyGrants, selected.id, page.key);
                            const viewOn = bits.canView;
                            const editDisabled = !page.supportsEdit || !viewOn;
                            const permissionsLocked = lockedManagement && page.key === PERMISSIONS_PAGE_KEY;
                            return (
                              <div key={page.key} className={`${styles.cols} ${styles.pg}`}>
                                <span className={styles.nm}>
                                  {page.label}
                                  {page.isNew ? <span className={styles.tag}>New</span> : null}
                                </span>
                                <span className={styles.cell}>
                                  <Switch
                                    state={viewOn ? "on" : "off"}
                                    disabled={permissionsLocked}
                                    label={`${page.label} view`}
                                    onToggle={() => toggleGrant("page", page.key, "view", viewOn)}
                                  />
                                </span>
                                <span className={styles.cell}>
                                  {!page.supportsEdit ? (
                                    <span className={styles.na}>—</span>
                                  ) : (
                                    <Switch
                                      state={!viewOn ? "dis" : bits.canEdit ? "on" : "off"}
                                      disabled={editDisabled || permissionsLocked}
                                      label={`${page.label} edit`}
                                      onToggle={() => toggleGrant("page", page.key, "edit", bits.canEdit)}
                                    />
                                  )}
                                </span>
                                <span className={styles.cell}>
                                  {!page.supportsDelete ? (
                                    <span className={styles.na}>—</span>
                                  ) : (
                                    <Switch
                                      state={!viewOn ? "dis" : bits.canDelete ? "on" : "off"}
                                      disabled={!viewOn}
                                      label={`${page.label} delete`}
                                      onToggle={() => toggleGrant("page", page.key, "delete", bits.canDelete)}
                                    />
                                  )}
                                </span>
                                <span className={styles.scope}>
                                  {page.key === PERMISSIONS_PAGE_KEY ? (
                                    <Select
                                      size="compact"
                                      disabled
                                      aria-label={`${page.label} policy`}
                                      value="management_only"
                                      options={[{ value: "management_only", label: "Management only" }]}
                                    />
                                  ) : !page.supportsEdit && !page.supportsDelete ? (
                                    <Select
                                      size="compact"
                                      disabled
                                      aria-label={`${page.label} policy`}
                                      value="view_only"
                                      options={[{ value: "view_only", label: "View only" }]}
                                    />
                                  ) : (
                                    <Select
                                      size="compact"
                                      aria-label={`${page.label} policy`}
                                      value={scopeSelectValue(policyGrants, selected.id, "page", page.key, draftPolicy)}
                                      options={SCOPE_OPTIONS.filter((option) => option.value !== "custom_per_page")}
                                      onChange={(value) =>
                                        setGrants((current) =>
                                          applyScopeValue({
                                            grants: current,
                                            policyId: selected.id,
                                            targetType: "page",
                                            targetKey: page.key,
                                            value,
                                          }),
                                        )
                                      }
                                    />
                                  )}
                                </span>
                              </div>
                            );
                          })
                        : null}
                    </div>
                  );
                })}
              </div>
              <div className={styles.mfoot}>
                <div className={styles.lgnd}>
                  <span>
                    <i className={`${styles.sw} ${styles.swOn}`} /> On
                  </span>
                  <span>
                    <i className={`${styles.sw} ${styles.swMix}`} /> Some pages
                  </span>
                  <span>
                    <i className={styles.sw} /> Off
                  </span>
                  <span>
                    <i className={`${styles.sw} ${styles.swDis}`} /> Not available
                  </span>
                </div>
                <span>Scroll for more categories</span>
              </div>
            </section>

            <section className={styles.card}>
              <div className={styles.ch}>
                <span className={styles.ct}>Policy rules</span>
                <span className={styles.cs}>{selected.name}</span>
              </div>
              <div className={styles.rpBody} data-testid="policy-rules-scroll">
                <div className={styles.rpsec}>
                  <p className={styles.rph}>Record scope</p>
                  {(Object.keys(RECORD_SCOPE_LABELS) as Array<keyof typeof RECORD_SCOPE_LABELS>).map((scope) => (
                    <button
                      key={scope}
                      type="button"
                      className={`${styles.opt} ${draftPolicy.recordScope === scope ? styles.optOn : ""}`}
                      onClick={() => setDraftPolicy({ ...draftPolicy, recordScope: scope })}
                    >
                      <span className={styles.rd} />
                      <span>{RECORD_SCOPE_LABELS[scope]}</span>
                    </button>
                  ))}
                </div>
                <div className={styles.rpsec}>
                  <p className={styles.rph}>Deletion policy</p>
                  {(Object.keys(DELETION_POLICY_LABELS) as Array<keyof typeof DELETION_POLICY_LABELS>).map((policy) => (
                    <button
                      key={policy}
                      type="button"
                      className={`${styles.opt} ${draftPolicy.deletionPolicy === policy ? styles.optOn : ""}`}
                      onClick={() => setDraftPolicy({ ...draftPolicy, deletionPolicy: policy })}
                    >
                      <span className={styles.rd} />
                      <span>{DELETION_POLICY_LABELS[policy]}</span>
                    </button>
                  ))}
                  <div className={styles.kv} style={{ marginTop: 4 }}>
                    <span>Confirm before delete</span>
                    <Switch
                      state={draftPolicy.requireDeleteConfirmation ? "on" : "off"}
                      label="Confirm before delete"
                      onToggle={() =>
                        setDraftPolicy({ ...draftPolicy, requireDeleteConfirmation: !draftPolicy.requireDeleteConfirmation })
                      }
                    />
                  </div>
                </div>
                <div className={styles.rpsec}>
                  <p className={styles.rph}>Guardrails</p>
                  <div className={styles.kv}>
                    <span>Log every edit &amp; delete</span>
                    <Switch
                      state={draftPolicy.auditChanges ? "on" : "off"}
                      label="Log every edit and delete"
                      onToggle={() => setDraftPolicy({ ...draftPolicy, auditChanges: !draftPolicy.auditChanges })}
                    />
                  </div>
                  <div className={styles.kv}>
                    <span>Safeguarding records</span>
                    <Select
                      size="compact"
                      aria-label="Safeguarding records"
                      value={draftPolicy.safeguardingScope}
                      options={Object.entries(SAFEGUARDING_LABELS).map(([value, label]) => ({ value, label }))}
                      onChange={(value) =>
                        setDraftPolicy({ ...draftPolicy, safeguardingScope: value as AccessPolicy["safeguardingScope"] })
                      }
                    />
                  </div>
                  <div className={styles.kv}>
                    <span>Who can change permissions</span>
                    <Select
                      size="compact"
                      disabled
                      aria-label="Who can change permissions"
                      value="management_only"
                      options={[{ value: "management_only", label: "Management only" }]}
                    />
                  </div>
                </div>
                <div className={styles.rpsec} style={{ flex: 1 }}>
                  <p className={styles.rph}>
                    <span>
                      Staff on this role · {roleStaff.length}
                    </span>
                    <button type="button" className={styles.lnk} onClick={() => setTab("overrides")}>
                      Staff overrides
                    </button>
                  </p>
                  {visibleStaff.map((member) => (
                    <div key={member.id} className={styles.staff}>
                      <span className={styles.av}>{member.initials}</span>
                      <span className={styles.sn}>{member.name}</span>
                      <span className={styles.ss}>{member.status}</span>
                    </div>
                  ))}
                  {roleStaff.length > 3 ? (
                    <button type="button" className={styles.more} onClick={() => setShowAllStaff((value) => !value)}>
                      {showAllStaff ? "Show fewer" : `Show all ${roleStaff.length}`}
                    </button>
                  ) : null}
                </div>
              </div>
            </section>
          </div>
        </>
      ) : null}

      {tab === "overrides" ? (
        <div className={styles.panel} data-testid="staff-overrides-panel">
          {selectedStaff ? (
            <>
              <div className={styles.panelHead}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.ghost}`}
                  onClick={() => setSelectedStaffId(null)}
                >
                  Back
                </button>
                <div className={styles.panelHeadMain}>
                  <h2>{selectedStaff.name}</h2>
                  <p className={styles.note}>Base role: {selectedStaff.baseRole}</p>
                </div>
                <button type="button" className={`${styles.btn} ${styles.primary}`} onClick={saveOverride}>
                  Save override
                </button>
              </div>
              <div className={styles.panelScroll} data-testid="staff-override-scroll">
                <div className={styles.overrideGrid}>
                  {customPolicies.map((policy) => {
                    const attached = selectedStaff.customPolicyIds.includes(policy.id);
                    return (
                      <label key={policy.id}>
                        <input
                          type="checkbox"
                          checked={attached}
                          onChange={async (event) => {
                            const result = await setStaffPolicyAssignmentAction({
                              profileId: selectedStaff.id,
                              policyId: policy.id,
                              assigned: event.target.checked,
                            });
                            if (!result.ok) setFeedback({ kind: "err", text: result.error });
                            else window.location.reload();
                          }}
                        />{" "}
                        {policy.name}
                      </label>
                    );
                  })}
                </div>
                <h3>Overrides</h3>
                {overrides
                  .filter((override) => override.profileId === selectedStaff.id)
                  .map((override) => (
                    <div key={override.id} className={styles.staffRow}>
                      <span>
                        {override.targetType} {override.targetKey}: view {override.viewMode}, edit {override.editMode}, delete{" "}
                        {override.deleteMode}
                        {override.reason ? ` — ${override.reason}` : ""}
                      </span>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.ghost}`}
                        onClick={async () => {
                          const result = await deleteStaffOverrideAction(override.id);
                          if (!result.ok) setFeedback({ kind: "err", text: result.error });
                          else setOverrides((current) => current.filter((item) => item.id !== override.id));
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                <div className={styles.overrideGrid}>
                  <Select
                    aria-label="Override target type"
                    value={overrideDraft.targetType}
                    options={[
                      { value: "page", label: "Page" },
                      { value: "category", label: "Category" },
                    ]}
                    onChange={(value) => setOverrideDraft({ ...overrideDraft, targetType: value as "page" | "category" })}
                  />
                  <input
                    value={overrideDraft.targetKey}
                    onChange={(event) => setOverrideDraft({ ...overrideDraft, targetKey: event.target.value })}
                    aria-label="Override target key"
                  />
                  {(["viewMode", "editMode", "deleteMode"] as const).map((field) => (
                    <Select
                      key={field}
                      aria-label={field}
                      value={overrideDraft[field]}
                      options={[
                        { value: "inherit", label: `${field} inherit` },
                        { value: "allow", label: `${field} allow` },
                        { value: "deny", label: `${field} deny` },
                      ]}
                      onChange={(value) => setOverrideDraft({ ...overrideDraft, [field]: value })}
                    />
                  ))}
                  <input
                    value={overrideDraft.reason}
                    onChange={(event) => setOverrideDraft({ ...overrideDraft, reason: event.target.value })}
                    placeholder="Reason"
                    aria-label="Override reason"
                  />
                  <input
                    type="date"
                    value={overrideDraft.expiresAt}
                    onChange={(event) => setOverrideDraft({ ...overrideDraft, expiresAt: event.target.value })}
                    aria-label="Override expiry"
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <input
                className={styles.search}
                value={staffQuery}
                onChange={(event) => setStaffQuery(event.target.value)}
                placeholder="Search staff"
                aria-label="Search staff"
              />
              <div className={styles.panelScroll} data-testid="staff-list-scroll">
                {filteredStaff.length === 0 ? <p className={styles.note}>No staff match that search.</p> : null}
                {filteredStaff.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    className={styles.staffRow}
                    onClick={() => setSelectedStaffId(member.id)}
                  >
                    <span>
                      <strong>{member.name}</strong> · {member.baseRole}
                    </span>
                    <span>
                      {member.customPolicyIds.length} policies · {member.overrideCount} overrides
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      ) : null}

      {tab === "log" ? (
        <div className={styles.panel} data-testid="change-log-panel">
          <div className={styles.panelScroll} data-testid="change-log-scroll">
            {changeLog.length === 0 ? <p className={styles.note}>No permission changes have been logged yet.</p> : null}
            {changeLog.map((entry) => (
              <div key={entry.id} className={styles.logRow}>
                <span>
                  <strong>{entry.actorName}</strong> {entry.summary}
                </span>
                <time dateTime={entry.occurredAt}>{new Date(entry.occurredAt).toLocaleString("en-GB")}</time>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {newOpen ? (
        <div className={styles.modalBackdrop}>
          <div className={styles.modal} role="dialog" aria-labelledby="new-policy-title">
            <h2 id="new-policy-title">New policy</h2>
            <input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Policy name" />
            <Select
              aria-label="Clone from role"
              value={cloneFrom}
              options={rolePolicies.map((policy) => ({ value: policy.id, label: `Clone from ${policy.name}` }))}
              onChange={setCloneFrom}
            />
            <div className={styles.modalActions}>
              <button type="button" className={`${styles.btn} ${styles.ghost}`} onClick={() => setNewOpen(false)}>
                Cancel
              </button>
              <button type="button" className={`${styles.btn} ${styles.primary}`} onClick={createPolicy}>
                Create policy
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {copyOpen ? (
        <div className={styles.modalBackdrop}>
          <div className={styles.modal} role="dialog" aria-labelledby="copy-role-title">
            <h2 id="copy-role-title">Copy from role</h2>
            {rolePolicies
              .filter((policy) => policy.id !== selected?.id)
              .map((policy) => (
                <button key={policy.id} type="button" className={`${styles.btn} ${styles.ghost}`} onClick={() => copyFrom(policy.id)}>
                  {policy.name}
                </button>
              ))}
            <div className={styles.modalActions}>
              <button type="button" className={`${styles.btn} ${styles.ghost}`} onClick={() => setCopyOpen(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
