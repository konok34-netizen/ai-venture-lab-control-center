# ADR-002: Hybrid Platform Strategy

- **Status:** Accepted
- **Date:** 2026-12-22
- **Decision owner:** MYNTI project
- **Scope:** Product and technical platform strategy

## Context

MYNTI has an existing Base44-based application. The long-term direction is an AI-centric, open enterprise management platform for organizations of different sizes. Replacing the current application immediately would create avoidable delivery and migration risk, while relying on the current platform indefinitely could constrain future technical independence.

The platform architecture direction is a hybrid model: begin with a modular application architecture and extract independently deployable services only when justified by concrete requirements.

## Decision

Adopt a hybrid platform strategy:

1. Continue using and incrementally improving the existing Base44 application as the current product surface while its capabilities and security controls are verified.
2. Develop an independent MYNTI technical core alongside it, using documented interfaces and explicit security boundaries.
3. Do not assume Base44 capabilities or security properties; verify authentication, server-side authorization, tenant isolation, data access, storage, background execution, secrets handling, and auditability.
4. Keep the independent core modular. Prefer a modular monolith initially; extract services only when scale, isolation, reliability, team ownership, or integration requirements justify the additional operational complexity.
5. Define migration as a controlled, evidence-based process. Do not perform a full cutover until required functionality, data migration, authorization, audit, operational readiness, and rollback have been tested and accepted.
6. Avoid unnecessary duplication: identify which capabilities remain in Base44 temporarily, which belong in the independent core, and the interface and migration plan between them.

## Engineering priorities

Security, scalability, and delivery speed are balanced. Security is a release gate, not a trade-off. The implementation must follow least privilege, deny-by-default authorization, tenant isolation, auditable operations, and incremental delivery.

## Consequences

### Benefits

- Preserves the ability to improve the current product while building long-term technical independence.
- Reduces the risk of a premature rewrite.
- Enables gradual migration and validation.
- Keeps early architecture simpler than a full microservices design.

### Costs and risks

- Two environments may need to be maintained during the transition.
- Data ownership, synchronization, identity, and authorization boundaries must be explicit.
- Poorly defined interfaces could create tight coupling or duplicated business logic.
- The independent core requires its own testing, deployment, monitoring, and security practices.

## Initial implementation sequence

1. Inventory the current Base44 application, data model, integrations, authentication, and server-side controls.
2. Define target domain boundaries, identity and organization model, authorization contract, and audit events.
3. Establish the independent core repository structure, build/test baseline, and deployment approach.
4. Implement and test the secure organizational foundation.
5. Integrate one bounded use case with the existing application.
6. Evaluate migration readiness using documented acceptance criteria before moving additional capabilities.

## Non-goals

- No immediate replacement or shutdown of the Base44 application.
- No immediate commitment to microservices.
- No assumption that the independent core is production-ready before security and operational verification.
- No migration of all data or workflows without a tested plan and rollback path.

## Review triggers

Revisit this decision if Base44 security or extensibility verification fails, the cost of operating both environments becomes material, a concrete scale or reliability requirement justifies service extraction, or the migration risk profile changes.
