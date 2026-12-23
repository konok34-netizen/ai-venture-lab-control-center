# MYNTI Core Control Center

A dependency-free browser dashboard for the independent MYNTI Core API.

## Run locally

Serve this directory over HTTP (for example `python3 -m http.server 4173 --directory apps/control-center`) and open the local address in a browser. Configure API base URL, organization UUID and a short-lived OIDC access token in the connection panel. The token is held only in page memory and is not written to localStorage or sessionStorage.

The API must be reachable from the browser and allow the dashboard origin through CORS. Authenticate through the configured OIDC provider outside this preview; this UI intentionally does not collect passwords or implement an identity provider login flow.

## Features

- Project and pending-approval overview
- Approvals list with approve/reject actions
- Agent creation, activation and disable controls
- Agent task creation with policy-enforced approval for restricted actions
- Private document upload, listing and short-lived download links

## Required permissions

The signed-in user needs the relevant organization role permissions: project:read, approval:read, approval:decide, agent:read, agent:manage, agent:task:create, agent:task:read, document:create and document:read. API routes enforce permissions and active project membership independently of the UI.

## Limitations

This is an operational development UI, not a production-hardened admin console. It has no built-in OIDC login, role editor, pagination controls, upload malware scanning, or task worker/agent runtime. The API is the security boundary; hiding UI elements is not an authorization control.
