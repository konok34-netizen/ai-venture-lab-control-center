# MYNTI Next — F5–F10 Remediation Preparation Pack 001

- Date: 2026-12-22
- Status: PREPARED FOR READ-ONLY INSPECTION — NOT IMPLEMENTED
- Purpose: Prepare the remaining lower-priority audit workstreams while Base44 credits are unavailable.
- Source: Base44 Backend & Data Security Audit 001 supplied by the project owner.

## Global execution rule

Each workstream must begin with read-only source inspection. Base44 must return exact files/functions, current behavior, proposed minimal diff, risk assessment and test plan. No code, entity, record or configuration changes are authorized by the inspection prompts below. Implementation requires a separate explicit approval after the proposal is reviewed.

Use synthetic data for tests. Do not publish the app. Never paste secrets, tokens, cookies or customer data into GitHub or chat. Mark tests PASS / FAIL / NOT TESTED; code inspection is not a live test.

## F9 — GET side effects and mutation/audit failure semantics

### Reported issue
The supplied audit report states that claimPendingInvites mutates membership state inside a GET server function and that business mutations and audit writes are separate/non-atomic operations.

### Required policy
- GET/read operations must not change persistent state.
- Move invitation claiming to an explicit authenticated mutation if the current architecture supports it.
- Make the mutation idempotent and verify invite ownership, expiry and current membership state server-side.
- Define behavior when business mutation succeeds but audit write fails, and vice versa.
- Use transactions only if Base44 supports them for the relevant operations. Otherwise assess a durable idempotent outbox or compensating/reconciliation strategy; do not pretend two independent writes are atomic.
- Preserve authorization checks and prevent replay.

### Read-only Base44 prompt
Inspect F9 only. Find claimPendingInvites and every call site. Identify all GET/read server functions that mutate persistent state. Inspect mutation-plus-audit sequences and Base44 transaction/outbox capabilities. Return exact files/functions, current side effects, a minimal proposed design, idempotency/replay safeguards and a test plan. Do not change anything.

### Acceptance tests
| ID | Scenario | Expected | Status |
|---|---|---|---|
| F9-T01 | Invoke every GET/read function | No persistent state changes | NOT TESTED |
| F9-T02 | Claim a valid invite through explicit mutation | One idempotent state transition | NOT TESTED |
| F9-T03 | Replay invite claim | No duplicate or unauthorized transition | NOT TESTED |
| F9-T04 | Expired/foreign invite claim | Denied without state change | NOT TESTED |
| F9-T05 | Business mutation succeeds, audit write fails | Documented recoverable behavior; no false success claim | NOT TESTED |
| F9-T06 | Retry after partial failure | Idempotent and reconcilable | NOT TESTED |

## F5 — Minimize privileged User-table reads

### Reported issue
The supplied audit report states that listTeam reads the entire User table through the service role and filters the results by organization membership afterward.

### Required policy
- Retrieve only users referenced by the authorized organization's memberships.
- Prefer supported filtered/batched lookups with explicit limits and pagination.
- Do not expose unrelated user records, fields or metadata to service-function memory or response payloads.
- Avoid N+1 query patterns if a bounded batch query is supported.
- Return only fields needed by the Team UI.
- Preserve server-side organization membership checks.

### Read-only Base44 prompt
Inspect listTeam and all related user/membership queries. Confirm whether the current code reads the entire User table, what fields are loaded, and which Base44 query/filter/batch/pagination methods are supported. Propose a minimal data-minimizing replacement that retrieves only users referenced by authorized organization memberships. Include scale limits and tests. Do not change anything.

### Acceptance tests
| ID | Scenario | Expected | Status |
|---|---|---|---|
| F5-T01 | Team list for one organization | Only that org's member identities are queried/returned | NOT TESTED |
| F5-T02 | User belongs to another org only | Not retrieved or exposed | NOT TESTED |
| F5-T03 | Large team | Bounded/paginated query; no unbounded table scan | NOT TESTED |
| F5-T04 | Missing/deleted user record | Safe partial result; no unrelated lookup | NOT TESTED |
| F5-T05 | Team response fields | Minimum necessary user fields only | NOT TESTED |

