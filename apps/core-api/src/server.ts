import { Pool } from "pg";
import { buildApp } from "./app.js";
import { createPrivateStorage } from "./documents/private-storage.js";
import { createOidcProviderConfig, type IdentityProvider } from "./authz/provider-config.js";
import type { OidcConfig } from "./authz/oidc.js";

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "0.0.0.0";
const databaseUrl = process.env.DATABASE_URL;
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl, max: 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 5_000 }) : undefined;

function isSecureServiceUrl(value: string | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ||
      (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
  } catch {
    return false;
  }
}

const provider = (process.env.OIDC_PROVIDER ?? "entra") as IdentityProvider;
let oidc: OidcConfig | undefined;
try {
  oidc = provider === "entra" || provider === "auth0"
    ? createOidcProviderConfig(provider, process.env)
    : undefined;
} catch {
  oidc = undefined;
}

const storageEndpoint = process.env.S3_ENDPOINT;
const storageConfig = process.env.S3_BUCKET && process.env.S3_REGION &&
  process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY &&
  (!storageEndpoint || isSecureServiceUrl(storageEndpoint))
  ? {
      bucket: process.env.S3_BUCKET,
      region: process.env.S3_REGION,
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      ...(storageEndpoint ? { endpoint: storageEndpoint } : {}),
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true"
    }
  : undefined;
const storage = storageConfig ? createPrivateStorage(storageConfig) : undefined;
const webOrigin = process.env.WEB_ORIGIN;
const validWebOrigin = webOrigin && isSecureServiceUrl(webOrigin) &&
  (() => { try { return new URL(webOrigin).origin === webOrigin; } catch { return false; } })()
  ? webOrigin
  : undefined;

const requiredMigrations = [
  "001_identity_organizations.sql",
  "002_projects_documents_approvals_audit.sql",
  "003_external_identity.sql",
  "004_ai_agent_governance.sql",
  "005_tenant_integrity_constraints.sql"
];

const app = buildApp(
  async () => {
    if (!pool || !oidc || !storage || !validWebOrigin) return false;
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
  pool && oidc ? { pool, oidc, ...(storage ? { storage } : {}), ...(validWebOrigin ? { webOrigin: validWebOrigin } : {}) } : {}
);

app.addHook("onClose", async () => {
  await pool?.end();
  await storage?.close();
});

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  await app.close();
  process.exit(1);
}
