# RLS tenant context — rollout architecture

The API now has a transaction-scoped helper `withTenantTransaction(pool, organizationId, work)`. It starts a transaction and sets `app.current_organization_id` with `set_config(..., true)`, which is cleared on commit or rollback and cannot leak through pooled connections.

This is a foundation, not a completed RLS rollout. Every tenant query in `app.ts`, including existing direct `pool.query` calls and manually managed `pool.connect` transactions, must be migrated to this boundary. The runtime PostgreSQL role must be NOSUPERUSER, NOBYPASSRLS and must not own protected tables. Policies must fail closed when context is missing or malformed, and must cover every tenant-owned table and child/join table.

Do not apply RLS policies yet: the current route code is not fully routed through the helper. Enabling policies before full conversion would break requests or tempt an unsafe bypass. Next validation must use the same restricted runtime role and two tenants, test missing/wrong context, reads/writes, rollback, and connection reuse. Only after these pass should a separate RLS migration be authored and run in disposable CI PostgreSQL, then a verified restore rehearsal, then staged deployment.
