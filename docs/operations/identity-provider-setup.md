# Microsoft Entra ID OIDC setup

## Primary provider

Register a single-tenant app in Microsoft Entra ID. Expose an API application ID URI and configure an API scope. The API audience must match the access-token `aud` claim. Configure the API to receive v2 access tokens. Use the tenant-specific issuer; do not use `common` for a single-tenant deployment.

Railway API variables:
- `OIDC_PROVIDER=entra`
- `ENTRA_TENANT_ID=<directory-tenant-guid>`
- `ENTRA_API_AUDIENCE=<API-application-ID-URI-or-app-ID>`

Derived issuer: `https://login.microsoftonline.com/<tenant-id>/v2.0`
Derived JWKS: `https://login.microsoftonline.com/<tenant-id>/discovery/v2.0/keys`

Use MSAL in the browser with Authorization Code Flow + PKCE, exact redirect URI registration, and least-privilege API scopes. The API validates the bearer access token, issuer, audience, expiry and asymmetric signature. Do not send an ID token to the API. Map a stable tenant-specific identity claim to `users.external_subject`; do not use mutable email as the identity key.

## Auth0 fallback

Only use this if a real Entra tenant cannot pass discovery, token-validation and browser/API sign-in tests. Set `OIDC_PROVIDER=auth0`, `AUTH0_DOMAIN=<tenant-domain>`, and `AUTH0_API_AUDIENCE=<API-audience>`. Issuer and JWKS are derived from the Auth0 domain.

## Validation boundary

Repository tests validate deterministic issuer/JWKS construction and reject malformed configuration. A live identity test still requires an actual Entra tenant, app registration, API audience, test user and signed access token. No production tenant values or secrets are committed.
