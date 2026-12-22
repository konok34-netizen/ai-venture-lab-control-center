# MYNTI Next — Initial Technical Review 001

- **Status:** Preliminary UI review; backend verification not performed
- **Date:** 2026-12-22
- **Scope:** Screenshots supplied from the MYNTI Next Base44 preview
- **Related:** [Technical Architecture Baseline v1](../architecture/technical-architecture-v1.md), [Phase 0 Security Verification Plan](../security/phase-0-security-verification-plan.md), [ADR-002 Hybrid Platform Strategy](../architecture/decisions/ADR-002-hybrid-platform-strategy.md)

## 1. Executive summary

The supplied screenshots show an initial MYNTI Next application with an organization workspace, team and role interface, approval request interface, and audit-log interface.

The visible design and terminology align with several target architecture principles: organization-scoped workspace, named roles, approval requests bound to an action and payload, and a server-written append-only audit trail.

**This review is not a security certification.** Screenshots establish what the interface displays, not whether backend authorization, database isolation, audit immutability, or workflow integrity are correctly enforced. All security controls remain **NOT TESTED** until verified with backend configuration, code, and negative tests.

## 2. Evidence observed in the UI

### 2.1 Organization workspace

The organization dashboard screenshot displays:
- Organization status: Active.
- Organization type: Company.
- A UI badge reading “Isolated tenant”.
- A UI badge reading “15 permissions”.
- One active membership.
- Zero projects.
- Approval and audit-event summary cards.

**Interpretation:** An organization workspace and tenant-isolation concept are represented in the interface.

**Not established:** The badge does not prove that every database query, server function, export, search, or file access is tenant-scoped.

### 2.2 Team and roles

The Team screenshot displays one active member and the following named role bundles:

| Role | UI-displayed permission count | UI description |
|---|---:|---|
| Owner | 15 | Full organization control, including deletion |
| Admin | 14 | Manages organization, people, projects and governance |
| Member | 8 | Works on projects and raises approval requests |
| Viewer | 5 | Read-only visibility across the organization |

The UI states that a new member has no permissions until a role is assigned. It also states that membership determines who can enter the organization and roles determine what they can do inside it.

**Interpretation:** The visible conceptual separation between membership and role is directionally consistent with the architecture baseline.

**Not established:** Exact permission definitions, server-side enforcement, role escalation resistance, membership lifecycle behavior, project-scoped grants, or whether the role counts match effective permissions.

### 2.3 Approval requests

The Approvals page displays Pending, Approved, Rejected, and All filters, plus a New request action. It states that a request binds one action to one payload and that approval does not grant authorization by itself.

The request form displays:
- Action (example shown: `project.archive`)
- Project scope (including an Organization-wide option)
- Payload (JSON)
- Request approval action

The visible example payload contains `target` and `reason` keys.

**Interpretation:** The UI communicates the important distinction between approval and authorization, and presents an action-plus-payload request model.

**Not established:** Server-side payload validation, immutable payload binding or hash, requester identity integrity, approver authorization, expiry/cancellation behavior, replay prevention, or authorization re-check at execution time. No approval request was submitted during this review.

### 2.4 Audit logs

The Audit Logs page states that it provides an append-only trail of privileged actions and refused attempts, that records are written by the server, and that they cannot be edited from the app.

The page displays outcome filters: All outcomes, Success, Denied, and Error. One event was visible:
- Event: `organization.created`
- Outcome: Success
- Actor and organization context were displayed in the row.
- The event row did not open when clicked.

**Interpretation:** The UI presents an audit trail and outcome classification.

**Not established:** Database-level immutability, restricted delete/update paths, completeness of event coverage, retention, integrity protection, pagination, export controls, or whether denied/error events are actually recorded. The event detail view was not available from the visible row.

## 3. Preliminary findings

### Positive design signals

1. Organization and tenant concepts are visible in the workspace.
2. Membership and role concepts are described separately.
3. New members are shown as receiving no permissions until role assignment.
4. Approval is explicitly described as not granting authorization.
5. Approval requests expose an action and payload.
6. Audit logs are presented as server-written and append-only.
7. Success, denied, and error outcomes are represented in the UI.

These are positive design signals only, not verified security outcomes.

### Open questions and risks

1. Is the active organization resolved from trusted server-side membership, or accepted from client input?
2. Are all entity reads and writes scoped by organization on the server?
3. Can direct API calls bypass page-level checks?
4. Are role definitions and permission grants enforced by backend functions?
5. Are project-level scopes enforced for every operation?
6. Is the approval payload canonicalized, validated, and cryptographically or otherwise robustly bound to the approved action?
7. Does action execution re-check current authorization and approval validity?
8. Can ordinary users update or delete audit records through another API path?
9. Are audit events generated for denied operations, membership changes, role changes, approval transitions, and sensitive data access?
10. Are event timestamps, actor identifiers, organization scope, target resource, and correlation identifiers stored in the underlying records?

## 4. Verification status

No security control is marked PASS based on UI screenshots.

| Control | Current status | Evidence still required |
|---|---|---|
| Authentication | NOT TESTED | Authentication/session configuration and unauthenticated negative tests |
| Server-side authorization | NOT TESTED | Server functions and direct API bypass tests |
| Tenant isolation | NOT TESTED | Two-tenant negative tests across read/write/search/export/download |
| Membership lifecycle | NOT TESTED | Invited, active, suspended, revoked and removed membership tests |
| Role enforcement | NOT TESTED | Permission definitions and server-side allow/deny tests |
| Project scope | NOT TESTED | Cross-project negative tests |
| Approval binding | NOT TESTED | Payload validation, binding and execution re-check tests |
| Audit integrity | NOT TESTED | Underlying schema, mutation restrictions, retention and integrity tests |
| Audit coverage | NOT TESTED | Triggered success/denied/error events and event inventory |
| Secrets handling | NOT TESTED | Server/client configuration and client-bundle inspection |
| Backup and recovery | NOT TESTED | Backup/restore configuration and recovery test evidence |

## 5. Recommended next actions

Proceed in this order, without changing production data:

1. **Inspect the underlying data entities and fields** for Organization, OrganizationMembership, Role, ScopedMembership, Project, ApprovalRequest, and the audit entity (AuditLog or AuditEvent).
2. **Inspect backend/server functions** responsible for organization creation, member/role management, project access, approval creation/resolution, and audit writes.
3. **Map each role to explicit permissions** and identify which server-side function enforces each permission.
4. **Run controlled negative tests** using two test organizations and test users. Do not use real customer data.
5. **Verify audit behavior** by triggering safe test events and confirming the stored record fields and mutation restrictions.
6. Update the Phase 0 register only when evidence supports a result.

## 6. Safety constraints

- Do not create additional real users or invite external people during initial review.
- Do not test destructive actions such as organization deletion on the live organization.
- Do not submit a real approval request for an operational action.
- Do not alter role assignments or permissions until their behavior is understood.
- Use isolated test organizations and synthetic records for negative security tests.
- Do not paste credentials, tokens, or secrets into screenshots, chat, or repository documents.

## 7. Conclusion

MYNTI Next's visible interface reflects several sound governance concepts. The next critical step is to move from UI inspection to evidence-based inspection of the data model and server-side enforcement.

**Current conclusion:** promising interface-level architecture; security and backend correctness remain unverified.
