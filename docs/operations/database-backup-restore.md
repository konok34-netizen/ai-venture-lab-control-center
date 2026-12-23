# Database backup and restore runbook

## Current release restriction

The current Railway workspace does not expose Railway-managed manual backups or backup schedules, and the Postgres service currently has no backups. Do not run a production schema migration or admit production customer data until an independent backup and restore drill has succeeded.

This runbook is a procedure, not evidence that a backup exists. It must be executed by an authorized operator from a trusted workstation or a dedicated backup runner. Never paste database URLs, passwords, private keys or backup contents into chat, tickets or CI logs.

## Requirements

- A dedicated encrypted backup destination outside the Railway Postgres volume and outside the application bucket's normal access path.
- A least-privilege database account able to read the application schema and required globals/roles as applicable.
- PostgreSQL client tools compatible with the server major version.
- Encryption at rest and in transit, strict access control, immutable retention where available, and an independently stored recovery key.
- Documented RPO/RTO and named recovery owner.

## Create a consistent logical backup

1. Obtain the database connection string through Railway's authenticated CLI or dashboard on the trusted workstation. Export it only into the local shell environment; do not print it.
2. Confirm the target hostname, database name, environment and server version before running the dump.
3. Create a custom-format dump and a separate globals/roles export if required by the restore design:

   ```bash
   umask 077
   pg_dump --format=custom --no-owner --no-acl --file="mynti-$(date -u +%Y%m%dT%H%M%SZ).dump" "$DATABASE_URL"
   pg_restore --list "mynti-YYYYMMDDTHHMMSSZ.dump" >/dev/null
   ```

4. Encrypt the dump using the organization's approved encryption tooling before upload. Store the recovery key separately from the backup.
5. Upload the encrypted file to the approved off-platform backup destination. Verify its checksum after upload.
6. Record timestamp, source environment, server version, schema migration version, dump size, checksum, retention expiry and operator in the restricted backup register. Do not record credentials.

## Restore rehearsal (mandatory before production migrations)

1. Provision an isolated, disposable PostgreSQL instance of a compatible major version. Do not restore over the live database.
2. Download and decrypt a copy using the approved recovery procedure.
3. Verify the encrypted artifact checksum before decryption and the dump listing before restore.
4. Restore to the isolated database:

   ```bash
   pg_restore --clean --if-exists --no-owner --no-acl --exit-on-error --dbname="$RESTORE_DATABASE_URL" "mynti-YYYYMMDDTHHMMSSZ.dump"
   ```

5. Run `npm run db:verify`, the application integration tests and a representative read-only application smoke test against the restored instance.
6. Record elapsed backup and restore time, any warnings, row/table counts, migration state, checksum and operator. Destroy the disposable restore environment after review.

## Recovery controls

- Keep at least one independently stored, verified backup before every schema migration.
- Define retention and deletion policy with the data owner and applicable legal requirements.
- Rotate database credentials after suspected exposure; backups must remain restorable using controlled recovery credentials.
- A successful `pg_dump` exit is not a restore test. Production cutover remains blocked until a restore rehearsal passes.
- For large databases, evaluate physical/PITR backups and managed backup plans; do not assume logical dumps meet the agreed RPO/RTO.

## Migration preflight

Before applying any migration, run read-only checks for:
- Current database identity and server version.
- Existing schema and applied migration checksums.
- Row counts and orphan/cross-tenant relationship checks relevant to the migration.
- Free disk space and active transactions/locks.
- Verified backup artifact and completed restore rehearsal.

Migrations must be run by an authorized operator using the approved change procedure. The assistant does not execute Railway database-changing commands.
