import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { Pool } from "pg";
import { authenticateActor, requirePermission, type OidcConfig } from "./authz/oidc.js";
import type { createPrivateStorage } from "./documents/private-storage.js";
import { evaluateAgentTask } from "./agents/policy.js";

export type ReadinessCheck = () => Promise<boolean>;
export type ApiOptions = {
  pool?: Pool;
  oidc?: OidcConfig;
  storage?: ReturnType<typeof createPrivateStorage>;
  webOrigin?: string;
};

export function buildApp(
  readinessCheck: ReadinessCheck = async () => false,
  options: ApiOptions = {}
): FastifyInstance {
  const app = Fastify({ logger: false });
  app.register(cors, {
    origin: options.webOrigin ? [options.webOrigin] : false,
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type", "X-Organization-Id"]
  });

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
             AND user_id = $3 AND status = 'active' AND access_level IN ('member', 'manager')`,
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

    app.get("/v1/agents", async (request, reply) => {
      let actor;
      try {
        actor = await authenticateActor(request, pool, oidc);
        requirePermission(actor, "agent:read");
      } catch (error) {
        const message = error instanceof Error ? error.message : "unauthorized";
        return reply.code(message === "forbidden" ? 403 : 401)
          .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
      }
      const result = await pool.query(
        `SELECT id, project_id, name, status, allowed_tools, allowed_actions,
                max_task_seconds, created_at, updated_at
         FROM ai_agents
         WHERE organization_id = $1
           AND (project_id IS NULL OR EXISTS (
             SELECT 1 FROM project_memberships pm
             WHERE pm.project_id = ai_agents.project_id
               AND pm.organization_id = ai_agents.organization_id
               AND pm.user_id = $2 AND pm.status = 'active'
           ))
         ORDER BY created_at DESC`,
        [actor.organizationId, actor.userId]
      );
      return { agents: result.rows };
    });

    app.post<{
      Body: { projectId?: string | null; name?: string; allowedTools?: string[]; allowedActions?: string[]; maxTaskSeconds?: number };
    }>("/v1/agents", async (request, reply) => {
      let actor;
      try {
        actor = await authenticateActor(request, pool, oidc);
        requirePermission(actor, "agent:manage");
      } catch (error) {
        const message = error instanceof Error ? error.message : "unauthorized";
        return reply.code(message === "forbidden" ? 403 : 401)
          .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
      }
      const body = request.body ?? {};
      if (!body.name?.trim() || body.name.length > 160 ||
          !Array.isArray(body.allowedTools) || !Array.isArray(body.allowedActions) ||
          body.allowedTools.length > 50 || body.allowedActions.length > 50 ||
          !Number.isInteger(body.maxTaskSeconds ?? 900) ||
          (body.maxTaskSeconds ?? 900) < 1 || (body.maxTaskSeconds ?? 900) > 86400) {
        return reply.code(400).send({ error: "invalid_agent" });
      }
      if (body.projectId) {
        const membership = await pool.query(
          `SELECT 1 FROM project_memberships
           WHERE organization_id = $1 AND project_id = $2 AND user_id = $3 AND status = 'active' AND access_level IN ('member', 'manager') AND access_level IN ('member', 'manager')`,
          [actor.organizationId, body.projectId, actor.userId]
        );
        if (!membership.rowCount) return reply.code(404).send({ error: "project_not_found" });
      }
      const result = await pool.query(
        `INSERT INTO ai_agents
         (organization_id, project_id, name, status, allowed_tools, allowed_actions, max_task_seconds, created_by_user_id)
         VALUES ($1,$2,$3,'disabled',$4,$5,$6,$7)
         RETURNING id, project_id, name, status, allowed_tools, allowed_actions, max_task_seconds, created_at`,
        [actor.organizationId, body.projectId ?? null, body.name.trim(),
         body.allowedTools, body.allowedActions, body.maxTaskSeconds ?? 900, actor.userId]
      );
      await pool.query(
        `INSERT INTO audit_events (organization_id, project_id, actor_user_id, action, resource_type, resource_id, outcome)
         VALUES ($1,$2,$3,'agent:create','ai_agent',$4,'success')`,
        [actor.organizationId, body.projectId ?? null, actor.userId, result.rows[0].id]
      );
      return reply.code(201).send({ agent: result.rows[0] });
    });

    app.patch<{ Params: { agentId: string }; Body: { status?: "active" | "disabled" | "suspended" | "retired" } }>(
      "/v1/agents/:agentId", async (request, reply) => {
        let actor;
        try {
          actor = await authenticateActor(request, pool, oidc);
          requirePermission(actor, "agent:manage");
        } catch (error) {
          const message = error instanceof Error ? error.message : "unauthorized";
          return reply.code(message === "forbidden" ? 403 : 401)
            .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
        }
        const status = request.body?.status;
        if (!status || !["active", "disabled", "suspended", "retired"].includes(status)) {
          return reply.code(400).send({ error: "invalid_agent_status" });
        }
        const updated = await pool.query(
          `UPDATE ai_agents SET status = $1, updated_at = now()
           WHERE id = $2 AND organization_id = $3
             AND (project_id IS NULL OR EXISTS (
               SELECT 1 FROM project_memberships pm
               WHERE pm.project_id = ai_agents.project_id
                 AND pm.organization_id = ai_agents.organization_id
                 AND pm.user_id = $4 AND pm.status = 'active' AND pm.access_level = 'manager'
             ))
           RETURNING id, status, updated_at`,
          [status, request.params.agentId, actor.organizationId, actor.userId]
        );
        if (!updated.rowCount) return reply.code(404).send({ error: "agent_not_found" });
        await pool.query(
          `INSERT INTO audit_events (organization_id, actor_user_id, action, resource_type, resource_id, outcome)
           VALUES ($1,$2,'agent:status:update','ai_agent',$3,'success')`,
          [actor.organizationId, actor.userId, request.params.agentId]
        );
        return { agent: updated.rows[0] };
      }
    );

    app.get("/v1/agent-tasks", async (request, reply) => {
      let actor;
      try {
        actor = await authenticateActor(request, pool, oidc);
        requirePermission(actor, "agent:task:read");
      } catch (error) {
        const message = error instanceof Error ? error.message : "unauthorized";
        return reply.code(message === "forbidden" ? 403 : 401)
          .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
      }
      const result = await pool.query(
        `SELECT t.id, t.project_id, t.agent_id, a.name AS agent_name,
                t.task_scope, t.requested_actions, t.status, t.approval_request_id,
                t.created_at, t.started_at, t.completed_at
         FROM ai_agent_tasks t JOIN ai_agents a ON a.id = t.agent_id
         WHERE t.organization_id = $1
           AND (t.project_id IS NULL OR EXISTS (
             SELECT 1 FROM project_memberships pm
             WHERE pm.project_id = t.project_id
               AND pm.organization_id = t.organization_id
               AND pm.user_id = $2 AND pm.status = 'active'
           ))
         ORDER BY t.created_at DESC LIMIT 100`,
        [actor.organizationId, actor.userId]
      );
      return { tasks: result.rows };
    });

    app.post<{ Params: { agentId: string }; Body: { projectId?: string | null; taskScope?: Record<string, unknown>; requestedTools?: string[]; requestedActions?: string[]; requestedDurationSeconds?: number; title?: string } }>(
      "/v1/agents/:agentId/tasks", async (request, reply) => {
        let actor;
        try {
          actor = await authenticateActor(request, pool, oidc);
          requirePermission(actor, "agent:task:create");
        } catch (error) {
          const message = error instanceof Error ? error.message : "unauthorized";
          return reply.code(message === "forbidden" ? 403 : 401)
            .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
        }
        const body = request.body ?? {};
        const agentResult = await pool.query(
          `SELECT id, organization_id, project_id, status, allowed_tools, allowed_actions, max_task_seconds
           FROM ai_agents WHERE id = $1 AND organization_id = $2`,
          [request.params.agentId, actor.organizationId]
        );
        const agent = agentResult.rows[0];
        if (!agent) return reply.code(404).send({ error: "agent_not_found" });
        const projectId = body.projectId ?? agent.project_id;
        const requestedTools = body.requestedTools ?? [];
        const requestedActions = body.requestedActions ?? [];
        if (!Array.isArray(requestedTools) || !Array.isArray(requestedActions) ||
            requestedTools.length > 50 || requestedActions.length > 50) {
          return reply.code(400).send({ error: "invalid_task" });
        }
        if (projectId) {
          const membership = await pool.query(
            `SELECT 1 FROM project_memberships WHERE organization_id = $1
             AND project_id = $2 AND user_id = $3 AND status = 'active' AND access_level IN ('member', 'manager') AND access_level IN ('member', 'manager')`,
            [actor.organizationId, projectId, actor.userId]
          );
          if (!membership.rowCount) return reply.code(404).send({ error: "project_not_found" });
        }
        const policy = evaluateAgentTask({
          status: agent.status, organizationId: agent.organization_id, projectId: agent.project_id,
          allowedTools: agent.allowed_tools, allowedActions: agent.allowed_actions,
          maxTaskSeconds: agent.max_task_seconds
        }, {
          organizationId: actor.organizationId, projectId,
          requestedTools, requestedActions,
          requestedDurationSeconds: body.requestedDurationSeconds ?? 300
        });
        if (!policy.allowed) return reply.code(403).send({ error: policy.reason });
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const inserted = await client.query(
            `INSERT INTO ai_agent_tasks
             (organization_id, project_id, agent_id, requested_by_user_id, task_scope, requested_actions, status)
             VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7) RETURNING id, status, created_at`,
            [actor.organizationId, projectId, agent.id, actor.userId,
             JSON.stringify(body.taskScope ?? {}), requestedActions,
             policy.requiresApproval ? "awaiting_approval" : "queued"]
          );
          let approval = null;
          if (policy.requiresApproval) {
            const approvalResult = await client.query(
              `INSERT INTO approval_requests
               (organization_id, project_id, request_type, subject_type, subject_id, title, details, requested_by_user_id)
               VALUES ($1,$2,'agent_restricted_action','ai_agent_task',$3,$4,$5::jsonb,$6)
               RETURNING id, status, title`,
              [actor.organizationId, projectId, inserted.rows[0].id,
               body.title?.trim().slice(0, 240) || "AI-agentin rajoitettu toiminto",
               JSON.stringify({ agentId: agent.id, actions: policy.restrictedActions }), actor.userId]
            );
            approval = approvalResult.rows[0];
            await client.query(
              "UPDATE ai_agent_tasks SET approval_request_id = $1 WHERE id = $2",
              [approval.id, inserted.rows[0].id]
            );
          }
          await client.query(
            `INSERT INTO ai_agent_task_events (task_id, event_type, outcome, details)
             VALUES ($1,'task_created','success',$2::jsonb)`,
            [inserted.rows[0].id, JSON.stringify({ requiresApproval: policy.requiresApproval })]
          );
          await client.query(
            `INSERT INTO audit_events (organization_id, project_id, actor_user_id, action, resource_type, resource_id, outcome)
             VALUES ($1,$2,$3,'agent:task:create','ai_agent_task',$4,'success')`,
            [actor.organizationId, projectId, actor.userId, inserted.rows[0].id]
          );
          await client.query("COMMIT");
          return reply.code(201).send({ task: inserted.rows[0], approval });
        } catch (error) {
          await client.query("ROLLBACK");
          request.log.error(error);
          return reply.code(500).send({ error: "agent_task_create_failed" });
        } finally {
          client.release();
        }
      }
    );

    app.post<{ Params: { taskId: string } }>("/v1/agent-tasks/:taskId/start", async (request, reply) => {
      let actor;
      try {
        actor = await authenticateActor(request, pool, oidc);
        requirePermission(actor, "agent:task:execute");
      } catch (error) {
        const message = error instanceof Error ? error.message : "unauthorized";
        return reply.code(message === "forbidden" ? 403 : 401)
          .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
      }
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const locked = await client.query(
          `SELECT t.id, t.status, t.approval_request_id, t.project_id, a.status AS agent_status
           FROM ai_agent_tasks t JOIN ai_agents a ON a.id = t.agent_id
           WHERE t.id = $1 AND t.organization_id = $2
             AND (t.project_id IS NULL OR EXISTS (
               SELECT 1 FROM project_memberships pm
               WHERE pm.project_id = t.project_id AND pm.organization_id = t.organization_id
                 AND pm.user_id = $3 AND pm.status = 'active' AND pm.access_level IN ('member', 'manager')
             ))
           FOR UPDATE OF t`,
          [request.params.taskId, actor.organizationId, actor.userId]
        );
        const task = locked.rows[0];
        if (!task) {
          await client.query("ROLLBACK");
          return reply.code(404).send({ error: "task_not_found" });
        }
        if (task.agent_status !== "active" || task.status !== "queued") {
          await client.query("ROLLBACK");
          return reply.code(409).send({ error: "task_not_executable" });
        }
        if (task.approval_request_id) {
          const approval = await client.query(
            "SELECT status FROM approval_requests WHERE id = $1 AND organization_id = $2",
            [task.approval_request_id, actor.organizationId]
          );
          if (approval.rows[0]?.status !== "approved") {
            await client.query("ROLLBACK");
            return reply.code(403).send({ error: "approval_required" });
          }
        }
        const updated = await client.query(
          "UPDATE ai_agent_tasks SET status = 'running', started_at = now() WHERE id = $1 RETURNING id, status, started_at",
          [task.id]
        );
        await client.query(
          `INSERT INTO ai_agent_task_events (task_id, event_type, outcome)
           VALUES ($1,'task_started','success')`,
          [task.id]
        );
        await client.query("COMMIT");
        return { task: updated.rows[0] };
      } catch (error) {
        await client.query("ROLLBACK");
        request.log.error(error);
        return reply.code(500).send({ error: "agent_task_start_failed" });
      } finally {
        client.release();
      }
    });

    app.post<{ Params: { taskId: string }; Body: { outcome?: "succeeded" | "failed"; details?: Record<string, unknown> } }>(
      "/v1/agent-tasks/:taskId/complete", async (request, reply) => {
        let actor;
        try {
          actor = await authenticateActor(request, pool, oidc);
          requirePermission(actor, "agent:task:execute");
        } catch (error) {
          const message = error instanceof Error ? error.message : "unauthorized";
          return reply.code(message === "forbidden" ? 403 : 401)
            .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
        }
        const outcome = request.body?.outcome;
        if (outcome !== "succeeded" && outcome !== "failed") {
          return reply.code(400).send({ error: "invalid_task_outcome" });
        }
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const locked = await client.query(
            `SELECT id, project_id, status FROM ai_agent_tasks
             WHERE id = $1 AND organization_id = $2
               AND (project_id IS NULL OR EXISTS (
                 SELECT 1 FROM project_memberships pm
                 WHERE pm.project_id = ai_agent_tasks.project_id
                   AND pm.organization_id = ai_agent_tasks.organization_id
                   AND pm.user_id = $3 AND pm.status = 'active' AND pm.access_level = 'manager'
               ))
             FOR UPDATE`,
            [request.params.taskId, actor.organizationId, actor.userId]
          );
          const task = locked.rows[0];
          if (!task) {
            await client.query("ROLLBACK");
            return reply.code(404).send({ error: "task_not_found" });
          }
          if (task.status !== "running") {
            await client.query("ROLLBACK");
            return reply.code(409).send({ error: "task_not_running" });
          }
          const updated = await client.query(
            `UPDATE ai_agent_tasks SET status = $1, completed_at = now()
             WHERE id = $2 RETURNING id, status, completed_at`,
            [outcome, task.id]
          );
          await client.query(
            `INSERT INTO ai_agent_task_events (task_id, event_type, outcome, details)
             VALUES ($1,$2,$3,$4::jsonb)`,
            [task.id, "task_" + outcome, outcome === "succeeded" ? "success" : "error",
             JSON.stringify(request.body?.details ?? {})]
          );
          await client.query(
            `INSERT INTO audit_events (organization_id, project_id, actor_user_id, action, resource_type, resource_id, outcome)
             VALUES ($1,$2,$3,'agent:task:complete','ai_agent_task',$4,$5)`,
            [actor.organizationId, task.project_id, actor.userId, task.id,
             outcome === "succeeded" ? "success" : "error"]
          );
          await client.query("COMMIT");
          return { task: updated.rows[0] };
        } catch (error) {
          await client.query("ROLLBACK");
          request.log.error(error);
          return reply.code(500).send({ error: "agent_task_complete_failed" });
        } finally {
          client.release();
        }
      }
    );

    if (options.storage) {
      const storage = options.storage;
      app.get<{ Querystring: { projectId?: string } }>("/v1/documents", async (request, reply) => {
        let actor;
        try {
          actor = await authenticateActor(request, pool, oidc);
          requirePermission(actor, "document:read");
        } catch (error) {
          const message = error instanceof Error ? error.message : "unauthorized";
          return reply.code(message === "forbidden" ? 403 : 401)
            .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
        }
        const result = await pool.query(
          `SELECT d.id, d.project_id, d.title, d.description, d.mime_type,
                  d.size_bytes, d.checksum_sha256, d.created_at
           FROM documents d JOIN project_memberships pm
             ON pm.project_id = d.project_id AND pm.organization_id = d.organization_id
             AND pm.user_id = $2 AND pm.status = 'active'
           WHERE d.organization_id = $1 AND d.status = 'active'
             AND ($3::uuid IS NULL OR d.project_id = $3)
           ORDER BY d.created_at DESC LIMIT 100`,
          [actor.organizationId, actor.userId, request.query.projectId ?? null]
        );
        return { documents: result.rows };
      });

      app.post<{
        Body: { projectId?: string; title?: string; description?: string; mimeType?: string; sizeBytes?: number; checksumSha256?: string };
      }>("/v1/documents/upload-url", async (request, reply) => {
        let actor;
        try {
          actor = await authenticateActor(request, pool, oidc);
          requirePermission(actor, "document:create");
        } catch (error) {
          const message = error instanceof Error ? error.message : "unauthorized";
          return reply.code(message === "forbidden" ? 403 : 401)
            .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
        }
        const body = request.body ?? {};
        if (!body.projectId || !body.title?.trim() || !body.mimeType ||
            !Number.isSafeInteger(body.sizeBytes) || (body.sizeBytes ?? 0) < 1 ||
            !/^[A-Za-z0-9+/]{43}=$/.test(body.checksumSha256 ?? "") || body.title.length > 240) return reply.code(400).send({ error: "invalid_document" });
        const membership = await pool.query(
          `SELECT 1 FROM project_memberships
           WHERE organization_id = $1 AND project_id = $2 AND user_id = $3 AND status = 'active' AND access_level IN ('member', 'manager') AND access_level IN ('member', 'manager')`,
          [actor.organizationId, body.projectId, actor.userId]
        );
        if (!membership.rowCount) return reply.code(404).send({ error: "project_not_found" });
        try {
          const upload = await storage.createUploadUrl({
            organizationId: actor.organizationId, projectId: body.projectId,
            mimeType: body.mimeType, sizeBytes: body.sizeBytes!, checksumSha256: body.checksumSha256!
          });
          return reply.code(201).send({
            uploadUrl: upload.url, storageKey: upload.key, expiresIn: upload.expiresIn,
            document: { projectId: body.projectId, title: body.title.trim(), description: body.description?.slice(0, 4000) ?? "", mimeType: body.mimeType, sizeBytes: body.sizeBytes }
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : "storage_error";
          return reply.code(400).send({ error: message });
        }
      });

      app.post<{
        Body: { projectId?: string; storageKey?: string; title?: string; description?: string; mimeType?: string; sizeBytes?: number; checksumSha256?: string };
      }>("/v1/documents/complete", async (request, reply) => {
        let actor;
        try {
          actor = await authenticateActor(request, pool, oidc);
          requirePermission(actor, "document:create");
        } catch (error) {
          const message = error instanceof Error ? error.message : "unauthorized";
          return reply.code(message === "forbidden" ? 403 : 401)
            .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
        }
        const body = request.body ?? {};
        if (!body.projectId || !body.storageKey || !body.title?.trim() ||
            !body.mimeType || !Number.isSafeInteger(body.sizeBytes) ||
            !/^[a-f0-9]{64}$/.test(body.checksumSha256 ?? "")) {
          return reply.code(400).send({ error: "invalid_document_metadata" });
        }
        const expectedPrefix = `org/${actor.organizationId}/project/${body.projectId}/`;
        if (!body.storageKey.startsWith(expectedPrefix)) return reply.code(403).send({ error: "storage_scope_mismatch" });
        const membership = await pool.query(
          `SELECT 1 FROM project_memberships
           WHERE organization_id = $1 AND project_id = $2 AND user_id = $3 AND status = 'active' AND access_level IN ('member', 'manager') AND access_level IN ('member', 'manager')`,
          [actor.organizationId, body.projectId, actor.userId]
        );
        if (!membership.rowCount) return reply.code(404).send({ error: "project_not_found" });
        try {
          const object = await storage.inspectObject({ key: body.storageKey });
          const expectedChecksum = Buffer.from(body.checksumSha256!, "hex").toString("base64");
          if (object.sizeBytes !== body.sizeBytes || object.mimeType !== body.mimeType ||
              object.checksumSha256 !== expectedChecksum || object.metadata.organizationid !== actor.organizationId ||
              object.metadata.projectid !== body.projectId) {
            return reply.code(400).send({ error: "uploaded_object_mismatch" });
          }
          const client = await pool.connect();
          try {
            await client.query("BEGIN");
            const inserted = await client.query(
              `INSERT INTO documents
               (organization_id, project_id, title, description, storage_key, mime_type,
                size_bytes, checksum_sha256, created_by_user_id)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
               RETURNING id, project_id, title, description, mime_type, size_bytes,
                         checksum_sha256, status, created_at`,
              [actor.organizationId, body.projectId, body.title.trim(),
               body.description?.slice(0, 4000) ?? "", body.storageKey, body.mimeType,
               body.sizeBytes, body.checksumSha256, actor.userId]
            );
            await client.query(
              `INSERT INTO document_versions
               (organization_id, project_id, document_id, version_number, storage_key,
                mime_type, size_bytes, checksum_sha256, created_by_user_id)
               VALUES ($1,$2,$3,1,$4,$5,$6,$7,$8)`,
              [actor.organizationId, body.projectId, inserted.rows[0].id, body.storageKey,
               body.mimeType, body.sizeBytes, body.checksumSha256, actor.userId]
            );
            await client.query(
              `INSERT INTO audit_events
               (organization_id, project_id, actor_user_id, action, resource_type, resource_id, outcome)
               VALUES ($1,$2,$3,'document:upload','document',$4,'success')`,
              [actor.organizationId, body.projectId, actor.userId, inserted.rows[0].id]
            );
            await client.query("COMMIT");
            return reply.code(201).send({ document: inserted.rows[0] });
          } catch (error) {
            await client.query("ROLLBACK");
            throw error;
          } finally {
            client.release();
          }
        } catch (error) {
          request.log.error(error);
          return reply.code(400).send({ error: "document_upload_verification_failed" });
        }
      });

      app.get<{ Params: { documentId: string } }>("/v1/documents/:documentId/download-url", async (request, reply) => {
        let actor;
        try {
          actor = await authenticateActor(request, pool, oidc);
          requirePermission(actor, "document:read");
        } catch (error) {
          const message = error instanceof Error ? error.message : "unauthorized";
          return reply.code(message === "forbidden" ? 403 : 401)
            .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
        }
        const result = await pool.query(
          `SELECT d.storage_key FROM documents d
           JOIN project_memberships pm ON pm.project_id = d.project_id
             AND pm.organization_id = d.organization_id
             AND pm.user_id = $3 AND pm.status = 'active'
           WHERE d.id = $1 AND d.organization_id = $2 AND d.status = 'active'`,
          [request.params.documentId, actor.organizationId, actor.userId]
        );
        if (!result.rowCount) return reply.code(404).send({ error: "document_not_found" });
        const download = await storage.createDownloadUrl({ key: result.rows[0].storage_key });
        return { downloadUrl: download.url, expiresIn: download.expiresIn };
      });
    }

    app.get<{ Querystring: { status?: string; limit?: string; offset?: string } }>(
      "/v1/approvals",
      async (request, reply) => {
        let actor;
        try {
          actor = await authenticateActor(request, pool, oidc);
          requirePermission(actor, "approval:read");
        } catch (error) {
          const message = error instanceof Error ? error.message : "unauthorized";
          return reply.code(message === "forbidden" ? 403 : 401)
            .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
        }
        const limit = Math.min(Math.max(Number(request.query.limit ?? 50), 1), 100);
        const offset = Math.max(Number(request.query.offset ?? 0), 0);
        const status = request.query.status;
        if (status && !["pending", "approved", "rejected", "cancelled", "expired"].includes(status)) {
          return reply.code(400).send({ error: "invalid_status" });
        }
        const result = await pool.query(
          `SELECT id, project_id, request_type, subject_type, subject_id, title,
                  details, status, requested_by_user_id, decided_by_user_id,
                  due_at, decided_at, created_at, updated_at
           FROM approval_requests
           WHERE organization_id = $1 AND ($2::text IS NULL OR status = $2)
             AND (project_id IS NULL OR EXISTS (
               SELECT 1 FROM project_memberships pm
               WHERE pm.project_id = approval_requests.project_id
                 AND pm.organization_id = approval_requests.organization_id
                 AND pm.user_id = $3 AND pm.status = 'active'
             ))
           ORDER BY created_at DESC LIMIT $4 OFFSET $5`,
          [actor.organizationId, status ?? null, actor.userId, limit, offset]
        );
        return { approvals: result.rows, pagination: { limit, offset } };
      }
    );

    app.get<{ Params: { approvalId: string } }>(
      "/v1/approvals/:approvalId",
      async (request, reply) => {
        let actor;
        try {
          actor = await authenticateActor(request, pool, oidc);
          requirePermission(actor, "approval:read");
        } catch (error) {
          const message = error instanceof Error ? error.message : "unauthorized";
          return reply.code(message === "forbidden" ? 403 : 401)
            .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
        }
        const result = await pool.query(
          `SELECT a.*, COALESCE(
             jsonb_agg(jsonb_build_object(
               'id', d.id, 'decision', d.decision, 'comment', d.comment,
               'decidedByUserId', d.decided_by_user_id, 'createdAt', d.created_at
             )) FILTER (WHERE d.id IS NOT NULL), '[]'::jsonb
           ) AS decisions
           FROM approval_requests a
           LEFT JOIN approval_decisions d ON d.approval_request_id = a.id
           WHERE a.id = $1 AND a.organization_id = $2
             AND (a.project_id IS NULL OR EXISTS (
               SELECT 1 FROM project_memberships pm
               WHERE pm.project_id = a.project_id AND pm.organization_id = a.organization_id
                 AND pm.user_id = $3 AND pm.status = 'active'
             ))
           GROUP BY a.id`,
          [request.params.approvalId, actor.organizationId, actor.userId]
        );
        if (!result.rowCount) return reply.code(404).send({ error: "approval_not_found" });
        return { approval: result.rows[0] };
      }
    );

    app.post<{ Params: { approvalId: string }; Body: { comment?: string } }>(
      "/v1/approvals/:approvalId/cancel",
      async (request, reply) => {
        let actor;
        try {
          actor = await authenticateActor(request, pool, oidc);
          requirePermission(actor, "approval:cancel");
        } catch (error) {
          const message = error instanceof Error ? error.message : "unauthorized";
          return reply.code(message === "forbidden" ? 403 : 401)
            .send({ error: message === "forbidden" ? "forbidden" : "unauthorized" });
        }
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const locked = await client.query(
            `SELECT id, project_id, status FROM approval_requests
             WHERE id = $1 AND organization_id = $2
               AND (project_id IS NULL OR EXISTS (
                 SELECT 1 FROM project_memberships pm
                 WHERE pm.project_id = approval_requests.project_id
                   AND pm.organization_id = approval_requests.organization_id
                   AND pm.user_id = $3 AND pm.status = 'active' AND pm.access_level = 'manager'
               ))
             FOR UPDATE`,
            [request.params.approvalId, actor.organizationId, actor.userId]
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
            `UPDATE approval_requests SET status = 'cancelled', updated_at = now()
             WHERE id = $1 RETURNING id, status, updated_at`,
            [current.id]
          );
          await client.query(
            `INSERT INTO approval_decisions
             (approval_request_id, decision, decided_by_user_id, comment)
             VALUES ($1,'cancelled',$2,$3)`,
            [current.id, actor.userId, request.body?.comment?.slice(0, 4000) ?? ""]
          );
          await client.query(
            `UPDATE ai_agent_tasks SET status = 'cancelled', completed_at = now()
             WHERE approval_request_id = $1 AND status = 'awaiting_approval'`,
            [current.id]
          );
          await client.query(
            `INSERT INTO audit_events
             (organization_id, project_id, actor_user_id, action, resource_type, resource_id, outcome, metadata)
             VALUES ($1, $2, $3, 'approval:cancel', 'approval_request', $4, 'success', $5::jsonb)`,
            [actor.organizationId, current.project_id, actor.userId, current.id,
             JSON.stringify({ comment: request.body?.comment?.slice(0, 1000) ?? "" })]
          );
          await client.query("COMMIT");
          return { approval: updated.rows[0] };
        } catch (error) {
          await client.query("ROLLBACK");
          request.log.error(error);
          return reply.code(500).send({ error: "approval_cancel_failed" });
        } finally {
          client.release();
        }
      }
    );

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
             WHERE id = $1 AND organization_id = $2
               AND (project_id IS NULL OR EXISTS (
                 SELECT 1 FROM project_memberships pm
                 WHERE pm.project_id = approval_requests.project_id
                   AND pm.organization_id = approval_requests.organization_id
                   AND pm.user_id = $3 AND pm.status = 'active' AND pm.access_level = 'manager'
               ))
             FOR UPDATE`,
            [request.params.approvalId, actor.organizationId, actor.userId]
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
          if (decision === "approved") {
            await client.query(
              `UPDATE ai_agent_tasks SET status = 'queued'
               WHERE approval_request_id = $1 AND status = 'awaiting_approval'`,
              [current.id]
            );
            await client.query(
              `INSERT INTO ai_agent_task_events (task_id, event_type, outcome, details)
               SELECT id, 'approval_granted', 'success', jsonb_build_object('approvalId', $2::text)
               FROM ai_agent_tasks WHERE approval_request_id = $2`,
              [current.id, current.id]
            );
          } else {
            await client.query(
              `UPDATE ai_agent_tasks SET status = 'cancelled', completed_at = now()
               WHERE approval_request_id = $1 AND status = 'awaiting_approval'`,
              [current.id]
            );
          }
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
