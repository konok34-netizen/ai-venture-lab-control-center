# MYNTI Next — Testing Agent Data Isolation Investigation 002

- Date: 2026-12-23
- Status: READ-ONLY INVESTIGATION COMPLETE — NO TESTS RUN
- Scope: Database routing and production-data risk for Testing Agent and service-role server functions
- Source: Base44 investigation report supplied by project owner
- Safety: No Base44 tests, clone, code changes, data changes, permission changes or publication were performed as part of this investigation.

## 1. Executive decision

Do not run a write-capable Testing Agent workflow against the original MYNTI Next app on the current Free plan.

The Base44 investigation did not establish which database is used by TanStack Start server functions that call `context.getBase44().asServiceRole` during a Testing Agent run. Since organization creation uses that path to create an Organization, system Roles, OrganizationMembership, ScopedMembership and AuditLog records, production-data risk remains UNVERIFIED.

The safest proposed test architecture is a separate cloned app with its own empty database. This is a recommendation, not an executed or verified clone. Before testing, verify the clone's RLS settings, server-function code, app visibility, and that all test writes target only the clone.

## 2. Current app facts reported by Base44

- Workspace plan: Free.
- Original app: unpublished.
- Organization creation writes are performed by `createOrganization` using `context.getBase44().asServiceRole`.
- `context.getBase44()` is created from the request in `auth-middleware.js`.
- `requireUser` resolves the caller through `auth.me()`.
- Organization creation writes include Organization, system Role records, OrganizationMembership, ScopedMembership and AuditLog.
- No clone was created and no tests were run.

These are findings from the supplied Base44 report, not independent source-code execution by this document.

## 3. Database routing assessment

| Operation | Reported database | Evidence | Confidence | Production risk |
|---|---|---|---|---|
| Testing Agent client entity reads/writes | Testing Agent test data | Platform docs reportedly state agent runs use test data and live data is not changed | Documented for agent's own run; selection mechanism not described | Low per docs |
| Server functions using `asServiceRole` | UNVERIFIED | Docs do not specify Testing Agent routing for TanStack Start server functions; `asServiceRole` is documented as bypassing entity access rules and field-level security | UNVERIFIED | UNVERIFIED; could be production |
| Organization creation | UNVERIFIED | Uses `asServiceRole` | UNVERIFIED | UNVERIFIED |
| OrganizationMembership creation | UNVERIFIED | Uses `asServiceRole` | UNVERIFIED | UNVERIFIED |
| ScopedMembership creation | UNVERIFIED | Uses `asServiceRole` | UNVERIFIED | UNVERIFIED |
| AuditLog creation | UNVERIFIED | Written through service-role-backed audit helper | UNVERIFIED | UNVERIFIED |

## 4. Important qualifications

1. Platform documentation reportedly covers preview, testing-link, published-app and workflow execution contexts, but does not explicitly identify the database used by TanStack Start server functions during Testing Agent runs.
2. The documented `asServiceRole` behavior is an authorization bypass. It does not establish whether the client is routed to test data or production data.
3. The report identifies an apparent documentation gap: separate Test Data is a Builder+ feature, while Testing Agent documentation says test runs use test data on all plans. The relationship between the Testing Agent's data store and service-role server-function calls remains undocumented.
4. Cloning reportedly creates a separate app with its own empty database. Whether all RLS settings are copied and whether the clone has any plan-specific limitations must be checked before use.

## 5. Safe clone verification gate

A clone is only a candidate isolated environment. Do not start write-capable tests until all checks below pass:

| ID | Check | Required evidence | Status |
|---|---|---|---|
| CL-01 | Clone exists as a distinct app | Distinct app identity/URL | NOT TESTED |
| CL-02 | Clone has a separate empty database | Base44 confirmation and read-only record inventory | NOT TESTED |
| CL-03 | Clone RLS settings match intended configuration | Read-back of 28 RLS values; all false | NOT TESTED |
| CL-04 | Server-function source matches reviewed original | File/function comparison | NOT TESTED |
| CL-05 | Clone has no production secrets or external integrations that could affect production | Settings/secrets/integration review | NOT TESTED |
| CL-06 | Clone writes are confined to clone database | Authoritative platform evidence or safe isolated probe | NOT TESTED |
| CL-07 | Clone visibility and access are restricted to intended testers | Settings review | NOT TESTED |

If any check is inconclusive, stop and mark the corresponding test NOT TESTED.

## 6. Proposed clone test sequence

After the clone verification gate is satisfied:

1. Run a read-only inventory of the clone's entities, users, records, RLS rules, functions and integrations.
2. Compare all seven entity RLS blocks with the original's intended configuration.
3. Confirm the test identity is an ordinary app user, not an owner/admin/collaborator.
4. Confirm the clone's database is isolated and empty.
5. Run positive application workflow tests using synthetic data.
6. Run direct entity API denial tests against the clone only, where safe and supported.
7. Record PASS, FAIL or NOT TESTED with sanitized evidence.
8. Re-check the original app's record counts and configuration; they must remain unchanged.

Do not infer original-app live RLS enforcement from clone tests. Clone tests validate the clone's behavior and provide supporting evidence about copied code/configuration only.

## 7. Current F1 status

- RLS configuration: CONFIG VERIFIED by prior Base44 read-back (28 of 28 values false).
- Server-function preservation: CODE INSPECTED by prior Base44 report.
- Ordinary-user workflows on original app: NOT TESTED.
- Authenticated direct entity RLS enforcement on original app: NOT TESTED.
- Anonymous RLS enforcement: NOT TESTED; unpublished-app gate prevents reaching RLS.
- Testing Agent service-role database routing: UNVERIFIED.
- Clone-based verification: NOT STARTED.

**F1 remains PARTIALLY VERIFIED.** Do not mark F1 closed based on this investigation.

## 8. Next action

When Base44 credits are available, create a separate clone only after confirming the clone operation and its scope. Then perform the read-only clone verification gate in Section 5. Do not run Testing Agent organization creation until the clone's database isolation and service-role write destination are confirmed.

No Base44 changes or tests are claimed by this document.
