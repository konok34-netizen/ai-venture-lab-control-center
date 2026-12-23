# MYNTI Core API

Status: independent development foundation. This branch contains OIDC-protected tenant APIs, project and approval management, private S3-compatible document storage, and governed AI-agent task APIs. It is not a production deployment.

## Stack

- Node.js 22+, TypeScript, Fastify 5
- PostgreSQL 18 (CI) / PostgreSQL 17+
- OIDC JWT verification with remote JWKS
- AWS SDK S3 client for private S3-compatible storage
- Vitest and GitHub Actions

## Deployment preparation (Railway)

A root `Dockerfile` and `railway.toml` are provided for a Railway API service. The service expects the following runtime variables in Railway's secret manager: `DATABASE_URL`, `OIDC_ISSUER`, `OIDC_AUDIENCE`, `OIDC_JWKS_URL`, `WEB_ORIGIN`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`; optional S3 variables are `S3_ENDPOINT` and `S3_FORCE_PATH_STYLE`. Use a private, dedicated production PostgreSQL database and private S3 bucket. Do not copy test credentials from CI.

The Railway health check uses `/health/ready`; deployment will remain unhealthy until the database is reachable. **Do not add an automatic migration command to the service start command.** Apply migrations only after a separately reviewed release plan, backup and explicit production-migration approval. Keep the Control Center UI on its separately managed static hosting origin and set `WEB_ORIGIN` to that exact HTTPS origin.

This repository configuration prepares the service build; it does not create a Railway project, database, bucket, secrets, or deployment.

## Local development

From the repository root:

    docker compose up -d postgres
    cd apps/core-api
    cp .env.example .env
    npm install
    npm run db:migrate
    npm run db:verify
    npm run dev

The API listens on port 3000 by default. Configure a test OIDC issuer, audience and JWKS endpoint before using protected routes. Provision users and map their external OIDC subject through a trusted administrative process.

## HTTP endpoints

- GET /health/live and GET /health/ready
- GET /v1/me
- GET/POST /v1/projects
- GET/POST /v1/approvals
- GET /v1/approvals/:approvalId
- POST /v1/approvals/:approvalId/decision
- POST /v1/approvals/:approvalId/cancel
- GET/POST/PATCH /v1/agents
- POST /v1/agents/:agentId/tasks
- GET /v1/agent-tasks
- POST /v1/agent-tasks/:taskId/start
- POST /v1/agent-tasks/:taskId/complete
- GET /v1/documents
- POST /v1/documents/upload-url
- POST /v1/documents/complete
- GET /v1/documents/:documentId/download-url

Document routes are registered only when private storage is configured. Browser access is disabled unless WEB_ORIGIN is set to the exact allowed origin.

## Identity and authorization

OIDC bearer tokens are verified against issuer, audience and provider JWKS. The token subject is mapped to a pre-provisioned users.external_subject. X-Organization-Id selects the active tenant. Active user, organization membership and role permissions are loaded on each request. Project-scoped operations also require active project membership.

No self-service user provisioning or token issuance endpoint exists. Do not put identity-provider secrets in the browser.

For an empty, newly migrated database only, the trusted operator may provision the first organization owner with `npm run db:bootstrap-owner` after setting `BOOTSTRAP_EMAIL`, `BOOTSTRAP_DISPLAY_NAME`, `BOOTSTRAP_OIDC_SUBJECT` and `BOOTSTRAP_ORGANIZATION_NAME` in the operator's local shell. The command refuses to run if any organization already exists, requires migration 005, and records the action in the audit log. Never run this command against a populated database; later user provisioning requires a separate controlled administrative process.

## Private document storage

Configure S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY in the API host's secret manager. S3_ENDPOINT and S3_FORCE_PATH_STYLE are optional. Never commit credentials. See docs/operations/private-document-storage.md for private bucket, CORS, encryption and IAM requirements.

The API creates organization/project-prefixed object keys, issues five-minute upload URLs and two-minute download URLs, and verifies uploaded object's size, MIME type and tenant/project metadata before storing document metadata and version history. Upload limit: 25 MiB. The upload URL binds the client's SHA-256 digest to the S3 PutObject checksum header; completion verifies the object-store SHA-256 checksum against the recorded digest. Malware scanning, multipart upload and orphan cleanup remain future hardening tasks.

## AI-agent governance

Migration 004 adds organization/project-scoped agents, task records and append-only task events. Agents are created disabled and must be explicitly activated. A central policy check restricts organization, project, tools, actions and task duration. Restricted actions create an approval request and hold the task. Approval decision atomically releases approved tasks to the queue; rejected requests cancel the task. Task start checks the approval state again. This is governance/API plumbing, not an autonomous agent runtime or worker; no model/tool execution service is included.

## Migrations and tests

Migrations 001–005 are ordered, checksummed and applied transactionally under a PostgreSQL advisory lock. CI uses a disposable PostgreSQL 17 service, applies migrations twice, verifies schema, tests tenant isolation, database-enforced creator and audit scope, approvals, audit immutability and agent-task scope, then runs unit tests, typecheck and build.

Run:

    npm run typecheck
    npm test
    npm run db:migrate
    npm run db:migrate
    npm run db:verify
    npm run db:integration
    npm run build

Only run migrations against isolated local/test databases. **Migrations have not been applied to production or any user-owned production database.**

## Control Center UI

The browser dashboard is in apps/control-center. Follow apps/control-center/README.md. It uses a short-lived OIDC access token supplied by the operator and does not store it in browser storage. The UI is a development preview, not a production-hardened admin console.

## Explicit non-production boundaries

- No production database migration or production deployment has been performed.
- No production S3 bucket or credentials have been provisioned.
- MYNTI Next / Base44 remains untouched.
- Pull request review and deployment remain separate release gates.
