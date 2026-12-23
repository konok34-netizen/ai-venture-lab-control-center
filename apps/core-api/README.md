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
    npm run dev

The API listens on port 3000 by default.

## Current HTTP endpoints

- GET /health/live — confirms that the process responds.
- GET /health/ready — returns 200 only when a PostgreSQL connectivity check succeeds; otherwise returns 503.

## Identity and authorization foundation

Migration 001 defines users, organizations, roles, and organization memberships. It includes status constraints, tenant membership uniqueness, and a database trigger preventing an organization membership from using another tenant's role.

The pure authorization policy in src/authz/policy.ts is a tested policy primitive. It is not yet wired to HTTP routes or a trusted authentication provider. Do not treat it as complete access control until the server obtains actor identity from verified sessions and loads all policy inputs from trusted database records.

## Verify

    npm run typecheck
    npm test
    npm run build

## Security boundaries

- No user-facing business endpoints are exposed.
- No credentials or real user data are included.
- The browser must never connect directly to PostgreSQL.
- Apply migrations only to isolated development/test databases until reviewed.
- Do not deploy this scaffold as a production service.
