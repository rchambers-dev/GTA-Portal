"use client";

import { useTransition } from "react";
import Link from "next/link";
import type { PortalAccount } from "@/lib/portal/types";
import { accountSettingsPath } from "@/features/account/account-tabs";
import { logoutAction } from "@/app/logout/actions";
import { usePortalSession } from "./PortalSessionProvider";
import styles from "./SignedInProfileChip.module.css";

function formatRoleLabel(account: PortalAccount): string {
  if (account.responsibilities.length === 0) return account.baseRole;
  return `${account.baseRole} · ${account.responsibilities.join(" · ")}`;
}

/**
 * Signed-in profile chip (name, role, sign out).
 */
export function SignedInProfileChip({
  currentAccount,
}: {
  currentAccount: PortalAccount;
}) {
  const { session } = usePortalSession();
  const [isPending, startTransition] = useTransition();

  const account = session?.account ?? currentAccount;
  const role = formatRoleLabel(account);
  return (
    <div className={styles.profileStatic}>
      <Link
        href={accountSettingsPath(account.workspace)}
        className={styles.profileLink}
        aria-label={`Account settings for ${account.name}, ${role}`}
      >
        <span className={styles.avatar} aria-hidden>
          {account.initials}
        </span>
        <span className={styles.profileText}>
          <span className={styles.userName}>{account.name}</span>
          <span className={styles.userRole}>{role}</span>
        </span>
      </Link>
      <button
        type="button"
        className={styles.signOut}
        disabled={isPending}
        onClick={() => startTransition(() => logoutAction())}
      >
        {isPending ? "Signing out…" : "Sign out"}
      </button>
    </div>
  );
}
