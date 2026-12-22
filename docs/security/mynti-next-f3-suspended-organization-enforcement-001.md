# MYNTI Next — F3 Suspended Organization Enforcement 001

- Date: 2026-12-22
- Status: PREPARED — NOT IMPLEMENTED
- Priority: P1 / Medium
- Dependency: F1 live verification completed or residual risks explicitly accepted
- Source: Base44 Backend & Data Security Audit 001 supplied by project owner

## Problem

The supplied audit report states that central organization access and project listing reject archived organizations but do not reject suspended organizations. The Organization entity supports active, suspended and archived states. A suspended organization must not continue normal application use. This finding has not been independently reproduced by this document.

## Intended policy

- active: normal access, subject to membership and permission checks.
- suspended: deny ordinary organization-scoped application operations.
- archived: deny ordinary organization-scoped application operations.
- reactivation: a narrowly scoped, explicitly authorized operation; it must not depend on ordinary active-organization access.
- bootstrap may disclose only the minimum status information needed to explain unavailable access.

Do not silently treat suspended as active. Do not invent additional lifecycle states.

## Required implementation approach

1. Inspect central authorization helpers and enumerate every server function that resolves or accesses an organization.
2. Identify the canonical organization-access check (reported as requireOrgAccess / loadOrganization or equivalent).
3. Enforce status === active in the central access path used by ordinary organization-scoped operations.
4. Verify every organization-scoped function calls that central check before reading or mutating organization data.
5. Inspect bootstrap, invitation claiming, membership administration, owner recovery and reactivation separately.
6. Implement a reactivation path only if an existing authorized business requirement exists. Verify actor authority independently and audit the action.
7. Keep authorization server-side and deny-by-default. Client-only guards are insufficient.
8. Return a stable, non-sensitive denial code/message for suspended organizations.
9. Do not change unrelated role, audit, schema or UI behavior.

## Mandatory safeguards

- Client-supplied organization IDs are never proof of access.
- Check suspension on every relevant request, not only page load.
- Existing sessions must lose ordinary access after suspension.
- Project-scoped grants must not bypass organization suspension.
- Keep service-role queries behind central authorization.
- Do not block a separately authorized reactivation path.
- Do not introduce undocumented bypass roles.

## Test matrix

Use synthetic organizations and users in a non-production environment. Never suspend the real MYNTI organization.

| ID | Scenario | Expected result | Status |
|---|---|---|---|
| F3-T01 | Active member accesses active organization | Allowed according to permissions | NOT TESTED |
| F3-T02 | Active member accesses suspended organization | Denied | NOT TESTED |
| F3-T03 | Owner accesses suspended organization data | Ordinary operations denied | NOT TESTED |
| F3-T04 | Project read in suspended organization | Denied | NOT TESTED |
| F3-T05 | Project write in suspended organization | Denied | NOT TESTED |
| F3-T06 | Approval list/create/review in suspended organization | Denied | NOT TESTED |
| F3-T07 | Audit log read in suspended organization | Denied unless an explicitly approved break-glass policy exists | NOT TESTED |
| F3-T08 | Existing session continues after suspension | Next server request denied | NOT TESTED |
| F3-T09 | User supplies another organization ID | Membership and status independently validated | NOT TESTED |
| F3-T10 | Authorized reactivation | Only explicitly authorized actor can reactivate; event audited | NOT TESTED / N/A if no route exists |

## Required Base44 report

Before implementation, report exact files/functions to change; enumerate organization-scoped server functions and current status checks; provide a minimal proposed diff; identify special-case flows and lockout risks; and provide a safe test plan.

After implementation, report exact changed files/functions, confirm unrelated files were untouched, provide PASS / FAIL / NOT TESTED results, and identify any remaining bypass path. Do not claim closure based on code inspection alone.

## Base44 execution prompt

First perform a read-only inspection for F3. Identify every server function that accesses an organization and whether it checks organization status. Propose a minimal implementation so suspended organizations are denied for all ordinary organization-scoped reads and writes, including project-scoped operations, while a separately authorized reactivation path remains possible. Return exact files/functions, proposed diff and test plan. Do not modify code, entities, records or configuration.