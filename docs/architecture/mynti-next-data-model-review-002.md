# MYNTI Next — Data Model Review 002

- **Status:** Target data-model specification and inspection checklist
- **Date:** 2026-12-22
- **Evidence available:** Base44 Data navigation screenshot showing seven entities
- **Important:** This document specifies what must be verified. It does not claim that the current Base44 entities already contain these fields or enforce these rules.

## 1. Entities observed

The Base44 Data navigation visibly lists:
- ApprovalRequest
- AuditLog
- Organization
- OrganizationMembership
- Project
- Role
- ScopedMembership

The list is consistent with the initial architecture. The screenshot does not expose entity fields, relationships, row-level permissions, or server functions.

## 2. Required data model

### Organization
Required fields:
- id: immutable primary identifier
- name
- organization_type
- status
- created_at
- updated_at

Rules:
- Organization identity must be resolved from trusted server-side context.
- Every organization-owned record must have a non-null organization reference unless explicitly global.
- Organization deletion must be a controlled, audited lifecycle operation; prefer suspension/archival over hard deletion.

### OrganizationMembership
Required fields:
- id
- user_id
- organization_id
- status (invited, active, suspended, revoked)
- joined_at
- created_at
- updated_at

Rules:
- Enforce uniqueness for the active user/organization membership as appropriate.
- Membership grants entry to an organization, not unrestricted access to every resource.
- Revoked or suspended memberships must fail authorization immediately.

### Role
Required fields:
- id
- organization_id
- role_name
- description
- permissions (prefer normalized permission records or validated permission identifiers)
- created_at
- updated_at

Rules:
- Role definitions must be organization-scoped unless a deliberately immutable system role is required.
- Client input must not be able to self-assign privileged roles.
- Permission identifiers must be allowlisted and checked server-side.
- Changes to roles and grants must be audited.

### ScopedMembership
Required fields:
- id
- user_id
- organization_id
- scope_type
- scope_id (for example project id)
- role_id or explicit scoped permission set
- status
- created_at
- updated_at

Rules:
- Verify that the scope belongs to the same organization.
- A project-scoped grant must not imply access to another project or organization.
- Resolve conflicts between organization and scoped permissions explicitly; default to deny.

### Project
Required fields:
- id
- organization_id
- name
- description
- status
- created_by
- created_at
- updated_at

Rules:
- Every read and mutation must verify organization membership and project-level authorization.
- A project ID supplied by the client is only a locator, never proof of access.

### ApprovalRequest
Required fields:
- id
- organization_id
- project_id (nullable only for explicitly organization-wide requests)
- requested_by_user_id
- action_type
- payload
- payload_hash or equivalent immutable binding
- status (pending, approved, rejected, cancelled, expired)
- reviewed_by_user_id
- review_reason
- created_at
- resolved_at
- expires_at (if supported)

Rules:
- Validate action_type against an allowlist.
- Validate payload against an action-specific schema on the server.
- Bind approval to the exact organization, action, resource and canonical payload.
- Re-check current authorization and approval state when executing the action.
- Prevent replay, duplicate execution and payload substitution.
- Approval is not authorization.

### AuditLog
Required fields:
- id
- organization_id (nullable only for explicitly global system events)
- actor_user_id (nullable for system events, with explicit actor type)
- actor_type (user, system, agent)
- action
- resource_type
- resource_id
- outcome (success, denied, error)
- timestamp
- correlation_id
- metadata (redacted, non-secret context)

Rules:
- Write through trusted server-side code only.
- Deny ordinary update/delete operations.
- Record privileged successes, denied attempts, errors, membership and role changes, approval lifecycle events, and sensitive access where appropriate.
- Avoid storing passwords, tokens, secrets, or unnecessary personal data in metadata.
- Define retention, export access, backup and integrity monitoring.

## 3. Cross-entity invariants

1. OrganizationMembership.user_id must reference an authenticated user.
2. OrganizationMembership.organization_id must reference an existing organization.
3. Role.organization_id must match the membership organization when assigned.
4. ScopedMembership organization and project scope must agree.
5. Project.organization_id must be present and immutable after creation unless a controlled migration exists.
6. ApprovalRequest organization/project scope must match the target resource.
7. AuditLog organization scope must be derived from the server-validated operation context.
8. No client-supplied organization_id, role_id, actor ID, or approval status is trusted without server-side validation.

## 4. Backend enforcement checklist

For every operation below, verify both the UI path and direct backend/API invocation:

- Organization create, read, update, suspend and delete
- Membership invite, activate, suspend, revoke and role assignment
- Role create, update and deletion
- Project create, read, update, archive and delete
- Approval create, read, approve, reject, cancel and execute
- Audit read, filter, export, update and delete attempts

Expected behavior:
- Unauthenticated request: denied.
- Authenticated user without organization membership: denied.
- Suspended/revoked member: denied.
- Member with insufficient role: denied.
- User with access to Project A attempting Project B: denied.
- User in Organization A attempting Organization B: denied.
- Client-tampered actor, organization, role or payload fields: rejected or ignored in favor of trusted server context.
- Every privileged denial and relevant error: audited without leaking sensitive information.

## 5. Safe verification sequence

Do not run destructive tests against the live MYNTI organization.

1. Inspect each entity's fields and relationship definitions.
2. Inspect Base44 row-level security / entity permissions for each entity.
3. Inspect server functions used by the app and confirm that they independently enforce authorization.
4. Create two synthetic test organizations and test users in a non-production environment.
5. Run cross-organization and cross-project negative tests.
6. Test approval payload substitution and replay prevention with harmless synthetic actions.
7. Test whether audit records can be updated or deleted through direct API calls.
8. Record evidence and only then change control statuses from NOT TESTED.

## 6. Immediate evidence needed from Base44

The current screenshot only shows the entity names. To complete the review, obtain:
- Field/schema view for each of the seven entities.
- Entity permission / row-level security configuration for each entity.
- Server functions list and the functions handling membership, roles, approvals and audit writes.

Do not expose credentials, API keys, access tokens, or private customer records in screenshots.

## 7. Current assessment

- Entity names: **OBSERVED**
- Field definitions: **NOT INSPECTED**
- Relationships and constraints: **NOT INSPECTED**
- Row-level security: **NOT INSPECTED**
- Server-side authorization: **NOT TESTED**
- Tenant isolation: **NOT TESTED**
- Approval integrity: **NOT TESTED**
- Audit integrity and coverage: **NOT TESTED**

The next review must be based on the actual Base44 schema and server-side configuration, not assumptions from the UI.
