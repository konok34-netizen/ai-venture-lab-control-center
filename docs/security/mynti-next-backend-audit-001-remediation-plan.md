# MYNTI Next — Backend & Data Security Audit 001: Findings and Remediation Plan

- Date: 2026-12-22
- Source: Base44 read-only audit report supplied by the project owner
- Scope reported: 7 entities, authorization layer, 19 server functions, authentication/session path and client access patterns
- Verification caveat: Findings are based on the supplied audit report and have not been independently reproduced in a live multi-user environment.

## 1. Executive assessment

The reported implementation has a meaningful server-side authorization foundation:
- All 19 inspected server functions reportedly use signed-in-user middleware.
- Browser-side direct entity access was not found in the inspected source.
- Tenant and project access checks are centralized.
- Client-supplied resource identifiers are revalidated.
- Membership, role escalation and last-owner protections exist in several flows.

However, the audit identifies a high-severity platform-admin RLS bypass affecting all seven entities, including AuditLog update/delete, plus several medium-priority authorization and audit gaps.

**Release recommendation:** Do not onboard external customers or treat the platform as security-verified until the high-severity issue is resolved or formally accepted with a documented platform-admin trust boundary, and the medium findings are fixed and tested.

## 2. Prioritized findings

### P0 / High — F1: Platform admin RLS bypass and AuditLog mutation

**Reported behavior:** All seven entities permit CRUD for Base44 platform users with role admin. Ordinary app users are blocked from direct entity access, but platform admins can bypass application server authorization. AuditLog update/delete is also permitted to platform admins.

**Risk:** Tenant isolation and audit immutability do not hold against platform-admin identities. The UI's append-only claim is too broad.

**Required action:**
1. Confirm which people/accounts hold Base44 platform-admin role and document the trust boundary.
2. Determine whether Base44 supports an RLS policy that denies direct AuditLog update/delete even to platform admins, or an external immutable audit sink.
3. Narrow entity RLS if platform capabilities allow it.
4. If platform admins remain full-trust, explicitly document that audit immutability is application-layer only and not guaranteed against platform admins.
5. Update UI wording so it does not claim absolute immutability.

**Acceptance evidence:** Actual RLS configuration plus tests using ordinary and platform-admin test identities. Do not claim full immutability without evidence.

### P1 / Medium — F2: Denied and error outcomes are not audited

**Reported behavior:** The denial-audit helper has no callers; authorization denial throws without writing. No caller records denied/error outcomes.

**Required action:** Add a safe centralized denial-audit path; record relevant unexpected errors without leaking secrets; ensure audit-write failures do not mask the original authorization result; test success, denied and error events.

### P1 / Medium — F3: Suspended organizations remain accessible

**Reported behavior:** Central organization access and project listing reject archived organizations but not suspended organizations.

**Required action:** Define suspension semantics; enforce active status in the central access path; ensure all organization-scoped server functions use it; define a restricted reactivation path.

**Acceptance evidence:** A suspended test organization denies normal reads and writes while authorized reactivation remains possible.

### P1 / Medium — F4: Insufficient privilege hierarchy for member/role changes

**Reported behavior:** Some member suspension/removal and role-revocation paths check management permission and last-owner rule but do not compare actor authority with target authority.

**Required action:** Define an explicit role hierarchy or non-escalation policy; prevent an actor modifying a target with higher effective privileges unless a separately authorized break-glass process is used; apply consistently to membership updates, role assignment and revocation.

**Acceptance evidence:** Tests cover peer, lower-privilege and higher-privilege targets, including two-owner cases.

### P2 / Low–Medium — F5: Unbounded privileged User-table read

**Reported behavior:** Team listing reads the entire User table through the service role, then filters users by organization memberships.

**Required action:** Replace the unbounded read with narrowly scoped lookup by known member IDs or a supported filtered/paginated query. Add limits and pagination.

### P2 / Low–Medium — F6: Coarse permission checks expose extra metadata

**Reported behavior:** Organization and team/bootstrap responses include role definitions, project names or counts without separate permission checks for those data categories.

**Required action:** Inventory endpoint response fields; apply role.read, project.read, member.read and audit.read where appropriate, or reduce responses to minimum necessary metadata.

### P2 / Low — F7: Approval lifecycle gaps

**Reported behavior:** Action type is free text, payload is arbitrary JSON, withdrawn status has no reachable transition, project-scoped approval permissions are ignored, and no action executor currently exists.

**Required action:** Keep approvals record-only until execution is deliberately designed; define an allowlist and action-specific payload schema before adding an executor; add withdrawal/cancellation or remove the unreachable status; define project-scope approval policy; bind approval to canonical payload and re-check authorization at execution time.

### P2 / Low — F8: Project-scoped permissions are inconsistently applied

**Reported behavior:** Project-scoped grants are honored in project update/delete and project listing, but most other operations resolve organization-wide grants only. UI permission checks use organization-wide permissions.

**Required action:** Create a permission/endpoint matrix; make UI affordances consistent with server authorization; reuse central access helpers; never treat project-scoped permission as organization-wide permission.

### P2 / Low — F9: Mutation and audit writes are not atomic; GET has side effects

**Reported behavior:** Mutations and audit writes are separate operations. Pending invite claims change membership state inside a GET server function.

**Required action:** Move state-changing invite claims to an explicit mutation function; define behavior when audit writing fails; use transactions where supported or an idempotent outbox pattern; ensure GET requests do not mutate state.

### P2 / Low — F10: Data hygiene and incomplete lifecycle paths

**Reported behavior:** Project deletion leaves approval rows with stale project IDs; organization delete/archive permission exists without an implementation; roles have no update/delete path; role revocation hard-deletes a grant while other flows soft-remove; invitation failures are swallowed; account_status is unused; an unused service-role AI helper exists.

**Required action:** Define project/approval lifecycle behavior; remove or defer unsupported permissions; document role immutability or implement controlled changes; standardize grant revocation history; surface invitation failures and add safe retry; review unused fields and helper code.

## 3. Additional verification items

The Base44 report states these remain unverified:
- Email verification and email immutability assumptions.
- Actual population of platform-admin accounts.
- Live RLS behavior with a second identity.
- Platform rate limits.
- MFA/SSO platform configuration.

These must remain NOT TESTED until independently evidenced.

## 4. Recommended implementation order

1. Resolve and document F1 platform-admin trust boundary and AuditLog mutation risk.
2. Fix F3 suspended-organization enforcement.
3. Fix F4 privilege hierarchy for membership and role changes.
4. Implement F2 denied/error audit coverage.
5. Fix F9 side effects in GET and audit-failure semantics.
6. Fix F5 unbounded User-table reads.
7. Address F6 metadata permission leakage and F8 project-scope consistency.
8. Complete F7 approval lifecycle before any action execution is introduced.
9. Resolve F10 lifecycle and data hygiene issues.
10. Run controlled two-organization, multi-identity negative tests.

## 5. Release gates

Do not onboard external organizations until:
- F1 has an explicit, tested and documented resolution or accepted platform-admin trust boundary.
- F2, F3 and F4 are fixed and covered by tests.
- Cross-tenant read/write tests pass using separate identities.
- Audit success/denied/error behavior is demonstrated.
- No unresolved critical/high findings remain.
- Controls are marked PASS only with reproducible evidence.

## 6. Status discipline

This is a remediation plan derived from a supplied source audit. It does not claim any fixes have been implemented. All findings remain open until a new source review and tests demonstrate closure.
