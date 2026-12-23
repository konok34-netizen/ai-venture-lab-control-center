import { createRemoteJWKSet, jwtVerify } from "jose";
import type { FastifyRequest } from "fastify";
import type { Pool } from "pg";

export type AuthenticatedActor = {
  userId: string;
  organizationId: string;
  permissions: string[];
};

export type OidcConfig = {
  issuer: string;
  audience: string;
  jwksUrl: string;
};

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function getJwks(url: string) {
  let keys = jwksCache.get(url);
  if (!keys) {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" &&
        !(parsed.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname))) {
      throw new Error("invalid_jwks_url");
    }
    keys = createRemoteJWKSet(parsed, { timeoutDuration: 5_000, cooldownDuration: 30_000 });
    jwksCache.set(url, keys);
  }
  return keys;
}

export async function authenticateActor(
  request: FastifyRequest,
  pool: Pool,
  config: OidcConfig
): Promise<AuthenticatedActor> {
  const authorization = request.headers.authorization;
  const token = authorization?.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : undefined;
  const organizationId = request.headers["x-organization-id"];

  if (!token || token.length > 16_384 || typeof organizationId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organizationId)) {
    throw new Error("unauthorized");
  }

  let subject: string;
  try {
    const issuer = new URL(config.issuer);
    if (issuer.protocol !== "https:" &&
        !(issuer.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(issuer.hostname))) {
      throw new Error("invalid_issuer");
    }
    if (!config.audience.trim()) throw new Error("invalid_audience");
    const verified = await jwtVerify(token, getJwks(config.jwksUrl), {
      issuer: config.issuer,
      audience: config.audience,
      algorithms: ["RS256", "RS384", "RS512", "ES256", "ES384"]
    });
    if (typeof verified.payload.sub !== "string" || !verified.payload.sub ||
        verified.payload.sub.length > 255) {
      throw new Error("missing_subject");
    }
    subject = verified.payload.sub;
  } catch {
    throw new Error("unauthorized");
  }

  const result = await pool.query<{
    user_id: string;
    permissions: string[];
  }>(
    `SELECT u.id AS user_id, r.permissions
     FROM users u
     JOIN organization_memberships m
       ON m.user_id = u.id AND m.status = 'active'
     JOIN organizations o
       ON o.id = m.organization_id AND o.status = 'active'
     JOIN roles r
       ON r.id = m.role_id
      AND (r.immutable_system_role = true OR r.organization_id = m.organization_id)
     WHERE u.external_subject = $1
       AND u.status = 'active'
       AND m.organization_id = $2
     LIMIT 1`,
    [subject, organizationId]
  );

  const membership = result.rows[0];
  if (!membership) throw new Error("forbidden");

  return {
    userId: membership.user_id,
    organizationId,
    permissions: membership.permissions
  };
}

export function requirePermission(actor: AuthenticatedActor, permission: string): void {
  if (!actor.permissions.includes(permission)) {
    throw new Error("forbidden");
  }
}
