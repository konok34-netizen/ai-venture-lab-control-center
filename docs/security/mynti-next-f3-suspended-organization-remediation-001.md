# MYNTI Next — F3 Suspended Organization Remediation 001

- Date: 2026-12-22
- Status: Prepared; not implemented
- Priority: P1 / Medium
- Source: Supplied Base44 backend audit report and remediation plan
- Dependency: F1 live verification should be completed first

## 1. Finding

The supplied audit report states that the central organization access path rejects archived organizations but does not reject suspended organizations. It also reports that project listing does not consistently block suspended organizations.

This is a report-derived finding and has not been independently reproduced in a live multi-user test.

## 2. Security objective

A suspended organization must not be able to use normal organization-scoped application functionality. Suspension must be enforced server-side, centrally and consistently, rather than only by hiding UI elements.

## 3. Required behavior

For every normal organization-scoped server operation:
- Resolve the organization from trusted authenticated membership context.
- Confirm the membership is active.
- Confirm the organization status is exactly active.
- Deny normal access when organization status is suspended or archived.
- Do not trust a client-supplied organization ID as proof of access.
- Fail closed if organization status cannot be loaded or is unknown.
- Ensure project-scoped operations inherit the organization status check.

Potentially allowed restricted operations while suspended:
- Read-only status/notice needed to explain suspension, if deliberately designed.
- A narrowly scoped reactivation or support workflow, accessible only to a separately authorized operator.
- Sign-out and account-level functions that do not expose organization data.

Do not silently allow normal reads or writes during suspension.

## 4. Implementation constraints

Base44 must first inspect the current server functions and identify the central authorization helper and every organization-scoped entry point.

Only after presenting the impact analysis should it implement the smallest safe change:
1. Add the active-organization status requirement to the central organization access helper.
2. Verify all organization-scoped functions call that helper, including project, team, approval and audit operations.
3. Identify exceptions explicitly; do not create broad bypasses.
4. Preserve current membership, role and permission checks.
5. Do not modify entity schemas or unrelated UI.
6. Do not introduce a reactivation endpoint unless its authorization policy is separately specified and approved.
7. Add or update tests if the platform supports them.

## 5. Required test matrix

| Test | Expected |
|---|---|
| Active organization + active member + sufficient permission | Existing allowed action continues |
| Suspended organization + active member | Normal organization read denied |
| Suspended organization + active member | Normal organization write denied |
| Archived organization + active member | Normal organization access denied |
| Active organization + suspended membership | Access denied |
| Active organization + removed membership | Access denied |
| Project operation in suspended organization | Denied |
| Approval list/create/review in suspended organization | Denied |
| Audit list in suspended organization | Denied unless an explicit restricted support policy permits it |
| Client tampers with organization ID | Denied unless membership and organization scope independently validate |

Test with synthetic data in a non-production environment. Do not suspend the real MYNTI organization to test.

## 6. Acceptance criteria

F3 is closed only when:
- Central access helper enforces active status.
- All relevant server-function paths are confirmed to use the helper.
- No normal organization-scoped path bypasses the check.
- The negative test matrix passes using a synthetic suspended organization.
- Any restricted exception is documented with a narrow permission rule.
- The code diff is limited and reviewed.

## 7. Base44 execution prompt

Use only after F1 live verification is complete:

> Inspect the current MYNTI Next backend and implement F3: enforce that normal organization-scoped operations require organization.status === "active". First identify the central organization access helper and enumerate all server functions that depend on it. Apply the smallest server-side change so suspended and archived organizations are denied for normal reads and writes, including project, team, approval and audit operations. Preserve membership and permission checks. Do not add broad bypasses, do not change RLS, entity schemas, user roles or unrelated UI, and do not publish. Add or run safe tests using synthetic data if supported. Return exact files changed, code diff summary, all call paths checked, and PASS/FAIL/NOT TESTED results. Do not claim live verification unless actually executed. If any function does not use the central helper, stop and report it rather than silently making a broad rewrite. 

## 8. Status

No F3 implementation has been performed. This document is a prepared specification and execution prompt only.
