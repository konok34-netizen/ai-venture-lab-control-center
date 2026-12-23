import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;
const email = process.env.BOOTSTRAP_EMAIL?.trim().toLowerCase();
const displayName = process.env.BOOTSTRAP_DISPLAY_NAME?.trim();
const externalSubject = process.env.BOOTSTRAP_OIDC_SUBJECT?.trim();
const organizationName = process.env.BOOTSTRAP_ORGANIZATION_NAME?.trim();

if (!databaseUrl || !email || !displayName || !externalSubject || !organizationName) {
  throw new Error(
    "Set DATABASE_URL, BOOTSTRAP_EMAIL, BOOTSTRAP_DISPLAY_NAME, BOOTSTRAP_OIDC_SUBJECT and BOOTSTRAP_ORGANIZATION_NAME"
  );
}
if (email.length > 320 || displayName.length > 160 ||
    externalSubject.length > 255 || organizationName.length > 160) {
  throw new Error("Bootstrap values exceed the allowed length");
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw new Error("BOOTSTRAP_EMAIL must be a valid email address");
}

const permissions = [
  "agent:manage", "agent:read", "agent:task:create", "agent:task:execute",
  "agent:task:read", "approval:cancel", "approval:create", "approval:decide",
  "approval:read", "document:create", "document:read", "project:create", "project:read"
];

const pool = new Pool({ connectionString: databaseUrl, max: 1 });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock($1)", [7419202602]);
  const migrations = await client.query(
    "SELECT name FROM schema_migrations WHERE name = '005_tenant_integrity_constraints.sql'"
  );
  if (!migrations.rowCount) throw new Error("Apply and verify all reviewed migrations before bootstrapping");
  const existing = await client.query("SELECT EXISTS (SELECT 1 FROM organizations) AS has_organizations");
  if (existing.rows[0]?.has_organizations) {
    throw new Error("Bootstrap is disabled after the first organization exists; use the trusted admin provisioning process");
  }

  const user = await client.query(
    `INSERT INTO users (email, display_name, external_subject)
     VALUES ($1, $2, $3) RETURNING id`,
    [email, displayName, externalSubject]
  );
  const organization = await client.query(
    "INSERT INTO organizations (name) VALUES ($1) RETURNING id",
    [organizationName]
  );
  const role = await client.query(
    `INSERT INTO roles (organization_id, role_key, display_name, permissions)
     VALUES ($1, 'owner', 'Organization Owner', $2::text[]) RETURNING id`,
    [organization.rows[0].id, permissions]
  );
  await client.query(
    `INSERT INTO organization_memberships (organization_id, user_id, role_id, status)
     VALUES ($1, $2, $3, 'active')`,
    [organization.rows[0].id, user.rows[0].id, role.rows[0].id]
  );
  await client.query(
    `INSERT INTO audit_events (organization_id, actor_user_id, action, resource_type, resource_id, outcome)
     VALUES ($1, $2, 'bootstrap:owner', 'organization', $1, 'success')`,
    [organization.rows[0].id, user.rows[0].id]
  );
  await client.query("COMMIT");
  process.stdout.write("Initial organization owner provisioned. The OIDC subject must exactly match the configured identity provider.\n");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
