# MYNTI Next Security Work Backlog 001

**Status:** Planning backlog; no Base44 code changes made by this document  
**Date:** 2026-12-23

## Evidence labels
- CONFIG VERIFIED: configuration was read back.
- CODE INSPECTED: source was reviewed, not executed.
- LIVE TESTED: a test ran against the stated environment and identity.
- NOT TESTED: no valid test evidence exists.
- UNVERIFIED: platform behavior is undocumented or not demonstrated.

F1 remains PARTIALLY VERIFIED. All seven entity RLS configurations were reported as read/create/update/delete false (28 false values), but previous anonymous probes hit the unpublished-app gate and no ordinary authenticated user session was available. Server functions use asServiceRole; Testing Agent routing for those writes remains undocumented. Do not run write-capable tests on the original Free-plan app until a safe isolated environment is proven.

## Ordered backlog
| Order | Finding | Priority | Required outcome | Safe next action |
|---|---|---|---|---|
| 1 | F1 RLS/platform boundary | High | Authenticated direct denial and server workflow behavior demonstrated in isolated clone | Clone, inspect RLS, verify empty DB/no secrets, then controlled tests |
| 2 | F3 suspended organization | Medium | All ordinary org operations deny while suspended; explicit reactivation path | Read-only inspect all organization guards |
| 3 | F4 privilege hierarchy | Medium | Actor cannot grant/assign/modify equal or higher authority except explicit owner policy | Map every role/membership mutation |
| 4 | F2 denied/error audit | Medium | Denied and unexpected errors recorded safely without recursion or secret leakage | Inspect central error and audit paths |
| 5 | F9 mutation/audit semantics | Medium | Define atomicity/outbox or failure semantics; GET routes do not mutate | Inspect write ordering and invite-claim flow |
| 6 | F5 privileged User reads | Low/Medium | Minimize service-role User reads and returned fields | Inspect team query and membership lookup |
| 7 | F6 metadata permission | Low/Medium | Role/project metadata follows least privilege | Map metadata endpoints |
| 8 | F8 project-scope consistency | Low/Medium | Every operation consistently evaluates project scope | Map UI and server permission checks |
| 9 | F7 approval lifecycle | Low | Typed allowlisted actions and exact payload binding; no executor without separate review | Keep record-only; inspect schema/lifecycle |
| 10 | F10 data lifecycle | Low | Consistent revocation/deletion, no dangling references, robust invitation errors | Read-only map lifecycle functions |

## F1 clone safety gate
1. Create a separate Base44 clone of MYNTI Next.
2. Verify distinct app identity and empty database.
3. Read back all seven entity RLS blocks; confirm all four operations remain false.
4. Confirm no secrets, integrations, webhooks or production credentials.
5. Prove service-role writes in the test path target the clone database. This remains undocumented; if not proven, do not run write tests.
6. Use synthetic identities and synthetic records only.
7. Capture actual HTTP responses, actor/app identity and before/after counts.
8. Do not publish original or clone as part of testing.

## Definition of done
For each finding, one at a time: read-only inventory; minimal proposed diff with exact files/functions; impact and regression risks; human review; approved implementation in clone first; read-back diff and static checks; positive/negative live tests; evidence report. Only then consider applying to MYNTI Next.

## Safeguards
Keep original MYNTI untouched. Do not publish. Do not weaken authorization. Do not use real customer data or credentials. Do not enable approval execution under F7. Do not claim F1 closed from configuration alone or audit storage immutable against service-role/platform actors. Base44 credit limit currently blocks further Base44 operations; this document is offline planning only.