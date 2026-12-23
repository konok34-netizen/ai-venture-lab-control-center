# MYNTI Core API — foundation

Status: development foundation. OIDC JWT verification and database-backed organization membership checks protect the initial project API routes. User provisioning, full CRUD, document storage, approval execution, and production deployment remain unimplemented.

## Stack

- Node.js 22+
- TypeScript
- Fastify 5
- PostgreSQL 17 for isolated local development
- Vitest
- GitHub Actions

## Run locally

From the repository root:

    docker compose up -d postgres
    cd apps/core-api
    cp .env.example .env
    npm install
    npm run db:migrate
    npm run db:verify
    npm run dev

The API listens on port 3000 by default.

## Current HTTP endpoints

- GET /health/live — confirms that the process responds.
- GET /health/ready — returns 200 only when a PostgreSQL connectivity check succeeds; otherwise returns 503.
- GET /v1/me — returns the verified actor and selected organization.
- GET /v1/projects — lists only projects where the actor has an active project membership.
- POST /v1/projects — creates a project and grants its creator manager access.
- POST /v1/approvals — creates a tenant-scoped approval request.
- POST /v1/approvals/:approvalId/decision — atomically records an approval or rejection.

## Identity and authorization foundation

Migration 001 defines users, organizations, roles, and organization memberships. It includes status constraints, tenant membership uniqueness, and a database trigger preventing an organization membership from using another tenant's role. Migration 002 adds tenant-scoped projects and project memberships, document metadata/version pointers, generic approval requests and decision history, and append-only audit events. Migration 003 adds the unique external OIDC subject mapping. File bytes are deliberately not stored in PostgreSQL; private object storage and authorization are still future work.

OIDC configuration (`OIDC_ISSUER`, `OIDC_AUDIENCE`, `OIDC_JWKS_URL`) enables the `/v1` routes. Bearer JWTs are verified against the provider's remote JWKS, issuer and audience; the `sub` claim is mapped to a pre-provisioned `users.external_subject`. The organization is selected with `X-Organization-Id`; active user, organization, membership and role records are loaded from PostgreSQL on every request. `GET /v1/me`, project list/create, approval request creation and approval decision routes are implemented. Project listing is additionally limited to active project memberships. Project creation requires `project:create`; approval routes require `approval:create` or `approval:decide`. Mutating operations emit audit events. There is intentionally no self-service user provisioning or token issuance endpoint.

## Database migrations

`npm run db:migrate` applies ordered SQL migrations to the database selected by `DATABASE_URL`. Each migration is recorded with a SHA-256 checksum, guarded by a PostgreSQL advisory lock, and applied transactionally. An already-applied migration whose contents have changed causes the runner to stop. Use only a disposable local/test database until the schema has been independently reviewed.

## Verify

    npm run typecheck
    npm test
    npm run build

CI starts a disposable PostgreSQL 17 service, applies migrations twice (checking idempotency), verifies required tables/triggers, runs tenant-isolation/approval/audit integration checks, then runs TypeScript, unit-test and build checks.

## Security boundaries

- The current `/v1` API is deliberately limited to identity inspection and project list/create; it is not a complete product API.
- Users must be provisioned by a trusted administrator and mapped to an OIDC `sub` before they can access the API.
- OIDC is disabled unless issuer, audience and JWKS URL are all configured.
- Document file upload/storage APIs, approval listing APIs, AI-agent execution/governance and production hardening are not implemented.
- Migrations 001–003 are source files; CI applies them to a disposable PostgreSQL 17 service and verifies the resulting schema. They have not been applied to any production or user-owned database.
- Project/document/approval scope must be validated by trusted server code; database foreign keys provide additional consistency but do not replace authorization.
- Audit events reject UPDATE and DELETE at the database layer, but application code must emit success, denied, and error events.
- No credentials or real user data are included.
- The browser must never connect directly to PostgreSQL.
- Apply migrations only to isolated development/test databases until reviewed.
- Do not deploy this scaffold as a production service.
