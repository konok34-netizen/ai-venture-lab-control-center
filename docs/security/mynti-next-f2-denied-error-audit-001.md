# MYNTI Next — F2 Denied and Error Audit Coverage 001

- Date: 2026-12-22
- Status: PREPARED — NOT IMPLEMENTED
- Priority: P1 / Medium
- Dependency: F3 and F4 authorization behavior stabilized
- Source: Base44 Backend & Data Security Audit 001 supplied by project owner

## Problem

The supplied audit report states that a denial-audit helper exists but has no callers, authorization denials are not written to AuditLog, and unexpected errors are not consistently recorded. It also reports that mutation and audit writes are not atomic. UI filters for Success, Denied and Error do not prove all three outcomes are actually stored.

## Required event model

Record security-relevant events with:
- organization_id only when derived from trusted server context;
- actor_user_id / actor_type from trusted authentication context;
- action and resource type/id where known;
- outcome: success, denied or error;
- server-generated timestamp;
- correlation/request identifier where supported;
- minimal, redacted metadata.

Never store tokens, cookies, passwords, API keys, raw request headers, secrets, or unnecessary personal/customer data. Avoid arbitrary full payloads.

For denials before organization context is established, write a global/system event only if schema and privacy policy explicitly support it. Never infer organization context from untrusted client input.

## Required implementation behavior

1. Use a centralized audit helper for denied and unexpected error outcomes.
2. Record denied authorization attempts without converting a denial into success.
3. Audit-write failure must not mask or alter the original authorization denial.
4. Prevent recursive audit failures if AuditLog writing itself fails.
5. Record unexpected errors with a safe category/code, not stack traces or secrets in user-visible responses.
6. Preserve successful privileged-event audit behavior.
7. Define whether expected validation errors are audited; avoid flooding logs with harmless malformed requests.
8. If transactions are unavailable, document mutation/audit non-atomicity and consider an idempotent outbox only if supported and proportionate.
9. Do not claim tamper-proof storage; service-role and trusted platform operators remain outside the RLS boundary.

## Test matrix

| ID | Scenario | Expected result | Status |
|---|---|---|---|
| F2-T01 | Successful privileged operation | One success event with trusted actor/org context | NOT TESTED |
| F2-T02 | Authenticated user denied by permission check | Denied event written | NOT TESTED |
| F2-T03 | User without org membership requests org resource | Denied event without trusting supplied org ID | NOT TESTED |
| F2-T04 | Invalid resource ID / not found | Defined policy followed; no data leakage | NOT TESTED |
| F2-T05 | Unexpected server error | Safe error event recorded where context is available | NOT TESTED |
| F2-T06 | Audit write fails during denial | Original denial remains denial; no recursion or secret leak | NOT TESTED |
| F2-T07 | Metadata redaction | No tokens, credentials or sensitive payloads stored | NOT TESTED |
| F2-T08 | Repeated denied requests | Bounded useful logging; no uncontrolled log amplification | NOT TESTED |

## Required Base44 report

Before implementation, inspect recordAudit and auditDenied; all authorization throw/deny paths; error boundaries and server-function wrappers; AuditLog schema and metadata limits; and transaction/outbox support.

Return a proposed minimal diff, call-site inventory and test plan. Do not modify code until the proposal is reviewed.

## Base44 execution prompt

Perform a read-only inspection for F2. Find every authorization denial and unexpected error path in server functions. Determine why auditDenied is unused and propose a centralized, non-recursive, privacy-safe implementation. Include a call-site matrix and tests for success, denied, error and audit-write failure. Do not change any code, entity, record or configuration.