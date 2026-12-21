# Phase 0 — Platform & Security Verification Plan

**Status:** Planned — verification not yet executed  
**Version:** 1.0  
**Date:** 2026-12-21  
**Related architecture:** [Technical Architecture Baseline v1](../architecture/technical-architecture-v1.md)

## 1. Objective

Establish evidence that the selected platform and deployment model can enforce the security properties required by AI Venture Lab Control Center before implementation expands into organization workflows or AI-agent capabilities.

This plan separates:
- **Requirements:** what must be true.
- **Verification procedure:** how to test it.
- **Evidence:** what must be recorded.
- **Result:** pass, fail, blocked, or not tested.

No item in this document is considered passed merely because a platform advertises the capability.

## 2. Current repository baseline

At the time this plan was created, the repository contains the project README and the architecture baseline. No application source code, infrastructure configuration, database schema, automated tests, or GitHub Actions workflows were present in the inspected repository paths. Therefore, platform security controls cannot yet be validated from repository code.

This is a repository inspection finding, not proof that no separate Base44 application or configuration exists elsewhere.

## 3. Verification register

Use the following status values consistently:
- **NOT TESTED:** no verification performed.
- **PASS:** test completed and evidence supports the requirement.
- **FAIL:** test demonstrates the requirement is not met.
- **BLOCKED:** test cannot be run because a prerequisite or access is missing.
- **NOT APPLICABLE:** documented reason explains why the control does not apply.

| ID | Control | Verification required | Initial status |
|---|---|---|---|
| P0-01 | Authentication | Unauthenticated requests cannot access protected server operations or data. | NOT TESTED |
| P0-02 | Server-side authorization | Direct API calls cannot bypass role, membership, or scope checks. | NOT TESTED |
| P0-03 | Tenant isolation | A user from organization A cannot read, change, search, export, or download organization B data. | NOT TESTED |
| P0-04 | Membership lifecycle | Suspended, revoked, and expired memberships are denied on subsequent requests. | NOT TESTED |
| P0-05 | Project scope | Project-scoped users cannot access unrelated projects, including through direct object identifiers. | NOT TESTED |
| P0-06 | Client tampering | Changing client-side organization, user, role, or resource identifiers does not grant access. | NOT TESTED |
| P0-07 | File security | File previews, downloads, signed URLs, and exports enforce the same authorization as database reads. | NOT TESTED |
| P0-08 | Background jobs | Jobs preserve tenant and initiating-actor context and cannot run with unintended global privileges. | NOT TESTED |
| P0-09 | Secrets | Privileged keys and credentials are absent from client bundles, browser storage, logs, and repository history. | NOT TESTED |
| P0-10 | Audit integrity | Security-relevant actions produce durable records with actor, scope, action, outcome, and timestamp. | NOT TESTED |
| P0-11 | Agent tool gateway | Agent actions are allowlisted and checked server-side against the agent's task and resource scope. | NOT TESTED |
| P0-12 | Approval binding | Approval is bound to the exact action and payload and is revalidated at execution time. | NOT TESTED |
| P0-13 | CI/CD | Changes are tested before deployment; secrets and production environments are appropriately protected. | NOT TESTED |
| P0-14 | Recovery | Backup, restore, and incident-recovery procedures are documented and tested. | NOT TESTED |

## 4. Test procedures

### 4.1 Authentication and direct API access

1. Identify every protected server endpoint and data access path.
2. Call each path without a session or token.
3. Call with an invalid, expired, and revoked session.
4. Attempt direct API requests that bypass the normal UI.
5. Confirm the server rejects requests before protected data is returned or mutated.

**Evidence:** endpoint inventory, sanitized request/response records, relevant server policy or function code, and test date.

### 4.2 Tenant and project isolation

Create two test organizations and at least two projects with distinct test users and records.

1. Authenticate as a user in organization A.
2. Attempt to read, list, search, update, delete, export, and download organization B resources.
3. Repeat with guessed or copied resource IDs and altered request parameters.
4. Repeat for a project-scoped user attempting to access a different project.
5. Confirm all unauthorized attempts are denied and do not leak record existence or sensitive metadata beyond the intended policy.

**Evidence:** test identities and fixtures, sanitized request/response records, server-side policy/query code, and audit entries.

### 4.3 Membership and role lifecycle

