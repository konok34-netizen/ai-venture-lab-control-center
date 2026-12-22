# MYNTI Next — Security Remediation Execution Runbook 001

- Date: 2026-12-22
- Status: PREPARATION COMPLETE — EXECUTION PENDING
- Environment: MYNTI Next Base44 development app; do not publish during remediation

## 1. Current state

The Base44 F1 change report supplied by the project owner states that exactly seven entity RLS blocks were changed: Organization, OrganizationMembership, Role, ScopedMembership, Project, ApprovalRequest and AuditLog. For each, read/create/update/delete are false. The report states no schemas, records, server functions, User entity, roles, memberships, UI code or settings were changed, and the app was not published.

The RLS read-back was reported successful. Application workflow checks were code inspection only; direct API denial and app workflows were not live-tested. Treat this as a supplied change report, not independent verification.

RLS false rules close direct entity API access for app users. They do not constrain service-role access, backend code editors, privileged dashboard access or Base44 staff. AuditLog is not proven immutable against those privileged actors.

## 2. Execution order

| Order | Workstream | Status | Gate |
|---:|---|---|---|
| 1 | F1 live workflow and direct API verification | READY — NOT TESTED | Record all possible live tests |
| 2 | F3 suspended organization enforcement | SPEC PREPARED — NOT IMPLEMENTED | Read-only plan reviewed before code changes |
| 3 | F4 privilege hierarchy | SPEC PREPARED — NOT IMPLEMENTED | Effective privilege model agreed before implementation |
| 4 | F2 denied/error audit coverage | SPEC PREPARED — NOT IMPLEMENTED | Central audit design reviewed before implementation |
| 5 | F9 GET side effects and audit failure semantics | TO PREPARE | Inspect exact code paths |
| 6 | F5 privileged User-table query minimization | TO PREPARE | Confirm Base44 query capabilities |
| 7 | F6 metadata permission minimization | TO PREPARE | Endpoint response inventory |
| 8 | F8 project-scope consistency | TO PREPARE | Permission/endpoint matrix |
| 9 | F7 approval lifecycle | TO PREPARE | Keep record-only; no executor without separate design |
| 10 | F10 lifecycle/data hygiene | TO PREPARE | Dependency and data integrity review |
| 11 | Multi-tenant negative test suite | TO PREPARE | Synthetic identities and organizations only |

## 3. Base44 work rules

1. One finding or tightly related change set at a time.
2. Read-only inspection before implementation.
3. Base44 must identify exact files/functions and propose a minimal diff.
4. No broad refactors during security remediation.
5. Do not publish during remediation.
6. Never test destructive operations against the real MYNTI organization.
7. Use synthetic test organizations and users for negative tests.
8. Never expose credentials, tokens, secrets or customer data in prompts, screenshots or GitHub.
9. Every change report must list exact modified files and confirm unrelated files were untouched.
10. Mark every test PASS, FAIL or NOT TESTED. Code inspection is not a live test.
11. Never weaken a security control to make a workflow pass.
12. Update documentation only after receiving the actual change report and evidence.

## 4. Workstream documents

- [F1 live verification](mynti-next-f1-live-verification-001.md)
- [F3 suspended organization enforcement](mynti-next-f3-suspended-organization-enforcement-001.md)
- [F4 privilege hierarchy](mynti-next-f4-privilege-hierarchy-001.md)
- [F2 denied/error audit coverage](mynti-next-f2-denied-error-audit-001.md)
- [Backend audit findings and remediation plan](mynti-next-backend-audit-001-remediation-plan.md)

## 5. Base44 credit outage plan

While credits are unavailable:
- Prepare and review GitHub specifications and test matrices.
- Do not claim any additional Base44 code or configuration has changed.
- Do not simulate Base44 live tests from GitHub.
- Preserve the current F1 state; make no further Base44 changes until live verification can run.

When credits return:
1. Run F1 live verification.
2. If workflows fail, inspect and resolve without weakening RLS.
3. Start F3 with read-only inspection and a proposed diff.
4. Review the F3 proposal before authorizing implementation.
5. Implement F3 and test using synthetic organizations.
6. Continue F4, then F2, using inspect → proposal → approval → implementation → verification.

## 6. Release gate

Do not onboard external organizations or describe MYNTI Next as security-certified until:
- F1 trust-boundary risks are documented and accepted or mitigated.
- F1 live verification is complete to the extent technically possible.
- F3 and F4 are implemented and tested.
- F2 denied/error audit coverage is demonstrated.
- Cross-organization and cross-project negative tests pass.
- Remaining risks and platform limitations are explicitly documented.

## 7. Status

This runbook and its workstream specifications are preparation artifacts only. Except for the F1 RLS configuration change reported by Base44, no remediation implementation is claimed.