import { describe, expect, it } from "vitest";
import { createOidcProviderConfig } from "./provider-config.js";
const tenant = "11111111-2222-4333-8444-555555555555";
describe("OIDC provider configuration", () => {
  it("builds tenant-specific Entra issuer and JWKS endpoints", () => expect(createOidcProviderConfig("entra", { ENTRA_TENANT_ID: tenant, ENTRA_API_AUDIENCE: "api://mynti-core" })).toEqual({ issuer: `https://login.microsoftonline.com/${tenant}/v2.0`, audience: "api://mynti-core", jwksUrl: `https://login.microsoftonline.com/${tenant}/discovery/v2.0/keys` }));
  it("rejects malformed Entra tenant ids", () => expect(() => createOidcProviderConfig("entra", { ENTRA_TENANT_ID: "common", ENTRA_API_AUDIENCE: "api://mynti-core" })).toThrow());
  it("requires Entra API audience", () => expect(() => createOidcProviderConfig("entra", { ENTRA_TENANT_ID: tenant })).toThrow());
  it("builds Auth0 fallback endpoints", () => expect(createOidcProviderConfig("auth0", { AUTH0_DOMAIN: "example.eu.auth0.com", AUTH0_API_AUDIENCE: "https://api.mynti.example" })).toEqual({ issuer: "https://example.eu.auth0.com/", audience: "https://api.mynti.example", jwksUrl: "https://example.eu.auth0.com/.well-known/jwks.json" }));
});
