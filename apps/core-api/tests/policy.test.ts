import { describe, expect, it } from "vitest";
import { authorizeMembership, type MembershipContext } from "../src/authz/policy.js";

const base: MembershipContext = {
  userStatus: "active",
  organizationId: "org-a",
  resourceOrganizationId: "org-a",
  organizationStatus: "active",
  membershipOrganizationId: "org-a",
  membershipUserId: "user-a",
  actorUserId: "user-a",
  membershipStatus: "active",
  permissions: ["project:read"],
  requiredPermission: "project:read"
};

describe("central membership authorization policy", () => {
  it("allows an active member with the exact permission in the same tenant", () => {
    expect(authorizeMembership(base)).toEqual({ allowed: true, code: "allowed" });
  });

  it("denies a cross-tenant resource", () => {
    expect(authorizeMembership({ ...base, resourceOrganizationId: "org-b" }))
      .toEqual({ allowed: false, code: "tenant_mismatch" });
  });

  it("denies a membership belonging to another user", () => {
    expect(authorizeMembership({ ...base, membershipUserId: "user-b" }))
      .toEqual({ allowed: false, code: "tenant_mismatch" });
  });

  it.each(["invited", "suspended", "revoked"] as const)(
    "denies a %s membership",
    status => {
      expect(authorizeMembership({ ...base, membershipStatus: status }))
        .toEqual({ allowed: false, code: "membership_inactive" });
    }
  );

  it("denies suspended organizations", () => {
    expect(authorizeMembership({ ...base, organizationStatus: "suspended" }))
      .toEqual({ allowed: false, code: "organization_inactive" });
  });

  it("denies inactive users", () => {
    expect(authorizeMembership({ ...base, userStatus: "disabled" }))
      .toEqual({ allowed: false, code: "user_inactive" });
  });

  it("denies missing permissions", () => {
    expect(authorizeMembership({ ...base, requiredPermission: "project:write" }))
      .toEqual({ allowed: false, code: "permission_denied" });
  });

  it("denies projects outside an explicit project allowlist", () => {
    expect(authorizeMembership({
      ...base,
      projectId: "project-b",
      allowedProjectIds: ["project-a"]
    })).toEqual({ allowed: false, code: "project_scope_denied" });
  });
});
