import type { OidcConfig } from "./oidc.js";
const TENANT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type IdentityProvider = "entra" | "auth0";
export function createOidcProviderConfig(provider: IdentityProvider, env: NodeJS.ProcessEnv): OidcConfig {
  if (provider === "entra") {
    const tenantId = env.ENTRA_TENANT_ID?.trim();
    const audience = env.ENTRA_API_AUDIENCE?.trim();
    if (!tenantId || !TENANT_ID.test(tenantId)) throw new Error("ENTRA_TENANT_ID must be a tenant GUID");
    if (!audience) throw new Error("ENTRA_API_AUDIENCE is required");
    return { issuer: `https://login.microsoftonline.com/${tenantId}/v2.0`, audience, jwksUrl: `https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys` };
  }
  const domain = env.AUTH0_DOMAIN?.trim().toLowerCase();
  const audience = env.AUTH0_API_AUDIENCE?.trim();
  if (!domain || domain.includes("/") || domain.includes("@") || domain.includes(":")) throw new Error("AUTH0_DOMAIN must be a tenant hostname");
  if (!audience) throw new Error("AUTH0_API_AUDIENCE is required");
  return { issuer: `https://${domain}/`, audience, jwksUrl: `https://${domain}/.well-known/jwks.json` };
}
