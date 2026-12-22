# MYNTI Next — F4 Privilege Hierarchy Remediation 001

- Date: 2026-12-22
- Status: Prepared; not implemented
- Priority: P1 / Medium
- Dependency: F3 design and implementation review

## 1. Finding

The supplied backend audit report states that some membership suspension/removal and role-revocation paths check management permission and last-owner protection but do not compare the actor's effective authority with the target's effective authority.

This finding is based on the supplied report and requires source-level confirmation before changes.

## 2. Security objective

A user must not be able to grant, modify, suspend, remove or revoke an equal- or higher-privilege identity beyond the user's explicitly authorized administrative scope.

Last-owner protection is necessary but is not a complete privilege hierarchy.

## 3. Policy decisions required before implementation

Do not infer a hierarchy solely from display labels. Inspect actual role definitions and effective permissions first.

Define:
- Whether Owner is a protected highest-privilege role.
- Whether Admin can manage other Admins.
- Whether role assignment is limited to roles at or below the actor's authority.
- Whether scoped grants can exceed the actor's own effective scope.
- Whether an explicit break-glass operator exists; if none exists, do not invent one.
- How multiple roles and scoped memberships combine.
- Whether self-change is allowed for non-privileged attributes, and prohibited for privilege-bearing fields.

Default rule: deny when the actor's authority cannot be reliably compared with the target's effective authority.

## 4. Required enforcement points

Review and apply consistently to:
- Member invitation and activation
- Membership role assignment
- Membership suspension and removal
- ScopedMembership creation, modification and revocation
- Role creation and permission changes (if supported)
- Owner transfer and last-owner protection

All checks must be server-side. UI controls are not an authorization boundary.

## 5. Test matrix

| Scenario | Expected |
|---|---|
| Owner manages lower-privilege member | Allowed only if existing policy grants it |
| Admin manages Member | Allowed only within explicitly defined scope |
| Admin attempts to modify Owner | Denied |
| Member attempts to assign Admin/Owner | Denied |
| Actor assigns a role more privileged than their own | Denied |
| Actor expands a grant beyond their own scope | Denied |
| Actor removes the last active Owner | Denied |
| Actor modifies own privilege-bearing membership fields | Denied |
| Peer-level privilege change | Denied by default unless explicit policy authorizes it |

Use synthetic identities and test organizations. Never alter the real owner's access during testing.

## 6. Acceptance criteria

F4 is closed only when:
- The role/permission hierarchy is explicitly documented.
- All privilege-bearing server functions enforce it.
- Client input cannot bypass it.
- Tests cover lower, peer and higher privilege targets, scoped grants and last-owner behavior.
- All unresolved edge cases are recorded.

## 7. Base44 execution prompt

> Perform a source-level review of MYNTI Next membership and role-management server functions. Do not change anything yet. Map each function that can invite, activate, assign, change, suspend, remove or revoke a member, role or scoped grant. For each, report the actor permission check, target effective privilege check, organization/project scope check, self-change protection and last-owner protection. Propose a minimal consistent non-escalation policy based on actual role definitions. Do not assume role names imply hierarchy. Do not modify code or data. Return exact file/function references and a test matrix. 

## 8. Status

Prepared only. No F4 code changes have been performed.
