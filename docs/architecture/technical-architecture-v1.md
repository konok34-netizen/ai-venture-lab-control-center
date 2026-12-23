# AI Venture Lab Control Center — Technical Architecture Baseline v1

**Status:** Initial architecture baseline  
**Version:** 1.0  
**Date:** 2026-12-21  
**Scope:** Foundational architecture and security requirements; not a claim that these controls are already implemented.

## 1. Purpose

AI Venture Lab Control Center is a multi-organization operating and governance platform for managing organizations, projects, people, AI agents, approval workflows, documents, and decision history.

The platform must be designed to support a long-lived product roadmap while keeping authorization, tenant isolation, human accountability, and auditability as foundational properties.

## 2. Architectural principles

1. **Deny by default:** every protected operation requires an explicit authorization decision.
2. **Server-side enforcement:** clients, prompts, and UI visibility are never security boundaries.
3. **Tenant isolation:** organization and project scope must be enforced for every read and write.
4. **Least privilege:** users, services, and agents receive only the access required for their current scope.
5. **Human accountability:** consequential actions must identify the responsible human or approved agent and, where required, the human approver.
6. **Traceability:** security-relevant actions and decisions produce auditable events.
7. **Incremental complexity:** prove the security foundation before adding advanced agent memory or vector search.

## 3. Identity and organizational domain

Keep identity, organization membership, roles, and scoped access as separate concepts.

Core entities:

- **User:** authenticated human identity.
- **Organization:** tenant and primary governance boundary.
- **OrganizationMembership:** relationship between a user and an organization, including status such as invited, active, suspended, or revoked.
- **Role:** named set of capabilities. Role definitions must not themselves imply access outside the relevant organization.
- **ScopedMembership:** optional, narrower membership granting access to a project or another explicitly defined scope.
- **Project:** resource owned by an organization.

A user may belong to multiple organizations. Every request must resolve the active organization context and verify membership and resource scope independently. Never trust an organization or role identifier supplied by the client without server-side validation.

## 4. General approval workflow

Approval must be modeled as a general workflow, not only as approval of a decision.

An **ApprovalRequest** should support:

- organization and optional project scope;
- request type and target resource;
- requesting actor (human or AI agent);
- exact requested action and payload or a stable payload hash;
- rationale, supporting evidence, and risk classification;
- status: pending, approved, rejected, cancelled, or expired;
- assigned approver and recorded response;
- creation, expiry, and resolution timestamps.

An approval is not a substitute for authorization. The system must re-check authorization when the action is executed. Approval must be bound to the exact action and payload so that an approved request cannot be reused for a materially different operation.

## 5. AI agent identity and authorization

AI agents must have explicit identities and bounded task scopes. Agent access must be checked by a centralized server-side authorization service.

At minimum, authorization must verify:

1. the initiating human is authenticated;
2. the agent is enabled and authorized for the organization;
3. the task is within the agent's assigned scope;
4. the target resource belongs to the permitted organization/project scope;
5. the requested action is permitted by policy and role grants;
6. any required approval exists, is valid, and matches the exact action.

Use an allowlist of tools and actions. Record the initiating human, agent identity, task identifier, target resource, action, and outcome. Prompt instructions and client-side controls must never be treated as permission enforcement.

## 6. Initial knowledge and records

The first implementation should focus on:

- organization and project documents with metadata, ownership, version history, and access controls;
- decision records with rationale, evidence, status, and links to related approval requests;
- auditable document and decision events.

Defer agent-specific persistent memory, embeddings, and vector search until tenant isolation and document-level authorization have been implemented and tested. Any later search or retrieval layer must apply the same authorization rules before returning content.

## 7. Central authorization model

All protected operations should pass through a shared authorization layer. A conceptual evaluation sequence is:

1. authenticate the actor;
2. resolve organization membership and status;
3. resolve the resource and its organization/project scope;
4. identify the requested action;
5. evaluate role and scoped grants;
6. evaluate ownership and applicable policy constraints;
7. verify any required approval;
8. return an explicit allow or deny result and record the outcome where appropriate.