## F6 — Permission-minimize metadata responses

### Reported issue
The supplied audit report states that bootstrap/team responses may expose role definitions, project names or counts without separate permission checks for those data categories.

### Required policy
- Inventory every response field returned by bootstrap, organization, team, project and approval functions.
- Map each field to a permission and a business purpose.
- Return only minimum necessary metadata.
- Enforce permission checks on the server, not only in the UI.
- Do not leak existence, names or counts of inaccessible projects/roles to users lacking the corresponding permission.
- Keep the UI aligned with the server's effective authorization result.

### Read-only Base44 prompt
Inspect all bootstrap and list/detail server-function responses for F6. Build a field-by-field response inventory, identify which permissions currently gate each field, and identify metadata exposed without an appropriate permission. Propose minimal server-side response shaping and tests. Do not change anything.

### Acceptance tests
| ID | Scenario | Expected | Status |
|---|---|---|---|
| F6-T01 | User lacks role.read | Role definitions/details omitted or denied | NOT TESTED |
| F6-T02 | User lacks project.read | Project names/counts not leaked | NOT TESTED |
| F6-T03 | User lacks member.read | Team identity metadata not leaked | NOT TESTED |
| F6-T04 | User lacks audit.read | Audit metadata not returned | NOT TESTED |
| F6-T05 | UI requests hidden metadata | Server response remains permission-filtered | NOT TESTED |

## F8 — Consistent project-scoped permissions

### Reported issue
The supplied audit report states that project-scoped grants are honored in some project operations but other operations resolve organization-wide grants only; UI can() checks are organization-only.

### Required policy
- Build a permission-to-endpoint matrix for every project-scoped operation.
- Define the exact scope precedence and combination rules for organization-wide and project-scoped grants.
- A project grant must never imply access to another project or organization.
- Do not treat a project-scoped grant as organization-wide authority.
- Make UI affordances reflect server authorization, while keeping server checks authoritative.
- Ensure all resource IDs are resolved within the already authorized organization.

### Read-only Base44 prompt
Inspect F8 only. Inventory all server functions and UI permission checks that read or mutate project-scoped resources. Compare how each resolves organization-wide and project-scoped grants. Identify inconsistencies and produce a permission/endpoint matrix plus a minimal central-helper design and test plan. Do not change anything.

### Acceptance tests
| ID | Scenario | Expected | Status |
|---|---|---|---|
| F8-T01 | User has project A grant only | Project A operations allowed by permission | NOT TESTED |
| F8-T02 | Same user accesses project B | Denied | NOT TESTED |
| F8-T03 | Project-only grant attempts org-wide operation | Denied | NOT TESTED |
| F8-T04 | Org-wide grant with required permission | Allowed across authorized org scope | NOT TESTED |
| F8-T05 | Client tampers with project/org IDs | Server resolves and validates scope; no cross-tenant access | NOT TESTED |
| F8-T06 | UI visibility vs server result | UI is consistent; server remains authoritative | NOT TESTED |

## F7 — Approval lifecycle and payload integrity

### Reported issue
The supplied audit report states that action_type is free-form, payload is arbitrary JSON, withdrawn status has no reachable transition, project-scoped approval permissions are ignored, and there is no action executor.

### Required policy
- Keep approval requests record-only. Do not introduce action execution in this remediation.
- Define an allowlist of action types only when actual supported use cases are approved.
- Validate payload with an action-specific schema before accepting it.
- Bind approval to organization, project/resource, action and canonical payload.
- If payload hash/binding is introduced, define canonicalization and verify it at review/execution boundaries.
- Add a reachable cancellation/withdrawal transition or remove the unreachable status through an approved migration; do not silently change existing data.
- Enforce project scope consistently for approval read/create/review.
- Approval is not authorization. Any future executor must re-check current authorization and approval state and prevent replay.

