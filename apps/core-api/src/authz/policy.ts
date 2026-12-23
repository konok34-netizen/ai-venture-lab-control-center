export type OrganizationStatus = "active" | "suspended" | "closed";
export type MembershipStatus = "invited" | "active" | "suspended" | "revoked";

export type MembershipContext = {
  userStatus: "active" | "suspended" | "disabled";
  organizationId: string;
  resourceOrganizationId: string;
  organizationStatus: OrganizationStatus;
  membershipOrganizationId: string;
  membershipUserId: string;
  actorUserId: string;
  membershipStatus: MembershipStatus;
  permissions: readonly string[];
  requiredPermission: string;
  projectId?: string;
  allowedProjectIds?: readonly string[];
};

export type PolicyDecision =
  | { allowed: true; code: "allowed" }
  | { allowed: false; code:
      | "user_inactive"
      | "organization_inactive"
      | "membership_inactive"
      | "tenant_mismatch"
      | "project_scope_denied"
      | "permission_denied"
    };

export function authorizeMembership(context: MembershipContext): PolicyDecision {
  if (context.userStatus !== "active") {
    return { allowed: false, code: "user_inactive" };
  }
  if (context.organizationStatus !== "active") {
    return { allowed: false, code: "organization_inactive" };
  }
  if (context.membershipStatus !== "active") {
    return { allowed: false, code: "membership_inactive" };
  }
  if (
    context.organizationId !== context.resourceOrganizationId ||
    context.organizationId !== context.membershipOrganizationId ||
    context.actorUserId !== context.membershipUserId
  ) {
    return { allowed: false, code: "tenant_mismatch" };
  }
  if (
    context.projectId !== undefined &&
    context.allowedProjectIds !== undefined &&
    !context.allowedProjectIds.includes(context.projectId)
  ) {
    return { allowed: false, code: "project_scope_denied" };
  }
  if (!context.permissions.includes(context.requiredPermission)) {
    return { allowed: false, code: "permission_denied" };
  }
  return { allowed: true, code: "allowed" };
}
