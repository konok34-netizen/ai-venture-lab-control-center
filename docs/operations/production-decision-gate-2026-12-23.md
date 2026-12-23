# Production decision gate — 2026-12-23

## Decision

**NO-GO for production cutover at this time.** The current repository CI is green, but identity, tenant isolation, backup/restore and deployment-source verification are not complete. This is a release-readiness decision, not a production deployment.

## Verified evidence

- PR #7 remains open and unmerged. Head: `42cfc14db0260ceac295beb89143f315a7f06e84`.
- GitHub Actions run 154 for this head completed successfully. Typecheck, migration (twice), schema verification, integration tests, unit tests, frontend syntax check, build and hardened container build passed.
- The five SQL migrations were applied to the isolated Neon validation branch documented in `isolated-neon-validation-2026-12-23.md`; 14 expected tables and `pgcrypto` were present.
- Railway production environment was inspected read-only. API and PostgreSQL services are live and their latest deployments report SUCCESS. No Railway changes were staged.
- Railway PostgreSQL backup inventory is empty; no backup schedules are configured; PITR is disabled.
- Railway PostgreSQL diagnostics reported no application tables on the currently inspected database. Confirm the intended production database target and application data expectations before any migration or release.
- The API source is associated with the GitHub repository, but the inspected environment did not expose a verified release branch/commit mapping. Confirm the exact release commit before deployment.

## Hard blockers

1. **Tenant isolation / RLS:** `apps/core-api/src/app.ts` still has 25 direct `pool.query` calls and 7 manual `pool.connect` transactions. The tenant transaction helper is not used by the route layer. No RLS policy migration has been applied. Do not enable RLS or deploy this API with RLS-dependent assumptions until route, auth bootstrap and worker access are refactored and verified using a restricted `NOSUPERUSER NOBYPASSRLS` runtime role that does not own protected tables.
2. **Identity:** Entra provider configuration unit tests pass, but there is no verified live Entra tenant/app registration, API audience, browser client registration, test account or signed access-token round trip. Do not invent tenant IDs or provision an external identity application without the owner's selection/approval.
3. **Backup and recovery:** There is no verified production backup or restore rehearsal. Railway reports PITR disabled and no volume backups/schedules. An external immutable backup provider has not been selected or connected. No production migration is safe until a tested recovery path exists.
4. **Storage:** The live private document bucket has not passed an end-to-end production credential, policy, encryption, upload/download and tenant isolation test.
5. **Deployment provenance:** Exact live source commit and release artifact need verification. Do not switch the live source or deploy a feature branch implicitly.
6. **Release governance:** PR #7 and other prerequisite PRs remain unmerged. Review and merge are separate release actions and have not been performed.

## Required decisions / external inputs

- Select/approve Microsoft Entra ID tenant/app registration for live authentication testing.
- Select/approve the backup destination/provider and retention/cost limits before creating an external account, bucket or connection.
- Confirm intended production data/database target if Railway's currently inspected database is expected to contain application tables.

## Next steps after those inputs

1. Refactor API data access so every tenant-owned query executes inside a verified transaction-local tenant context; separate and tightly control the pre-auth membership lookup.
2. Add and test fail-closed RLS policies across every tenant-owned table using a restricted runtime role and two-tenant negative tests, including connection reuse and rollback.
3. Complete live Entra browser/API authentication and identity mapping tests.
4. Configure encrypted backups, retention, alerting and a successful restore rehearsal.
5. Verify private storage controls and full document lifecycle.
6. Pin and verify the exact release commit, environment variables, health checks and rollback plan.
7. Run a final readiness review and present the production decision. No production changes are included in this gate.

## Production changes

None. No Railway variables, service configuration, deployment, production schema, bucket configuration, or PR merge was changed during this assessment.
