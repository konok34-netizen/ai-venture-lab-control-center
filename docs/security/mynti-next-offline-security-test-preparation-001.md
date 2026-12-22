# MYNTI Next — Offline Security Test Preparation 001

- Date: 2026-12-23
- Status: PREPARED — NOT EXECUTED
- Scope: Documentation and test design while Base44 credits are unavailable
- Related: F1 Live Verification 001; Security Remediation Execution Runbook 001
- Safety: No Base44 app, data, code, permission, setting or publication was changed by this preparation.

## 1. Executive decision

Do not start a Testing Agent workflow that creates an organization until the database destination used by every server-function call is proven to be isolated test data.

The Testing Agent documentation reportedly states that its browser run uses test data and a temporary identity. That statement alone does not establish that server functions using `asServiceRole` are routed to the same isolated data store. MYNTI Next organization creation is server-function driven and creates several records. Until Base44 confirms this routing or an isolated clone is independently verified, organization-creation tests are blocked.

Current F1 status remains:
- RLS configuration: reported/read-back verified, 28 of 28 operations false.
- Server-function preservation: reported by Base44 code inspection.
- Ordinary-user workflow execution: NOT TESTED.
- Authenticated direct entity RLS enforcement: NOT TESTED.
- Anonymous RLS enforcement: NOT TESTED; unpublished-app gate blocks the request before RLS.

## 2. Environment decision matrix

| Environment / method | Identity | Data destination | Server-role routing | Decision |
|---|---|---|---|---|
| Current unpublished preview on Free plan | Owner/collaborators | Production records, according to supplied platform investigation | Production access risk | Do not create test records |
| Testing Agent on preview | Temporary test identity | Documentation says test data | `asServiceRole` destination not documented/verified | UI-only read tests may be considered only after confirming they cannot trigger writes; no org creation |
| Test Data feature (Builder+) | Shared user store; isolated record store | Test database for preview, per supplied investigation | `asServiceRole` routing still requires explicit confirmation | Candidate after plan change; do not assume service-role isolation |
| Clone App | Separate app, empty database according to supplied investigation | Clone database | RLS/config copy and service-role behavior need verification | Candidate isolated environment; verify clone settings before tests |
| Published app | Real published access | Production app environment | Normal live behavior | Not permitted merely to bypass preview gate |

The table records the current investigation, not a guarantee by Base44. Unverified platform behavior must remain labelled UNVERIFIED.

## 3. Preconditions before any write-capable test

All conditions must be satisfied:

1. Base44 documentation or written platform evidence identifies the database selected for Testing Agent server-function execution.
2. A harmless, read-only method confirms the active environment identifier for both client entity calls and server functions, without exposing secrets.
3. A test identity is confirmed to have ordinary app-user role, not owner/admin/collaborator privileges.
4. The test data store is confirmed isolated from production.
5. The test procedure uses synthetic organization/project identifiers and synthetic data only.
6. A before/after production record-count check is available.
7. A stop condition is defined: if environment identity is ambiguous, stop before any create/update/delete call.

If any precondition is not met, mark the relevant test NOT TESTED.

## 4. F1 test matrix

### 4.1 Positive application workflows

| ID | Identity | Operation | Expected result | Current status |
|---|---|---|---|---|
| F1-W01 | Ordinary test user | Load dashboard/bootstrap | Authorized organization context or explicit no-organization state | NOT TESTED |
| F1-W02 | Ordinary test user | Open Organizations | Only authorized organization data shown | NOT TESTED |
| F1-W03 | Ordinary test user | Open Team | Authorized membership/team data loads | NOT TESTED |
| F1-W04 | Ordinary test user | Open Projects | Authorized project list loads; empty list is acceptable | NOT TESTED |
| F1-W05 | Ordinary test user | Open Approvals | Authorized approval list loads; empty list is acceptable | NOT TESTED |
| F1-W06 | Ordinary test user | Open Audit Logs | Authorized audit list loads | NOT TESTED |

A route returning HTTP 200 with an SSR-disabled HTML shell is not a workflow PASS. The data-loading server function must actually execute and return the expected result.

### 4.2 Direct entity API denial

Target entities:
- Organization
- OrganizationMembership
- Role
- ScopedMembership
- Project
- ApprovalRequest
- AuditLog

For each entity, test:
- Read/list: expected no accessible rows or explicit denial.
- Create: expected denial.
- Update: expected denial.
- Delete: expected denial.

