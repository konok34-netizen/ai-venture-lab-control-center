import Fastify, { type FastifyInstance } from "fastify";
import { Pool } from "pg";
import { authenticateActor, requirePermission, type OidcConfig } from "./authz/oidc.js";

export type ReadinessCheck = () => Promise<boolean>;
export type ApiOptions = {
  pool?: Pool;
  oidc?: OidcConfig;
};

export function buildApp(
  readinessCheck: ReadinessCheck = async () => false,
  options: ApiOptions = {}
): FastifyInstance {
  const app = Fastify({ logger: false });

  app.get("/health/live", async () => ({ status: "alive" }));

  app.get("/health/ready", async (_request, reply) => {
    try {
      const ready = await readinessCheck();
      if (!ready) return reply.code(503).send({ status: "not_ready" });
      return { status: "ready" };
    } catch {
      return reply.code(503).send({ status: "not_ready" });
    }
  });

  if (options.pool && options.oidc) {
    const { pool, oidc } = options;

    app.get("/v1/me", async (request, reply) => {
      try {
        const actor = await authenticateActor(request, pool, oidc);
        return { userId: actor.userId, organizationId: actor.organizationId };
      } catch (error) {
        const message = error instanceof Error ? error.message : "unauthorized";
        return reply.code(message === "forbidden" ? 403 : 401)
          .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
      }
    });

    app.get("/v1/projects", async (request, reply) => {
      let actor;
      try {
        actor = await authenticateActor(request, pool, oidc);
        requirePermission(actor, "project:read");
      } catch (error) {
        const message = error instanceof Error ? error.message : "unauthorized";
        const status = message === "forbidden" ? 403 : 401;
        await pool.query(
          `INSERT INTO audit_events
           (organization_id, actor_user_id, action, resource_type, outcome, metadata)
           VALUES ($1, NULL, 'project:list', 'project', 'denied', $2::jsonb)`,
          [request.headers["x-organization-id"] ?? null, JSON.stringify({ reason: message })]
        ).catch(() => undefined);
        return reply.code(status).send({ error: status === 403 ? "forbidden" : "unauthorized" });
      }

      const result = await pool.query(
        `SELECT p.id, p.name, p.description, p.status, p.created_at, p.updated_at
         FROM projects p
         JOIN project_memberships pm
           ON pm.project_id = p.id AND pm.organization_id = p.organization_id
          AND pm.user_id = $1 AND pm.status = 'active'
         WHERE p.organization_id = $2 AND p.status = 'active'
         ORDER BY p.created_at DESC`,
        [actor.userId, actor.organizationId]
      );
      await pool.query(
        `INSERT INTO audit_events
         (organization_id, actor_user_id, action, resource_type, outcome)
         VALUES ($1, $2, 'project:list', 'project', 'success')`,
        [actor.organizationId, actor.userId]
      );
      return { projects: result.rows };
    });

    app.post<{ Body: { name?: string; description?: string } }>(
      "/v1/projects",
      async (request, reply) => {
        let actor;
        try {
          actor = await authenticateActor(request, pool, oidc);
          requirePermission(actor, "project:create");
        } catch (error) {
          const message = error instanceof Error ? error.message : "unauthorized";
          const status = message === "forbidden" ? 403 : 401;
          await pool.query(
            `INSERT INTO audit_events
             (organization_id, action, resource_type, outcome, metadata)
             VALUES ($1, 'project:create', 'project', 'denied', $2::jsonb)`,
            [request.headers["x-organization-id"] ?? null, JSON.stringify({ reason: message })]
          ).catch(() => undefined);
          return reply.code(status).send({ error: status === 403 ? "forbidden" : "unauthorized" });
        }

        const name = request.body?.name?.trim();
        const description = request.body?.description?.trim() ?? "";
        if (!name || name.length > 160 || description.length > 4000) {
          return reply.code(400).send({ error: "invalid_project" });
        }

        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const inserted = await client.query(
            `INSERT INTO projects (organization_id, name, description, created_by_user_id)
             VALUES ($1, $2, $3, $4)
             RETURNING id, name, description, status, created_at, updated_at`,
            [actor.organizationId, name, description, actor.userId]
          );
          const project = inserted.rows[0];
          await client.query(
            `INSERT INTO project_memberships
             (organization_id, project_id, user_id, access_level, status)
             VALUES ($1, $2, $3, 'manager', 'active')`,
            [actor.organizationId, project.id, actor.userId]
          );
          await client.query(
            `INSERT INTO audit_events
             (organization_id, project_id, actor_user_id, action, resource_type, resource_id, outcome)
             VALUES ($1, $2, $3, 'project:create', 'project', $4, 'success')`,
            [actor.organizationId, project.id, actor.userId, project.id]
          );
          await client.query("COMMIT");
          return reply.code(201).send({ project });
        } catch (error) {
          await client.query("ROLLBACK");
          request.log.error(error);
          return reply.code(500).send({ error: "project_create_failed" });
        } finally {
          client.release();
        }
      }
    );

    app.post<{
      Body: {
        projectId?: string;
        requestType?: string;
        subjectType?: string;
        subjectId?: string;
        title?: string;
        details?: Record<string, unknown>;
      };
    }>("/v1/approvals", async (request, reply) => {
      let actor;
      try {
        actor = await authenticateActor(request, pool, oidc);
        requirePermission(actor, "approval:create");
      } catch (error) {
        const message = error instanceof Error ? error.message : "unauthorized";
        const status = message === "forbidden" ? 403 : 401;
        await pool.query(
          `INSERT INTO audit_events (organization_id, action, resource_type, outcome, metadata)
           VALUES ($1, 'approval:create', 'approval_request', 'denied', $2::jsonb)`,
          [request.headers["x-organization-id"] ?? null, JSON.stringify({ reason: message })]
        ).catch(() => undefined);
        return reply.code(status).send({ error: status === 403 ? "forbidden" : "unauthorized" });
      }

      const body = request.body ?? {};
      if (!body.requestType || !body.subjectType || !body.subjectId || !body.title ||
          body.requestType.length > 100 || body.subjectType.length > 100 ||
          body.title.trim().length === 0 || body.title.length > 240) {
        return reply.code(400).send({ error: "invalid_approval_request" });
      }
      if (body.projectId) {
        const membership = await pool.query(
          `SELECT 1 FROM project_memberships
           WHERE project_id = $1 AND organization_id = $2
             AND user_id = $3 AND status = 'active'`,
          [body.projectId, actor.organizationId, actor.userId]
        );
        if (!membership.rowCount) return reply.code(404).send({ error: "project_not_found" });
      }

      const created = await pool.query(
        `INSERT INTO approval_requests
         (organization_id, project_id, request_type, subject_type, subject_id, title, details, requested_by_user_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
         RETURNING id, organization_id, project_id, request_type, subject_type, subject_id,
                   title, details, status, requested_by_user_id, created_at`,
        [actor.organizationId, body.projectId ?? null, body.requestType, body.subjectType,
         body.subjectId, body.title.trim(), JSON.stringify(body.details ?? {}), actor.userId]
      );
      const approval = created.rows[0];
      await pool.query(
        `INSERT INTO audit_events
         (organization_id, project_id, actor_user_id, action, resource_type, resource_id, outcome)
         VALUES ($1, $2, $3, 'approval:create', 'approval_request', $4, 'success')`,
        [actor.organizationId, approval.project_id, actor.userId, approval.id]
      );
      return reply.code(201).send({ approval });
    });

    app.post<{ Params: { approvalId: string }; Body: { decision?: "approved" | "rejected"; comment?: string } }>(
      "/v1/approvals/:approvalId/decision",
      async (request, reply) => {
        let actor;
        try {
          actor = await authenticateActor(request, pool, oidc);
          requirePermission(actor, "approval:decide");
        } catch (error) {
          const message = error instanceof Error ? error.message : "unauthorized";
          const status = message === "forbidden" ? 403 : 401;
          await pool.query(
            `INSERT INTO audit_events (organization_id, action, resource_type, resource_id, outcome, metadata)
             VALUES ($1, 'approval:decide', 'approval_request', $2, 'denied', $3::jsonb)`,
            [request.headers["x-organization-id"] ?? null, request.params.approvalId,
             JSON.stringify({ reason: message })]
          ).catch(() => undefined);
          return reply.code(status).send({ error: status === 403 ? "forbidden" : "unauthorized" });
        }

        const decision = request.body?.decision;
        const comment = request.body?.comment?.trim() ?? "";
        if ((decision !== "approved" && decision !== "rejected") || comment.length > 4000) {
          return reply.code(400).send({ error: "invalid_decision" });
        }

        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const locked = await client.query(
            `SELECT id, project_id, status FROM approval_requests
             WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
            [request.params.approvalId, actor.organizationId]
          );
          const current = locked.rows[0];
          if (!current) {
            await client.query("ROLLBACK");
            return reply.code(404).send({ error: "approval_not_found" });
          }
          if (current.status !== "pending") {
            await client.query("ROLLBACK");
            return reply.code(409).send({ error: "approval_not_pending" });
          }
          const updated = await client.query(
            `UPDATE approval_requests
             SET status = $1, decided_by_user_id = $2, decided_at = now(), updated_at = now()
             WHERE id = $3
             RETURNING id, status, decided_by_user_id, decided_at`,
            [decision, actor.userId, current.id]
          );
          await client.query(
            `INSERT INTO approval_decisions
             (approval_request_id, decision, decided_by_user_id, comment)
             VALUES ($1, $2, $3, $4)`,
            [current.id, decision, actor.userId, comment]
          );
          await client.query(
            `INSERT INTO audit_events
             (organization_id, project_id, actor_user_id, action, resource_type, resource_id, outcome)
             VALUES ($1, $2, $3, 'approval:decide', 'approval_request', $4, 'success')`,
            [actor.organizationId, current.project_id, actor.userId, current.id]
          );
          await client.query("COMMIT");
          return { approval: updated.rows[0] };
        } catch (error) {
          await client.query("ROLLBACK");
          request.log.error(error);
          return reply.code(500).send({ error: "approval_decision_failed" });
        } finally {
          client.release();
        }
      }
    );
  }

  return app;
}

export function createDatabaseReadinessCheck(databaseUrl: string | undefined): ReadinessCheck {
  if (!databaseUrl) return async () => false;
  const pool = new Pool({ connectionString: databaseUrl, max: 1 });
  return async () => {
    try {
      await pool.query("SELECT 1");
      return true;
    } catch {
      return false;
    }
  };
}
