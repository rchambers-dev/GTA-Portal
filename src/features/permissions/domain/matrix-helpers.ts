import { portalPage } from "./catalog";
import type { PolicyGrant } from "./types";

export function pageGrantBits(grants: PolicyGrant[], policyId: string, pageKey: string) {
  const page = grants.find(
    (grant) => grant.policyId === policyId && grant.targetType === "page" && grant.targetKey === pageKey,
  );
  if (page) {
    return { canView: page.canView, canEdit: page.canEdit, canDelete: page.canDelete };
  }
  const categoryKey = portalPage(pageKey)?.categoryKey;
  const category = grants.find(
    (grant) =>
      grant.policyId === policyId && grant.targetType === "category" && grant.targetKey === categoryKey,
  );
  return {
    canView: category?.canView ?? false,
    canEdit: category?.canEdit ?? false,
    canDelete: category?.canDelete ?? false,
  };
}
