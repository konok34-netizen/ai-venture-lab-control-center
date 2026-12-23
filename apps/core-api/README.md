# MYNTI Core API — foundation

Status: early development scaffold. Authentication/session verification, database-backed request authorization, business API routes, and production deployment are not implemented.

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
    npm run dev

The API listens on port 3000 by default.

## Current HTTP endpoints

- GET /health/live — confirms that the process responds.
- GET /health/ready — returns 200 only when a PostgreSQL connectivity check succeeds; otherwise returns 503.

## Identity and authorization foundation

Migration 001 defines users, organizations, roles, and organization memberships. It includes status constraints, tenant membership uniqueness, and a database trigger preventing an organization membership from using another tenant's role. Migration 002 adds tenant-scoped projects and project memberships, document metadata/version pointers, generic approval requests and decision history, and append-only audit events. File bytes are deliberately not stored in PostgreSQL; private object storage and authorization are still future work.

The pure authorization policy in src/authz/policy.ts is a tested policy primitive. It is not yet wired to HTTP routes or a trusted authentication provider. Do not treat it as complete access control until the server obtains actor identity from verified sessions and loads all policy inputs from trusted database records.

## Database migrations

`npm run db:migrate` applies ordered SQL migrations to the database selected by `DATABASE_URL`. Each migration is recorded with a SHA-256 checksum, guarded by a PostgreSQL advisory lock, and applied transactionally. An already-applied migration whose contents have changed causes the runner to stop. Use only a disposable local/test database until the schema has been independently reviewed.

## Verify

    npm run typecheck
    npm test
    npm run build

## Security boundaries

- No user-facing business endpoints are exposed.
- Migrations 001 and 002 are source files only; they have not been applied to a live database.
- Project/document/approval scope must be validated by trusted server code; database foreign keys provide additional consistency but do not replace authorization.
- Audit events reject UPDATE and DELETE at the database layer, but application code must emit success, denied, and error events.
- No credentials or real user data are included.
- The browser must never connect directly to PostgreSQL.
- Apply migrations only to isolated development/test databases until reviewed.
- Do not deploy this scaffold as a production service.
