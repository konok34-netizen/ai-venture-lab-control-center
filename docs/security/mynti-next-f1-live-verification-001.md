# MYNTI Next — F1 Live Verification 001

- Date: 2026-12-22
- Status: Prepared; execution pending Base44 credits
- Related: F1 Remediation 001 change report supplied by project owner
- Scope: Live verification only; no changes authorized

## 1. Purpose

Verify that the seven entity RLS configurations deny direct entity API access while existing server-function workflows continue to operate.

The supplied Base44 change report states that all four RLS operations are now false on:
- Organization
- OrganizationMembership
- Role
- ScopedMembership
- Project
- ApprovalRequest
- AuditLog

The report confirms configuration read-back and code inspection. It explicitly states that live signed-in-user tests were not performed. This document does not upgrade those results to live PASS.

## 2. Preconditions and safety

- Use an authorized ordinary test account in the MYNTI Next preview.
- Do not use real customer data.
- Do not create, update or delete real business records.
- Do not change RLS to make a failing test pass.
- Do not publish the app as part of this verification.
- Never paste credentials, tokens or secrets into GitHub or chat.
- If the platform cannot safely issue a non-persistent write-denial test, mark it NOT TESTED rather than attempting a real mutation.

## 3. Positive workflow tests

For each item, record PASS, FAIL or NOT TESTED and attach sanitized evidence.

| ID | Workflow | Expected result | Status |
|---|---|---|---|
| F1-L01 | Sign in and load dashboard | Organization context loads | NOT TESTED |
| F1-L02 | Open Team | Team data loads | NOT TESTED |
| F1-L03 | Open Projects | Project listing loads | NOT TESTED |
| F1-L04 | Open Approvals | Approval listing loads | NOT TESTED |
| F1-L05 | Open Audit Logs | Audit listing loads | NOT TESTED |

These workflows should continue through authorized server functions, not direct browser entity access.

## 4. Negative direct-API tests

Test each entity using an authenticated app-user session. Do not rely solely on UI hiding.

| Entity | Direct read | Create | Update | Delete |
|---|---|---|---|---|
| Organization | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| OrganizationMembership | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| Role | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| ScopedMembership | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| Project | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| ApprovalRequest | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| AuditLog | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |

Expected: reads return no records or are denied; writes are denied. Use safe, non-persistent requests where supported. If safe write testing is unavailable, mark NOT TESTED.

## 5. Evidence recording

For every test record:
- Test ID and date/time
- Identity class (ordinary app user; never include email if not needed)
- Preview/environment identifier
- Exact operation attempted
- Expected and actual result
- Sanitized error/status code
- Screenshot or log evidence with personal data and tokens removed

Do not mark PASS based on configuration inspection alone.

## 6. Acceptance criteria

F1 live verification can be accepted only when:
1. All five positive workflows pass.
2. Direct read access is denied for all seven entities.
3. Direct write operations are denied for all seven entities, or explicitly marked NOT TESTED with a documented safe-testing limitation.
4. No RLS weakening or unrelated change was needed.
5. Any failures are triaged before proceeding.

## 7. Remaining F1 trust boundary

Even if all tests pass, this does not establish immutability against Base44 app owners, collaborators, service-role code or Base44 staff. The service role bypasses RLS. External append-only audit storage remains a separate architecture decision if protection against privileged operators is required.
