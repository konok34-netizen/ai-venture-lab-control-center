# Production Readiness Assessment — 2026-12-23

## Decision

**NO-GO for production cutover.** The current repository is a development foundation. The Railway environment named `production` is an infrastructure test environment, not an approved production release. Do not apply database migrations or enable customer traffic until every release gate below is closed.

This assessment is based on the repository's `independent-core-foundation` branch, GitHub Actions runs observed on 2026-12-23, and the current Railway project inventory/configuration.

## Verified positives

- Migration files 001–004 apply successfully to a disposable PostgreSQL 18 database.
- A second migration run succeeds (idempotency).
- Schema verification, PostgreSQL integration checks, API unit tests, TypeScript typecheck and API build all passed in GitHub Actions run 4.
- Core API Railway deployment is live and the current deployment reports SUCCESS.
- Railway Postgres and private object bucket exist in Amsterdam.
- API service domain is routed to port 8080 and the health check path is `/health/ready`.
- Object storage adapter uses server-generated organization/project-prefixed keys, short-lived presigned URLs, size/MIME/metadata checks and SHA-256 checksum verification.

## Blocking findings

### P0 — Identity provider is not configured

Railway Core API variables currently include DATABASE_URL, WEB_ORIGIN and S3 settings, but do not include `OIDC_ISSUER`, `OIDC_AUDIENCE` or `OIDC_JWKS_URL`. The protected `/v1` routes are registered only when all three OIDC values and a database pool are configured. Select and configure a real OIDC provider, verify issuer/audience/JWKS and provision an initial organization owner through a trusted process before any user access.

### P0 — Database backup and restore are not ready

The Railway Postgres service has no backups and no backup schedule. Manual backups/schedules are unavailable on the current Railway workspace plan. PR #6 adds an off-platform logical backup and restore runbook, but no backup has been created and no restore rehearsal has been performed. No production migration may proceed until a protected backup/export, retention policy and successful restore rehearsal are evidenced.

### P0 — The live Railway source is not the reviewed release branch

The current API deployment metadata reports branch `main` and commit `f152b29e0c38ccc75902b7751ef9a3f18594c69f`, while the reviewed development work is on `independent-core-foundation` and the readiness changes are in open PRs. Verify and deliberately align source branch/commit only as part of the release plan. Do not silently switch the live service source.

### P0 — No production schema has been applied or validated

The Railway database has no application tables (reported user table bytes: 0). The four SQL migrations have only been exercised on disposable CI databases. Migrations 001 and 002 explicitly state that they are for isolated development/test databases. They need a formal production review, revised migration strategy and a tested backup/restore plan before any production execution.

### P1 — Tenant isolation needs database-level defense in depth

PR #6 adds migration 005 to enforce creator/requester/decider membership scope, project-to-audit organization scope, approval-to-agent-task organization scope, and prevents changing an assigned role's tenant/system scope. It also restricts project-scoped agent, task and approval reads/actions to active project members. These changes remain unmerged and must pass CI and review.

PostgreSQL row-level security is not configured. RLS requires the API to set transaction-scoped tenant context on every database transaction and use a restricted non-owner application role; enabling policies before this is implemented would break legitimate access or create a false sense of isolation. Implement and test this as a separate release gate before production data is introduced.

### P1 — Agent task authorization and audit coverage need another pass

Review every agent/task read and execution route for project membership and organization scope. Ensure task start, approval transitions and denied attempts create consistent audit records. Agent task execution is currently governance/API plumbing only: there is no worker or model/tool runtime, so queued tasks do not execute autonomously.

### P1 — Object storage needs provider-specific acceptance tests

The bucket exists, but its effective private/public policy, encryption, versioning, CORS, lifecycle/retention, IAM scope and checksum compatibility have not been verified end-to-end. The selected provider must support `ChecksumSHA256` and `HeadObject ChecksumMode=ENABLED`. Malware scanning, orphan cleanup and retention/legal-hold controls are not implemented.

### P1 — Container hardening is incomplete

The Docker runtime currently installs production dependencies but runs as the default container user. Add a non-root runtime user, immutable/locked dependency installation and image/security scanning; verify signal handling and resource limits.

### P2 — Operational observability and recovery

No tracing is enabled. Query-level PostgreSQL statement statistics are not installed. Define structured redacted logs, metrics, alerting, health/readiness semantics, incident response, key rotation and rollback/runbook procedures. Do not change Railway-managed database parameters outside Railway's supported configuration surface.

## Release gates

1. Merge/review code changes only after CI and independent code review; keep PR review separate from deployment approval.
2. Select an OIDC provider; configure and test issuer, audience, JWKS rotation, token expiry, account provisioning and initial owner recovery.
3. Complete tenant isolation review; add RLS or equivalent database defense in depth and negative cross-tenant tests.
4. Complete migration 001–004 production safety review and any required forward-only hardening migrations. Verify clean install, upgrade from previous schema, idempotency, failure rollback and checksum drift detection on disposable databases.
5. Establish protected off-platform database backups, retention, encryption and a successful restore drill.
6. Verify object bucket privacy, encryption, versioning, CORS, IAM and signed upload/download flows against a non-production bucket; decide malware scanning and retention controls.
7. Harden container, dependencies, secrets and runtime network access.
8. Add end-to-end tests for OIDC, role/organization/project boundaries, document upload/download, approvals, agent governance and failure paths.
9. Confirm the exact Git commit, Railway source branch, environment, variables, domain, health checks, rollback procedure and release owner.
10. Obtain explicit release approval, then perform a controlled production cutover and post-deploy verification.

## Current release boundary

- No production database migrations have been run.
- No production cutover is approved or performed.
- PR #2, PR #3 and PR #4 remain separate review items; none is merged by this assessment.
- MYNTI Next / Base44 is outside this repository and remains untouched.
