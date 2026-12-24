# MYNTI AI Agent Governance Design 001

**Status:** Design proposal; not implemented  
**Date:** 2026-12-23

## Goal
Introduce agents only after organization, project, membership and authorization controls have passed verification. Agents are principals with bounded authority, not privileged shortcuts.

## Core records
- Agent: id, organization_id, name, description, owner_user_id, status, policy_version.
- AgentGrant: agent_id, organization_id, optional project_id, allowed_action, resource constraints and validity window.
- AgentTask: task_id, agent_id, initiating_user_id, organization_id, optional project_id, status, risk tier and timestamps.
- ToolInvocation: invocation_id, task_id, tool_name, action, target, request hash, outcome, duration and safe metadata.
- ApprovalRequest: exact action and payload hash, requester, approver, scope, expiry and resolution.
- AgentBudget: limits for cost, tool calls, runtime and concurrency.
- AuditEvent: correlated human, agent, task, action, target, approval and outcome references.

## Authorization decision
For each tool invocation, server-side policy verifies authenticated human and active membership; agent enabled and authorized in the organization; task ownership and context; allowlisted tool/action; target organization/project scope; effective grants; valid unexpired approval bound to the exact request hash; and budget/rate/concurrency limits. Never trust client-supplied role, organization, scope or approval state without authoritative resolution. Re-check immediately before consequential execution.

## Autonomy policy
- Read-only work may run within explicit scopes and budgets.
- Reversible low-impact actions may be enabled after policy and testing.
- Material business changes require human approval.
- High-impact external actions require designated approval and potentially dual control.
- Destructive, financial, legal, identity/security and credential operations are denied by default until separately governed.

## Tool gateway
All tools pass through one server-side gateway that validates schema, policy, scope, approval, rate and budget; attaches correlation IDs; executes allowlisted operations; and records outcomes. Agents cannot call arbitrary URLs, database APIs or privileged functions directly.

## Memory and retrieval
Initially use explicitly authorized organization/project documents and decisions. Retrieval applies the same authorization checks before returning content or snippets. Defer vector search and persistent agent memory until document-level controls and tenant-isolation tests are proven.

## Operations
Provide per-agent pause/disable, per-organization kill switch, task cancellation, budget caps, tool allowlist versioning, policy history, incident review and audit export. Fail closed if authorization, approval or policy dependencies are unavailable.

## Acceptance tests
Agent cannot read another organization; project-scoped agent cannot access another project; disabled agent cannot start/continue; revoked grant blocks later calls; modified payload invalidates approval; agent cannot approve its own request; budget/rate limits block excess calls; audit correlates human/agent/task/target/outcome; retrieval never bypasses source permissions.

## Implementation gate
This design is not authorization to enable agents in MYNTI Next. Complete F1–F4 and relevant F2/F5/F6/F8/F9 work first, then implement the gateway in a separately reviewed phase.