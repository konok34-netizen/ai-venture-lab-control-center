# MYNTI Core API — foundation

Status: scaffold only. Authentication, authorization, tenant data access, migrations, and business endpoints are intentionally not implemented.

## Stack decision

- Node.js 22+
- TypeScript
- Fastify 5
- PostgreSQL 17 for local development and the intended first persistent database
- Vitest for automated tests
- GitHub Actions for CI

This is a low-cost, portable starting point. The application is a modular monolith; do not split it into services without a demonstrated need.

## Run locally

From the repository root:

    docker compose up -d postgres
    cd apps/core-api
    cp .env.example .env
    npm install
    npm run dev

The API listens on port 3000 by default.

## Current endpoints

- GET /health/live — confirms that the process responds.
- GET /health/ready — returns 200 only when a PostgreSQL connectivity check succeeds; otherwise returns 503.

No endpoint exposes database details or credentials.

## Verify

    npm run typecheck
    npm test
    npm run build

## Security boundary

There are currently no user-facing business endpoints. Do not add protected endpoints until server-side authentication and centralized authorization have been selected and implemented. The browser must never connect directly to PostgreSQL. Do not deploy this scaffold as a production service.
