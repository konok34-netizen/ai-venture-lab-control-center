import { Pool } from "pg";
import { buildApp } from "./app.js";
import { createPrivateStorage } from "./documents/private-storage.js";

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "0.0.0.0";
const databaseUrl = process.env.DATABASE_URL;
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : undefined;
const oidcIssuer = process.env.OIDC_ISSUER;
const oidcAudience = process.env.OIDC_AUDIENCE;
const oidcJwksUrl = process.env.OIDC_JWKS_URL;

const oidc = oidcIssuer && oidcAudience && oidcJwksUrl
  ? { issuer: oidcIssuer, audience: oidcAudience, jwksUrl: oidcJwksUrl }
  : undefined;

const storageConfig = process.env.S3_BUCKET && process.env.S3_REGION &&
  process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
  ? {
      bucket: process.env.S3_BUCKET,
      region: process.env.S3_REGION,
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT } : {}),
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true"
    }
  : undefined;
const storage = storageConfig ? createPrivateStorage(storageConfig) : undefined;

const requiredMigrations = [
  "001_identity_organizations.sql",
  "002_projects_documents_approvals_audit.sql",
  "003_external_identity.sql",
  "004_ai_agent_governance.sql"
];

const app = buildApp(
  async () => {
    // A reachable database alone is not enough: without OIDC the protected
    // routes are not registered, and without the schema the API cannot serve.
    if (!pool || !oidc) return false;
    try {
      const result = await pool.query<{ applied: string[] }>(
        "SELECT array_agg(name ORDER BY name) AS applied FROM schema_migrations WHERE name = ANY($1::text[])",
        [requiredMigrations]
      );
      const applied = result.rows[0]?.applied ?? [];
      return requiredMigrations.every(name => applied.includes(name));
    } catch {
      return false;
    }
  },
  pool && oidc ? { pool, oidc, ...(storage ? { storage } : {}), ...(process.env.WEB_ORIGIN ? { webOrigin: process.env.WEB_ORIGIN } : {}) } : {}
);

if (pool || storage) {
  app.addHook("onClose", async () => {
    await pool?.end();
    await storage?.close();
  });
}

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  await app.close();
  process.exit(1);
}
