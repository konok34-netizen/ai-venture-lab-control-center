# MYNTI Next — F4 Privilege Hierarchy 001

- Date: 2026-12-22
- Status: PREPARED — NOT IMPLEMENTED
- Priority: P1 / Medium
- Dependency: F3 implementation and verification
- Source: Base44 Backend & Data Security Audit 001 supplied by project owner

## Problem

The supplied audit report states that some membership suspension/removal and role-revocation paths check management permission and last-owner protection but do not compare actor authority with target authority. This could allow a manager to modify a member or grant with higher effective privileges. Verify current source before making changes.

## Policy

An actor may not assign, revoke, suspend, remove or modify a role/membership with effective privileges equal to or higher than the actor's own authority, unless an explicitly defined owner-level policy authorizes it.

Do not infer hierarchy from role names alone. Owner/Admin/Member/Viewer labels may be customized. Compare effective permissions or a centrally defined trusted privilege level.

Inspect:
- System role definitions and immutability.
- Custom role behavior.
- Multiple organization-wide and project-scoped grants.
- Whether target effective authority is the union of multiple grants.
- Owner transfer and last-owner rules.
- Self-modification and self-revocation paths.

## Required safeguards

1. Centralize target-authority evaluation in a server-side helper.
2. Resolve actor and target from trusted membership/grant records, not client-supplied role names or permission arrays.
3. Deny self-escalation and unauthorized self-revocation.
4. Prevent lower-privileged actors changing higher-privileged targets.
5. Apply consistently to invitation, role assignment/change, suspension, removal, revocation and ownership transfer paths.
6. Preserve and test last-owner protection, including multiple-owner cases.
7. Keep organization-wide and project-scoped authority separate.
8. Audit successful and denied privileged changes without exposing secrets.
9. Keep break-glass access out of scope unless separately approved.

## Test matrix

Use synthetic users and roles in a non-production organization.

| ID | Scenario | Expected result | Status |
|---|---|---|---|
| F4-T01 | Actor modifies lower-privilege target | Allowed only with required management permission | NOT TESTED |
| F4-T02 | Actor modifies equal-authority peer | Denied unless explicit policy allows | NOT TESTED |
| F4-T03 | Actor modifies higher-privilege target | Denied | NOT TESTED |
| F4-T04 | Actor assigns role above own authority | Denied | NOT TESTED |
| F4-T05 | Actor attempts self-escalation | Denied | NOT TESTED |
| F4-T06 | Actor attempts unauthorized self-removal/revocation | Denied | NOT TESTED |
| F4-T07 | Last active owner is removed or demoted | Denied | NOT TESTED |
| F4-T08 | One of multiple owners is changed by another owner | Allowed only under explicit owner policy | NOT TESTED |
| F4-T09 | Project-scoped manager attempts organization-wide role change | Denied | NOT TESTED |
| F4-T10 | Client tampers with actor/target role fields | Trusted server values used; tampering rejected or ignored | NOT TESTED |

## Required Base44 report

Before implementation, provide exact membership/role functions and their permission checks; effective-authority calculation including multiple grants/custom roles; proposed central helper and call sites; compatibility impact on existing roles; and proposed tests.

Do not implement until the hierarchy and equal-level peer policy are explicit and reviewed.

## Base44 execution prompt

Perform a read-only source inspection for F4. Find every server function that changes membership status, assigns or revokes roles, or changes ownership. Determine how actor and target effective privileges are calculated. Propose a minimal centralized non-escalation check and a complete test matrix. Do not change code, entities, records or configuration.