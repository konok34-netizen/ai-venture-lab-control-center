import Fastify, { type FastifyInstance } from "fastify";
import { Pool } from "pg";

export type ReadinessCheck = () => Promise<boolean>;

export function buildApp(readinessCheck: ReadinessCheck = async () => false): FastifyInstance {
  const app = Fastify({ logger: false });

  app.get("/health/live", async () => ({
    status: "alive"
  }));

  app.get("/health/ready", async (_request, reply) => {
    try {
      const ready = await readinessCheck();
      if (!ready) {
        return reply.code(503).send({ status: "not_ready" });
      }
      return { status: "ready" };
    } catch {
      return reply.code(503).send({ status: "not_ready" });
    }
  });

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
