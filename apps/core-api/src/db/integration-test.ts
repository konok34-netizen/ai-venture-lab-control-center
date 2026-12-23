import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required");
const pool = new Pool({ connectionString: databaseUrl, max: 1 });
const client = await pool.connect();

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

try {
  await client.query("BEGIN");
  const userA = (await client.query(
    "INSERT INTO users (email,display_name,external_subject) VALUES ('integration-a@example.test','Integration A','integration-sub-a') RETURNING id"
  )).rows[0].id as string;
  const userB = (await client.query(
    "INSERT INTO users (email,display_name,external_subject) VALUES ('integration-b@example.test','Integration B','integration-sub-b') RETURNING id"
  )).rows[0].id as string;
  const orgA = (await client.query("INSERT INTO organizations (name) VALUES ('Integration Org A') RETURNING id")).rows[0].id as string;
  const orgB = (await client.query("INSERT INTO organizations (name) VALUES ('Integration Org B') RETURNING id")).rows[0].id as string;
  const roleA = (await client.query(
    "INSERT INTO roles (organization_id,role_key,display_name,permissions) VALUES ($1,'integration-owner','Integration Owner',ARRAY['project:read','project:create','approval:create','approval:decide']) RETURNING id",
    [orgA]
  )).rows[0].id as string;
  const roleB = (await client.query(
    "INSERT INTO roles (organization_id,role_key,display_name,permissions) VALUES ($1,'integration-member','Integration Member',ARRAY['project:read']) RETURNING id",
    [orgB]
  )).rows[0].id as string;
  await client.query(
    "INSERT INTO organization_memberships (organization_id,user_id,role_id,status) VALUES ($1,$2,$3,'active'),($4,$5,$6,'active')",
    [orgA,userA,roleA,orgB,userB,roleB]
  );

  let scopeRejected = false;
  await client.query("SAVEPOINT role_scope_check");
  try {
    await client.query(
      "INSERT INTO organization_memberships (organization_id,user_id,role_id,status) VALUES ($1,$2,$3,'active')",
      [orgB,userA,roleA]
    );
  } catch { scopeRejected = true; await client.query("ROLLBACK TO SAVEPOINT role_scope_check"); }
  await client.query("RELEASE SAVEPOINT role_scope_check");
  assert(scopeRejected, "Cross-tenant role assignment was not rejected");

  const projectId = (await client.query(
    "INSERT INTO projects (organization_id,name,created_by_user_id) VALUES ($1,'Integration Project',$2) RETURNING id",
    [orgA,userA]
  )).rows[0].id as string;
  await client.query(
    "INSERT INTO project_memberships (organization_id,project_id,user_id,access_level) VALUES ($1,$2,$3,'manager')",
    [orgA,projectId,userA]
  );
  const crossTenantRead = await client.query(
    `SELECT p.id FROM projects p
     JOIN project_memberships pm ON pm.project_id=p.id AND pm.organization_id=p.organization_id
     WHERE p.organization_id=$1 AND pm.user_id=$2 AND pm.status='active'`,
    [orgB,userA]
  );
  assert(crossTenantRead.rowCount === 0, "Cross-tenant project read was possible");

  let creatorScopeRejected = false;
  await client.query("SAVEPOINT creator_scope_check");
  try {
    await client.query(
      "INSERT INTO projects (organization_id,name,created_by_user_id) VALUES ($1,'Invalid creator project',$2)",
      [orgB,userA]
    );
  } catch {
    creatorScopeRejected = true;
    await client.query("ROLLBACK TO SAVEPOINT creator_scope_check");
  }
  await client.query("RELEASE SAVEPOINT creator_scope_check");
  assert(creatorScopeRejected, "Project creation by a non-member was not rejected by the database");

  let auditScopeRejected = false;
  await client.query("SAVEPOINT audit_scope_check");
  try {
    await client.query(
      "INSERT INTO audit_events (organization_id,project_id,action,resource_type,outcome) VALUES ($1,$2,'bad:scope','project','success')",
      [orgB,projectId]
    );
  } catch {
    auditScopeRejected = true;
    await client.query("ROLLBACK TO SAVEPOINT audit_scope_check");
  }
  await client.query("RELEASE SAVEPOINT audit_scope_check");
  assert(auditScopeRejected, "Cross-tenant audit/project reference was not rejected");

  let roleMutationRejected = false;
  await client.query("SAVEPOINT role_mutation_check");
  try {
    await client.query("UPDATE roles SET organization_id=$1 WHERE id=$2", [orgB,roleA]);
  } catch {
    roleMutationRejected = true;
    await client.query("ROLLBACK TO SAVEPOINT role_mutation_check");
  }
  await client.query("RELEASE SAVEPOINT role_mutation_check");
  assert(roleMutationRejected, "Assigned role scope mutation was not rejected");

  const approvalId = (await client.query(
    `INSERT INTO approval_requests
     (organization_id,project_id,request_type,subject_type,subject_id,title,requested_by_user_id)
     VALUES ($1,$2,'integration','project',$2,'Integration approval',$3) RETURNING id`,
    [orgA,projectId,userA]
  )).rows[0].id as string;
  await client.query(
    "UPDATE approval_requests SET status='approved',decided_by_user_id=$1,decided_at=now() WHERE id=$2",
    [userA,approvalId]
  );
  await client.query(
    "INSERT INTO approval_decisions (approval_request_id,decision,decided_by_user_id) VALUES ($1,'approved',$2)",
    [approvalId,userA]
  );

  const agentId = (await client.query(
    `INSERT INTO ai_agents
     (organization_id, project_id, name, status, allowed_tools, allowed_actions, created_by_user_id)
     VALUES ($1,$2,'Integration Agent','active',ARRAY['read_documents'],ARRAY['read'], $3)
     RETURNING id`,
    [orgA, projectId, userA]
  )).rows[0].id as string;
  const taskId = (await client.query(
    `INSERT INTO ai_agent_tasks
     (organization_id, project_id, agent_id, requested_by_user_id, task_scope, requested_actions, status)
     VALUES ($1,$2,$3,$4,'{"purpose":"integration"}'::jsonb,ARRAY['read'],'queued')
     RETURNING id`,
    [orgA, projectId, agentId, userA]
  )).rows[0].id as string;
  await client.query(
    "INSERT INTO ai_agent_task_events (task_id,event_type,outcome) VALUES ($1,'created','success')",
    [taskId]
  );

  let crossTenantAgentRejected = false;
  await client.query("SAVEPOINT agent_scope_check");
  try {
    await client.query(
      `INSERT INTO ai_agent_tasks
       (organization_id, agent_id, requested_by_user_id)
       VALUES ($1,$2,$3)`,
      [orgB, agentId, userB]
    );
  } catch {
    crossTenantAgentRejected = true;
    await client.query("ROLLBACK TO SAVEPOINT agent_scope_check");
  }
  await client.query("RELEASE SAVEPOINT agent_scope_check");
  assert(crossTenantAgentRejected, "Cross-tenant agent task creation was not rejected");

  const documentId = (await client.query(
    `INSERT INTO documents
     (organization_id, project_id, title, storage_key, mime_type, size_bytes, checksum_sha256, created_by_user_id)
     VALUES ($1,$2,'Integration document','integration/key','application/pdf',10,$3,$4)
     RETURNING id`,
    [orgA, projectId, "a".repeat(64), userA]
  )).rows[0].id as string;
  let versionCreatorRejected = false;
  await client.query("SAVEPOINT version_creator_scope_check");
  try {
    await client.query(
      `INSERT INTO document_versions
       (organization_id, project_id, document_id, version_number, storage_key, mime_type, size_bytes, checksum_sha256, created_by_user_id)
       VALUES ($1,$2,$3,2,'integration/key-v2','application/pdf',10,$4,$5)`,
      [orgA, projectId, documentId, "b".repeat(64), userB]
    );
  } catch {
    versionCreatorRejected = true;
    await client.query("ROLLBACK TO SAVEPOINT version_creator_scope_check");
  }
  await client.query("RELEASE SAVEPOINT version_creator_scope_check");
  assert(versionCreatorRejected, "Cross-project document version creator was not rejected");

  const auditId = (await client.query(
    "INSERT INTO audit_events (organization_id,actor_user_id,action,resource_type,outcome) VALUES ($1,$2,'integration:test','integration','success') RETURNING id",
    [orgA,userA]
  )).rows[0].id as string;
  let auditActorScopeRejected = false;
  await client.query("SAVEPOINT audit_actor_scope_check");
  try {
    await client.query(
      "INSERT INTO audit_events (organization_id,actor_user_id,action,resource_type,outcome) VALUES ($1,$2,'bad:actor','test','success')",
      [orgB,userA]
    );
  } catch {
    auditActorScopeRejected = true;
    await client.query("ROLLBACK TO SAVEPOINT audit_actor_scope_check");
  }
  await client.query("RELEASE SAVEPOINT audit_actor_scope_check");
  assert(auditActorScopeRejected, "Cross-tenant audit actor was not rejected");

  let auditProtected = false;
  await client.query("SAVEPOINT audit_immutability_check");
  try {
    await client.query("UPDATE audit_events SET action='changed' WHERE id=$1", [auditId]);
  } catch { auditProtected = true; await client.query("ROLLBACK TO SAVEPOINT audit_immutability_check"); }
  await client.query("RELEASE SAVEPOINT audit_immutability_check");
  assert(auditProtected, "Audit event mutation was not rejected");

  process.stdout.write("PostgreSQL integration checks passed: tenant role scope, project isolation, approvals, agent task tenant isolation and append-only audit.\n");
} finally {
  await client.query("ROLLBACK");
  client.release();
  await pool.end();
}
