import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required");

const pool = new Pool({ connectionString: databaseUrl, max: 1 });
try {
  const migrations = await pool.query<{ name: string }>(
    "SELECT name FROM schema_migrations ORDER BY name"
  );
  const expectedMigrations = [
    "001_identity_organizations.sql",
    "002_projects_documents_approvals_audit.sql",
    "003_external_identity.sql",
    "004_ai_agent_governance.sql",
    "005_tenant_integrity_constraints.sql"
  ];
  const applied = migrations.rows.map(row => row.name);
  for (const name of expectedMigrations) {
    if (!applied.includes(name)) throw new Error(`Missing migration: ${name}`);
  }

  const tables = await pool.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`
  );
  const actual = new Set(tables.rows.map(row => row.table_name));
  const required = [
    "users", "organizations", "roles", "organization_memberships",
    "projects", "project_memberships", "documents", "document_versions",
    "approval_requests", "approval_decisions", "audit_events",
    "ai_agents", "ai_agent_tasks", "ai_agent_task_events"
  ];
  for (const table of required) {
    if (!actual.has(table)) throw new Error(`Missing required table: ${table}`);
  }

  const triggers = await pool.query<{ trigger_name: string }>(
    `SELECT trigger_name FROM information_schema.triggers
     WHERE trigger_schema = 'public'`
  );
  const triggerNames = new Set(triggers.rows.map(row => row.trigger_name));
  for (const trigger of ["organization_membership_role_scope", "audit_events_no_mutation", "roles_scope_immutable_when_assigned"]) {
    if (!triggerNames.has(trigger)) throw new Error(`Missing required trigger: ${trigger}`);
  }

  const constraints = await pool.query<{ conname: string }>(
    `SELECT c.conname FROM pg_constraint c
     JOIN pg_namespace n ON n.oid = c.connamespace
     WHERE n.nspname = 'public'`
  );
  const constraintNames = new Set(constraints.rows.map(row => row.conname));
  const requiredConstraints = [
    "projects_creator_membership_fk",
    "documents_creator_project_membership_fk",
    "document_versions_creator_project_membership_fk",
    "approval_requests_requester_membership_fk",
    "approval_requests_decider_membership_fk",
    "audit_events_project_org_fk",
    "audit_events_actor_org_fk",
    "ai_agents_creator_membership_fk",
    "ai_agent_tasks_requester_membership_fk",
    "ai_agent_tasks_approval_org_fk"
  ];
  for (const constraint of requiredConstraints) {
    if (!constraintNames.has(constraint)) throw new Error(`Missing required tenant constraint: ${constraint}`);
  }

  process.stdout.write(`Verified ${expectedMigrations.length} migrations, ${required.length} required tables and database triggers.\n`);
} finally {
  await pool.end();
}
