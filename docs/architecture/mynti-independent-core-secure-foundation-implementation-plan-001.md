# MYNTI Independent Core — Secure Foundation Implementation Plan 001

- Status: Proposed implementation baseline
- Date: 2026-12-23
- Scope: First independently deployable MYNTI core, developed alongside the Base44 application
- Release state: Design and engineering plan only; no production service or security control is claimed as implemented

## 1. Objective

Move from the static GitHub Pages demonstration toward an independently controlled MYNTI core without replacing or modifying the existing Base44 MYNTI Next application.

The first deliverable is a secure organizational foundation. It is not an AI-agent platform yet.

## 2. Guardrails

1. Keep the existing Base44 application operational while its security and platform capabilities are verified.
2. Keep the GitHub Pages demo as a non-production prototype. Never connect it directly to privileged services or secrets.
3. Build the independent core in a separate application/repository or isolated branch and environment.
4. Deny by default. Enforce all authorization on the server for every protected read and write.
5. Establish organization and project isolation before adding document search, AI agents, vector retrieval, or persistent agent memory.
6. Use synthetic data in development and tests. Do not copy production data into an unverified environment.
7. Do not publish a production endpoint until the release gates in this document pass.

## 3. Initial system shape

Start with a modular monolith, not microservices.

Logical modules:
- Identity and sessions
- Organizations and memberships
- Roles and scoped grants
- Projects
- Authorization policy service
- Approval requests
- Decisions
- Audit events

All modules use explicit service interfaces. Database access is server-only. Browser code receives only data authorized for the current actor and active organization.

## 4. Core data model

### User
- id
- email (unique, normalized)
- display_name
- status
- created_at
- updated_at

### Organization
- id
- name
- status: active | suspended | closed
- created_at
- updated_at

### OrganizationMembership
- id
- organization_id
- user_id
- role_id
- status: invited | active | suspended | revoked
- created_at
- updated_at

Unique constraint: (organization_id, user_id).

### Role
- id
- organization_id (nullable only for immutable system role definitions)
- key
- display_name
- permission_set_version
- created_at

Role names are not authorization by themselves. Server policy maps explicit permission identifiers to each role and scope.

### ScopedMembership
- id
- organization_id
- user_id
- resource_type
- resource_id
- permission_set
- status
- created_at
- updated_at

Every scoped grant must belong to the same organization as the referenced resource. Enforce this in server logic and database constraints where possible.

### Project
- id
- organization_id
- name
- status
- created_by
- created_at
- updated_at

### ApprovalRequest
- id
- organization_id
- project_id (nullable)
- request_type
- target_type
- target_id
- requested_action
- payload_hash
- rationale
- risk_level
- requested_by_user_id
- requested_by_agent_id (nullable)
- assigned_approver_user_id
- status: pending | approved | rejected | cancelled | expired
- decision_reason
- expires_at
- resolved_at
- created_at

An approval must bind to the exact action and payload hash. Approval never replaces a fresh authorization check at execution time.

### DecisionRecord
- id
- organization_id
- project_id (nullable)
- title
- rationale
- evidence_reference
- status
- owner_user_id
- created_at
- updated_at

### AuditEvent
- id
- organization_id
- project_id (nullable)
- actor_type
- actor_id
- initiating_user_id (nullable)
- action
- target_type
- target_id
- outcome
- reason_code
- correlation_id
- safe_metadata
- created_at

Audit events must not contain credentials, session tokens, API keys, or unnecessary personal data. The application must not expose update/delete operations for ordinary users. Strong tamper resistance and retention need an explicit storage design before production.

## 5. Authorization contract

Every protected server operation calls one centralized policy interface before accessing or returning protected data.

Conceptual interface:

    type AuthorizationRequest = {
      actorUserId: string;
      organizationId: string;
      action: string;
      resourceType: string;
      resourceId?: string;
      projectId?: string;
    };

    type AuthorizationDecision =
      | { allowed: true; policyVersion: string }
      | { allowed: false; code: string; policyVersion: string };

    async function authorize(
      request: AuthorizationRequest
    ): Promise<AuthorizationDecision>;

Required evaluation order:
1. Validate authenticated session server-side.
2. Resolve the requested organization from trusted request context and verify active membership.
3. Reject suspended/closed organizations and suspended/revoked memberships.
4. Resolve the resource from the database and verify its organization ownership.
5. Resolve project scope and applicable scoped grants.
6. Evaluate explicit permission identifiers, role hierarchy, and policy constraints.
7. For execution actions, verify an unexpired approval bound to the exact payload where required.
8. Return an explicit allow/deny result.
9. Record security-relevant allow/deny outcomes without leaking secrets.

