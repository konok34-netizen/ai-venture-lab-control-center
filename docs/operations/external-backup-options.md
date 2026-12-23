# External PostgreSQL backup options (evaluation)

## Current constraint
Railway's current workspace does not provide manual backups/schedules. Do not rely on the application document bucket as the only database backup location. Keep backup credentials separate from application S3 credentials.

## Candidate approaches

### A. Scheduled logical dumps to immutable object storage (lowest operational change)
Run a small, isolated scheduled backup runner outside the API container. It obtains a least-privilege read-only database credential from its secret manager, creates a PostgreSQL custom-format `pg_dump`, encrypts client-side, verifies the dump with `pg_restore --list`, uploads it, and records a checksum. A separate disposable PostgreSQL instance must be restored on a schedule and before every migration. Keep the encryption key outside the backup bucket. This is the recommended first stage while the database is small and the platform does not expose WAL archiving.

### B. Backblaze B2 + Object Lock
B2 is S3-compatible and offers Object Lock with Governance and Compliance modes. Published list price starts at USD 6.95/TB/month; transaction, region, egress and tax details must be checked at purchase time. Compliance retention is hard to shorten, so start with a short, approved retention period and test lifecycle/restore behavior. Use a dedicated bucket and key limited to the backup prefix; keep delete/retention administration separate.

### C. AWS S3 + Object Lock
S3 Object Lock supports retention and legal holds. Compliance mode prevents deletion or overwrite during retention, including by the account root user. It is a suitable option where AWS governance and identity controls are already available, but requires careful account separation, key policy and cost configuration.

### D. Cloudflare R2
R2 is S3-compatible, and published standard storage is USD 0.015/GB-month with no internet egress charge. It may be a cost-effective offsite dump destination. The current reviewed documentation here confirms S3 API compatibility and pricing, not the exact immutable-retention controls needed for ransomware-resistant database backups; do not select it as the sole immutable repository until those controls are independently verified.

## PostgreSQL backup engine
pgBackRest supports full/differential/incremental backups, WAL archiving, multiple repositories, encryption and integrity checks, including S3-compatible storage. It is a stronger candidate for PITR than periodic logical dumps, but needs PostgreSQL server-side archive configuration and operational access that must be validated against the current Railway Postgres deployment. WAL-G is another potential WAL-based implementation, but should be evaluated only after confirming Railway permits the required archive_command and persistent runner topology.

## Recommended staged design
1. Start with scheduled encrypted custom-format logical dumps to a separate B2 bucket with Object Lock, with credentials isolated from Railway application credentials.
2. Restore each backup into a disposable PostgreSQL instance and run schema verification plus integration/smoke tests.
3. Set documented RPO/RTO, retention and restore owner; alert on missing/failed backup and failed restore test.
4. Evaluate pgBackRest/WAL archiving for PITR after confirming Railway's PostgreSQL configuration and supported deployment topology.
5. Keep a second independent copy (for example encrypted USB/offline) for critical release artifacts; never put live database passwords or recovery keys on the same USB as the encrypted dump.

No provider has been connected and no backup has been created by this evaluation. Pricing and product capabilities can change; confirm region-specific terms before procurement.
