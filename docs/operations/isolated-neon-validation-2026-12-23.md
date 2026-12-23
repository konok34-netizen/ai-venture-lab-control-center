# Isolated Neon validation — 2026-12-23

## Scope and safety

Validation was performed only on Neon project `MYNTI-Development`, branch `mynti-core-validation-2026-12-23` (`br-wandering-sunset-bhhjkfg7`), database `neondb`. The branch is a child of the project's existing default branch. No Railway resource, Railway environment variable, production database, production deployment, or PR merge was changed.

## Migration results

The five repository migrations (001–005) were applied to the isolated branch. The resulting schema contains all 14 expected application tables and the `pgcrypto` extension. PostgreSQL reports version 18.7.

A focused database constraint probe verified that:
- assigning an organization-A role to an organization-B membership is rejected;
- creating an organization-B project with an organization-A user as creator is rejected.

The probe used synthetic test identities and organizations on this isolated branch. Those rows remain in the validation branch because the append-only audit trigger correctly prevented deleting an organization that had audit history. They are test-only data and are not present in the parent branch or production.

## Verification limitations

The migrations were executed as SQL statements through the Neon validation interface, not through the repository's `npm run db:migrate` runner. Therefore this branch does not yet have the repository-managed `schema_migrations` checksum ledger, and `npm run db:verify` was not claimed as passed against this branch. CI separately passed the migration runner, schema verification and integration suite on disposable PostgreSQL for commit `85cf7f7214630934c0de73ef70db15b9ee76c3a6`.

## Remaining release blockers

- The API's tenant-owned queries and manual transactions have not all been moved to `withTenantTransaction`.
- RLS is not enabled. Do not enable it until every relevant route, identity bootstrap lookup and background worker has a reviewed tenant-context path and the restricted runtime role is proven not to bypass RLS.
- Live Entra sign-in remains unverified because no tenant app registration and signed test token have been connected.
- Production backup/restore has not been rehearsed.
- No production migration or deployment is authorized by this validation record.

## Next engineering gate

Complete the route-level tenant transaction refactor and integration tests using two tenants and a restricted runtime role. Then design and test a separate fail-closed RLS migration in disposable CI PostgreSQL and a fresh isolated Neon branch. Production readiness must be reassessed only after identity, backup/restore, RLS and deployment-source alignment are verified.