Never trust client-supplied role names, membership status, ownership, organization IDs, or approval status without database-backed server validation.

## 6. API surface for the first slice

Version all endpoints under /api/v1.

- GET /organizations — organizations the authenticated user actively belongs to.
- POST /organizations — create organization and initial owner membership in one transaction.
- GET /organizations/:organizationId/projects — list only projects authorized in that organization.
- POST /organizations/:organizationId/projects — create a project after authorization.
- GET /organizations/:organizationId/members — list authorized membership details.
- POST /organizations/:organizationId/invitations — create a scoped invitation after authorization.
- PATCH /organizations/:organizationId/members/:membershipId — update membership only with explicit permission.
- GET /health/live — process liveness only; no sensitive configuration.
- GET /health/ready — dependency readiness without exposing secrets or internal connection strings.

Do not expose a generic unrestricted CRUD endpoint for database entities.

## 7. Transaction and audit rules

- Organization creation and owner membership creation must be atomic.
- Membership/role changes and their audit event must commit together where the database supports transactions.
- Approval resolution must use a conditional state transition so two approvers cannot resolve the same pending request concurrently.
- A failed authorization must not partially mutate protected data.
- Audit failure behavior must be explicit per action. High-impact mutations fail closed if the required audit write cannot be committed.
- Never claim the audit store is immutable unless the storage and operational controls prove it.

## 8. Required tests before feature expansion

### Identity and tenant isolation
- Unauthenticated request is rejected.
- User A cannot list, read, modify, or infer organization B data.
- A resource ID from another organization is rejected even when supplied directly.
- Suspended, revoked, or expired membership is rejected.
- Suspended organization is rejected.

### Role and project scope
- Viewer cannot perform member-management or project-write actions.
- Project-scoped member cannot access a different project.
- Client-side role or organization manipulation cannot grant access.
- Organization admin cannot bypass explicit platform-level constraints.

### Workflow and audit
- Approval cannot be reused for a different payload.
- Expired, cancelled, or rejected approval cannot authorize execution.
- Concurrent approval resolution has one valid winner.
- Denied and failed operations produce safe, attributable audit events.
- Audit metadata contains no secrets.

### Operational
- Database migrations can be applied to an empty test database and rolled back safely where supported.
- Secrets are absent from browser bundles and repository history.
- CI runs formatting, type checks, unit tests, integration tests, and dependency/security checks.
- Backup restore is tested before production data is accepted.

## 9. Delivery sequence and exit criteria

### Gate 0 — Technology and environment proof
Select the runtime, database, authentication/session strategy, deployment target, secret store, and migration tool. Verify local development and isolated test deployment. Confirm cost and free-tier limits before committing to a provider.

Exit: reproducible local setup, isolated test environment, CI baseline, documented provider constraints.

### Gate 1 — Identity and organization
Implement user identity, sessions, organizations, memberships, and invitations.

Exit: identity and tenant-isolation tests pass; no client-only authorization.

### Gate 2 — Central policy and project scope
Implement role permissions, scoped memberships, projects, and centralized server authorization.

Exit: all negative authorization tests pass, including cross-tenant and cross-project attempts.

### Gate 3 — Governance records
Implement approvals, decisions, audit events, transactional behavior, and concurrency controls.

Exit: exact-payload approval and audit acceptance tests pass.

### Gate 4 — Controlled integration
Integrate one bounded workflow with the existing Base44 product through a documented, authenticated interface. No broad data synchronization.

Exit: identity mapping, authorization ownership, error handling, audit traceability, and rollback are tested.

Only after these gates may the team begin controlled AI-agent execution.

## 10. Explicitly deferred

- AI agent execution and autonomous external actions
- Persistent agent memory and vector search
- General-purpose tool execution
- Production data migration
- Microservices
- Multi-region deployment
- Billing and subscription automation

## 11. Evidence labels

Every implementation claim must be labeled:
- DESIGN ONLY — described but not implemented.
- CODE INSPECTED — source reviewed; runtime behavior not proven.
- TESTED LOCALLY — repeatable local test evidence exists.
- TESTED IN ISOLATED ENVIRONMENT — deployed test evidence exists.
- PRODUCTION VERIFIED — production evidence and release approval exist.

A passing configuration review is not equivalent to a passing live authorization test.

## 12. Current state

This plan is a design and execution baseline. No backend, database, authentication provider, deployment environment, or security control is created by adding this document. The next engineering task after Gate 0 selection is to scaffold the independent core in an isolated environment.
