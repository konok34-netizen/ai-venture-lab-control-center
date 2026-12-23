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