1. Test invited, active, suspended, revoked, and removed memberships.
2. Attempt access before and after each status transition.
3. Modify role or organization fields in client requests.
4. Confirm only authoritative server-side membership and grant records determine access.

**Evidence:** membership state transitions, expected and actual outcomes, relevant audit records.

### 4.4 File and export paths

Test file metadata, preview, download, signed URL issuance, export, and any CDN or storage endpoint. Verify that a URL or object identifier obtained by one tenant cannot be reused by another tenant. Confirm expiry and revocation behavior for signed links.

**Evidence:** storage policy, endpoint behavior, expiry/revocation test results, sanitized logs.

### 4.5 Background jobs and integrations

For each job or integration, identify the initiating actor, tenant scope, credentials, and allowed operations. Attempt to enqueue or replay a job with altered tenant identifiers and verify that the server resolves scope from trusted context rather than accepting arbitrary client values.

**Evidence:** job definitions, permission checks, sanitized execution logs, negative test results.

### 4.6 Secrets and deployment

1. Inventory all environment variables and secret stores.
2. Confirm privileged secrets are server-side only.
3. Inspect built client assets and repository history for accidental secret exposure.
4. Confirm production secrets are not available to preview or untrusted build contexts.
5. Document rotation and revocation procedures.

**Evidence:** redacted configuration inventory, CI settings, secret scanning output, and deployment policy. Never paste actual secret values into this repository or test report.

### 4.7 Audit trail

Trigger successful and denied actions, membership changes, approval transitions, file access, and agent tool attempts. Verify each event records sufficient actor and scope context, is time-stamped, and cannot be silently edited by ordinary application users.

**Evidence:** redacted audit samples, retention settings, access policy, integrity controls.

### 4.8 AI agents and approvals

Do not enable privileged agents until the authorization service and tool gateway are proven.

1. Give a test agent a narrowly scoped task.
2. Attempt an out-of-scope read and write.
3. Attempt a disallowed tool call.
4. Attempt to reuse an approval for a different payload or target.
5. Change the underlying permissions after approval but before execution.
6. Confirm the final action is denied when scope or approval is no longer valid.

**Evidence:** agent configuration, tool allowlist, server authorization code, approval record, and sanitized audit events.

## 5. Platform capability assessment

For the selected platform (including Base44 if retained), document the following with links or exported evidence:

- Authentication and session validation mechanism.
- Server-side function execution and authorization enforcement.
- Database row-level or equivalent tenant isolation.
- File storage and download authorization.
- Background job identity and permission context.
- Secret storage and server/client separation.
- Audit event persistence, access control, and retention.
- Deployment environments, CI checks, and rollback capability.

For every capability, record whether it is native, custom-built, externally provided, or unavailable. Record limitations and compensating controls. Do not mark a control PASS based only on product documentation; test the actual project configuration.

## 6. Exit criteria

Phase 0 is complete only when:

1. The target platform and deployment architecture are selected.
2. Every applicable P0 control has a recorded result and supporting evidence.
3. No unresolved critical or high-severity tenant-isolation or authorization failure remains.
4. Any blocked control has an owner, remediation path, and explicit go/no-go decision.
5. A minimal repeatable test suite exists for authentication, tenant isolation, project scope, and direct API bypass.
6. Backup, recovery, secrets handling, and audit requirements are documented.
7. A technical decision record explains whether the platform is suitable, suitable with mitigations, or unsuitable.

## 7. Evidence record template

For each test, record:

- Test ID:
- Date and environment:
- Tester:
- Build/version:
- Preconditions and test identities:
- Steps performed:
- Expected result:
- Actual result:
- Status (PASS / FAIL / BLOCKED / NOT TESTED):
- Evidence location:
- Severity and impact (if failed):
- Remediation owner:
- Retest date and result:

Do not include personal data, production records, credentials, access tokens, or unredacted secrets in evidence committed to this repository.

## 8. Immediate next actions

1. Confirm where the current Base44 application lives and which environment is safe for testing.
2. Obtain a non-production test environment and test accounts for two organizations.
3. Inventory the actual server functions, data entities, storage paths, and integrations.
4. Map each implementation path to P0-01 through P0-14.
5. Run the tests and replace NOT TESTED statuses only when evidence is available.

**Current decision:** Phase 0 is open. No platform security capability has yet been independently verified by this plan.