### Read-only Base44 prompt
Inspect F7 only. Review ApprovalRequest schema, creation/list/review functions, status transitions, payload validation and project-scope permission handling. Confirm whether action execution exists anywhere. Propose a record-only hardening plan, including how to handle the unreachable withdrawn state without unsafe migration. Do not implement an executor or change anything.

### Acceptance tests
| ID | Scenario | Expected | Status |
|---|---|---|---|
| F7-T01 | Unsupported action type | Rejected by allowlist when defined | NOT TESTED |
| F7-T02 | Invalid action payload | Rejected by action-specific validation | NOT TESTED |
| F7-T03 | Payload changed after approval | No substitution; exact binding enforced | NOT TESTED |
| F7-T04 | Project A-only reviewer accesses Project B request | Denied | NOT TESTED |
| F7-T05 | Non-pending request is reviewed again | Denied; no duplicate transition | NOT TESTED |
| F7-T06 | Withdrawal/cancellation | Explicitly supported transition or documented removal plan | NOT TESTED |
| F7-T07 | Approval request submitted | No operational action executes | NOT TESTED |

## F10 — Lifecycle and data hygiene

### Reported issue
The supplied audit report identifies stale approval project references after project deletion, unimplemented organization lifecycle permissions, immutable role definitions without a documented policy, inconsistent hard/soft revocation, swallowed invitation failures, unused account_status and an unused service-role AI helper.

### Required policy
- Define project deletion behavior for linked approvals: restrict deletion, cancel/close linked requests, or preserve a tombstone/reference. Choose only after inspecting Base44 relationship capabilities and current business semantics.
- Remove or defer UI permissions for organization actions that have no implementation; do not imply an unavailable action works.
- Document whether roles are intentionally immutable. If edits are needed, design controlled versioning and audit first.
- Standardize membership/grant revocation semantics and preserve required history.
- Surface invitation failures with safe actionable errors and retry behavior.
- Determine whether account_status is authoritative, redundant or unused before changing/removing it.
- Remove or isolate unused service-role AI helper only after confirming no dynamic call path or integration depends on it.

### Read-only Base44 prompt
Inspect F10 only. Inventory project deletion and linked ApprovalRequest handling; organization archive/delete permissions and routes; role update/delete capabilities; grant hard/soft revocation paths; invitation error handling; account_status reads/writes; and the unused service-role AI helper. For each, report exact files/functions, current behavior, data-loss/security risk and minimal proposed resolution. Do not change code, schema, records or configuration.

### Acceptance tests
| ID | Scenario | Expected | Status |
|---|---|---|---|
| F10-T01 | Project with pending approvals is deleted/archived | Defined lifecycle policy prevents dangling operational references | NOT TESTED |
| F10-T02 | UI offers unsupported organization action | Hidden/disabled or implemented only after approval | NOT TESTED |
| F10-T03 | Role lifecycle | Immutable policy is documented or controlled changes are audited | NOT TESTED |
| F10-T04 | Grant revoked | Consistent status/history behavior | NOT TESTED |
| F10-T05 | Invitation failure | Safe actionable failure surfaced; retry is controlled | NOT TESTED |
| F10-T06 | account_status | Single authoritative semantics documented and tested | NOT TESTED |
| F10-T07 | Unused service-role helper | No reachable unintended privileged path | NOT TESTED |

## Cross-workstream release discipline

- No finding is closed by a proposal alone.
- No implementation is accepted without exact changed-file inventory and review.
- No test is PASS without execution evidence.
- F7 must remain record-only; no action executor is authorized.
- F10 must not trigger destructive data migrations without a separate approved migration plan.
- Re-run two-organization and multi-identity negative tests after relevant authorization changes.
