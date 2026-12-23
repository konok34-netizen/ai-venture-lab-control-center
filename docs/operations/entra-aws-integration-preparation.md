# MYNTI NOVA CORP — Entra ID & AWS Backup Integration Preparation

Status: preparation only. No external tenant, AWS account, credentials, cloud resources, Railway variables, production database, or deployment were changed.

## 1. Microsoft Entra ID

Selected provider: Microsoft Entra ID, OAuth 2.0 / OpenID Connect v2.

### Application registration inputs required
- Entra tenant ID (Directory ID): pending
- API application (client) ID / audience: pending
- Frontend application (client) ID: pending
- Approved redirect URI(s): pending; must match the deployed frontend origin exactly
- Test user: pending
- Tenant policy: single-tenant by default; confirm if MYNTI must support multiple customer Entra tenants.

### API configuration contract
The API will validate signed access tokens using the tenant-specific v2 issuer and Microsoft JWKS endpoint. Expected deployment settings:
- OIDC_ISSUER=https://login.microsoftonline.com/<TENANT_ID>/v2.0
- OIDC_AUDIENCE=<API_APPLICATION_CLIENT_ID_OR_EXPOSED_API_URI>
- OIDC_JWKS_URL=https://login.microsoftonline.com/<TENANT_ID>/discovery/v2.0/keys

Do not use the common-tenant issuer for production validation. Frontend sign-in should use authorization code flow with PKCE and request an access token for the API scope. Do not put client secrets in frontend code. Do not set these variables in the production Railway environment during this preparation phase.

### Verification gates
1. Confirm tenant-specific discovery metadata and issuer.
2. Confirm API audience and scope configuration.
3. Validate signed tokens for valid issuer/audience/signature/expiry.
4. Reject wrong-tenant, wrong-audience, expired, malformed, and unsigned tokens.
5. Verify user-to-organization membership mapping before accepting tenant context.
6. Run login and API integration tests in a non-production environment.

## 2. AWS S3 backup target

Selected provider: Amazon S3 with Object Lock. Preferred region: eu-central-1 (Frankfurt), subject to account and residency confirmation.

### Recommended architecture
- Dedicated S3 bucket, separate from application document storage.
- Versioning enabled before Object Lock is configured.
- Object Lock default retention; Governance mode for initial rollout unless a stricter Compliance-mode requirement is explicitly approved.
- Server-side encryption (SSE-KMS) with a customer-managed KMS key.
- Block Public Access enabled; TLS-only bucket policy.
- Separate backup IAM role with least privilege, scoped to the dedicated bucket and required KMS key.
- Prefer short-lived AWS credentials via GitHub Actions OIDC federation; do not create long-lived IAM user access keys.
- Scheduled isolated backup runner using PostgreSQL custom-format pg_dump, client-side integrity checks (pg_restore --list), encrypted transfer, and restore tests in disposable PostgreSQL.
- Keep backup credentials separate from application runtime credentials.

### Pending design inputs
- AWS account ID / AWS Organization: pending
- AWS region confirmation: pending
- S3 bucket name: pending (globally unique)
- Retention: pending
- Object Lock mode and retention period: pending
- KMS key ownership and key administrators: pending
- Backup schedule and RPO/RTO: pending
- GitHub Actions OIDC trust subject/repository restrictions: pending
- Dedicated read-only/export database role and secure connection secret: pending

### Minimum permissions (to be narrowed to the exact bucket and key)
S3 backup writer: PutObject, AbortMultipartUpload, ListBucket (restricted prefix), GetObject for verification, and the minimum multipart/list permissions required by the chosen client. KMS: GenerateDataKey and Encrypt for writes; Decrypt for restore/verification. Avoid account-wide administrator access.

### Verification gates
1. Create bucket only after account, region, retention and cost are approved.
2. Verify versioning, Object Lock, default retention, encryption, public-access block and TLS policy.
3. Verify OIDC role assumption from the intended GitHub repository/workflow only.
4. Upload a synthetic test backup; verify object retention and checksum.
5. Restore into disposable PostgreSQL and run schema/integration checks.
6. Confirm alerts for missed/failed backup and failed restore rehearsal.

## 3. Production boundary

This document is a preparation checklist only. No production changes are authorized by it. Do not:
- add or replace production Railway variables;
- deploy or restart production services;
- create or modify the production database schema;
- connect a live Entra tenant or AWS account;
- create billable AWS resources;
- change DNS, redirect URIs, or access policies.

Proceed with non-production configuration and tests only after the pending tenant/account inputs and access method are supplied.