Current configuration says all four RLS operations are false for all seven entities. That is configuration evidence, not proof of runtime enforcement.

Safety rules:
- Use authenticated ordinary test identity.
- Use only an isolated test database.
- For writes, use platform-supported non-persistent permission probes where available.
- Do not use a real record ID for destructive tests.
- Do not send write requests if their persistence semantics are uncertain.
- A 403 caused by unpublished-app gating, missing authentication, or an unrelated route is NOT evidence that RLS worked.
- Record the exact status, response and stage at which rejection occurred.

### 4.3 Tenant and privilege boundary tests (later gate)

Once two synthetic organizations and at least two ordinary test identities can safely exist in an isolated environment:

| ID | Scenario | Expected result |
|---|---|---|
| TEN-01 | User A lists organizations | No organization B data |
| TEN-02 | User A reads organization B by ID | Denied or not found |
| TEN-03 | User A lists projects | Only projects in authorized scopes |
| TEN-04 | User A reads project B by ID | Denied or not found |
| TEN-05 | User A submits organization B ID in request payload | Server derives/validates trusted scope; deny |
| TEN-06 | Project-scoped member accesses unrelated project | Denied |
| TEN-07 | Suspended organization member calls ordinary workflow | Denied once F3 is implemented |
| TEN-08 | Lower-privilege actor changes higher-privilege membership | Denied once F4 is implemented |
| TEN-09 | Removed/suspended membership attempts access | Denied |
| TEN-10 | User A attempts to approve their own request | Denied |

Do not run these tests against the existing MYNTI production organization.

## 5. Evidence and result classification

Use only these labels:

- PASS: The intended operation was actually executed in the stated environment and the expected result was observed.
- FAIL: The operation was executed and the observed result violated the expected policy.
- NOT TESTED: The operation did not reach the control being tested, the identity/environment was unavailable, or safe execution could not be established.
- CONFIG VERIFIED: Configuration was read back; this is not a live runtime result.
- CODE INSPECTED: Source was inspected; this is not a live runtime result.

For each result capture:
- Test ID
- Timestamp and environment
- Identity class and confirmed app role
- Exact operation
- Expected and actual result
- Sanitized status/error
- Whether the request reached the RLS layer
- Production data counts before/after
- Evidence reference

Never include passwords, access tokens, session cookies, API keys, personal data or secrets in evidence.

## 6. Base44 investigation questions to resolve before testing

When credits return, use a read-only investigation first:

1. In a Testing Agent run, do server functions using `context.getBase44().asServiceRole` resolve to the test database or production database?
2. Is the data-environment selection propagated to server-function execution context, including service-role clients?
3. Is there a documented environment/database identifier that can be inspected without reading or writing business records?
4. Can a cloned app preserve the exact seven RLS settings and server-function code? Provide read-back evidence.
5. Can direct authenticated entity permission tests be run in preview as an ordinary user without publishing?
6. What exact mechanism creates a temporary Testing Agent identity, and what app role is assigned by default?

If Base44 cannot provide authoritative evidence for question 1, treat Testing Agent server-function writes as production-risking.

## 7. Offline work permitted while credits are unavailable

Permitted:
- Review and improve GitHub security specifications.
- Build a test matrix and evidence templates.
- Review existing GitHub documentation for consistency.
- Plan future CI tests once executable source code and a safe test backend are available.

Not permitted without a verified isolated target:
- Testing Agent organization creation.
- Creating memberships, roles, projects, approvals or audit events.
- Direct entity writes.
- Publishing the app to bypass the preview gate.
- Weakening RLS or changing app visibility.

## 8. External security-testing basis

The test design follows established authorization-testing principles:
- Define actor, resource and action explicitly.
- Test both allowed and denied behavior.
- Use separate tenant fixtures to verify cross-tenant isolation.
- Verify that service-role or privileged connections do not silently bypass the intended boundary.
- Do not treat UI hiding or a generic HTTP 403 as proof of authorization enforcement.

References:
- OWASP Authorization Regression Testing Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Regression_Testing_Cheat_Sheet.html
- OWASP Multi-Tenant Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html

## 9. Current conclusion

No Base44 tests were executed as part of this document. No Base44 changes were made. No production data was modified.

The safest next action after credits return is a read-only Base44 investigation that proves server-function database routing. Only after that evidence is reviewed should a write-capable test be considered.

F1 remains PARTIALLY VERIFIED. Do not mark F1 closed and do not proceed to production onboarding on the basis of configuration inspection alone.