Enforcement must cover reads, writes, exports, downloads, search/retrieval, background jobs, integrations, and AI-agent tool calls. Do not rely solely on filtering navigation or hiding UI controls.

## 8. Base44 and platform security verification

Do not assume that a platform feature provides a security guarantee until it has been verified in the deployed configuration.

Before relying on Base44 or any other platform boundary, test and document:

- whether server functions enforce authentication and authorization;
- whether database queries are tenant-scoped on the server;
- whether direct API calls can bypass client-side restrictions;
- whether file storage, downloads, and exports enforce resource permissions;
- whether background jobs preserve actor and tenant context;
- whether secrets remain server-side and are unavailable to clients;
- whether audit events are durable and protected from unauthorized alteration.

Until verified, treat these capabilities as unproven. Never place privileged credentials or secrets in client-side code.

## 9. Service boundaries

Initial logical boundaries:

- Identity and membership
- Organization and project management
- Policy and authorization
- Approval workflow
- Documents and decision history
- AI-agent orchestration and tool gateway
- Audit events

These are logical boundaries first; they do not require premature microservice decomposition.

## 10. Audit event minimum

Security-relevant events should include, where applicable:

- event identifier and timestamp;
- organization and project scope;
- actor type and actor identifier;
- initiating human identifier;
- agent and task identifiers;
- action and target resource;
- allow/deny or workflow outcome;
- related approval request identifier;
- correlation/request identifier;
- safe, non-secret metadata.

Never record passwords, access tokens, API keys, or other credentials in audit metadata.

## 11. Delivery roadmap

### Phase 0 — Platform and security proof
Verify authentication, server-side authorization, tenant scoping, storage access, background-job context, secrets handling, and audit durability. Record test evidence and unresolved limitations.

### Phase 1 — Secure organizational core
Implement users, organizations, memberships, roles, scoped memberships, projects, and centralized authorization.

### Phase 2 — Governance workflows
Implement general approval requests, decision records, and audit events.

### Phase 3 — Documents and controlled AI
Add organization/project document management and AI-agent orchestration through the centralized authorization and tool gateway.

### Phase 4 — Scale and intelligence
Only after the controls above are proven, evaluate advanced search, vector retrieval, agent-specific memory, analytics, and broader automation.

## 12. Minimum acceptance tests

- A user in organization A cannot read or modify organization B resources.
- Suspended or revoked memberships cannot access protected resources.
- Project-scoped users cannot access unrelated projects.
- Client-side role or organization changes cannot grant access.
- An agent cannot act outside its assigned organization, project, task, or tool scope.
- An approval cannot authorize a different action or modified payload.
- Search, download, export, and background-job paths enforce the same access rules.
- Security-relevant allow and deny outcomes are auditable without exposing secrets.

## 13. Decisions still requiring implementation-level verification

The following must be selected or verified during implementation:

- frontend and backend architecture;
- database and migration strategy;
- authentication provider and session model;
- Base44 server-side extension and enforcement capabilities;
- deployment and CI/CD model;
- secrets management;
- audit retention and access policy.

## 14. Corporate project naming policy

All current and future projects must use the owner-approved canonical naming format:

`MYNTI NOVA CORP — <PROJECT TYPE> — <PROJECT NAME>`

The type descriptor identifies the project category (for example AI, APP, WEB, SYSTEMS, PLATFORM, R&D, ROBOTICS, DEVICES, CLOUD, or DATA). AI agents and project workflows must use this canonical name in project records, tasks, documents, reports, dashboards, and approvals. Preserve stable project IDs and legacy names as aliases when migrating existing projects.

The full governing policy, examples, AI central-memory instructions, and implementation status are maintained in [MYNTI NOVA CORP — Project Naming Standard 001](mynti-nova-corp-project-naming-standard-001.md). This policy document is a durable knowledge source; it does not claim that runtime persistent agent memory or server-side naming validation is already implemented.

This document is an architecture baseline. It does not assert that any listed control is already implemented or independently verified.
