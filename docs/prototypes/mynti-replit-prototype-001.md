# MYNTI Replit Prototype 001

**Status:** Build specification and Replit Agent prompt; prototype not yet created  
**Date:** 2026-12-23

## Objective
Build a responsive MYNTI enterprise workspace prototype with synthetic demo data while Base44 credits are unavailable. This is a UI/product prototype only, not a production backend or security evidence.

## Stack and safety
React + TypeScript + Vite; Tailwind CSS or equivalent; Lucide icons; local in-memory mock data only. No auth, production database, secrets, external integrations, real user data or connection to MYNTI Next. Show a persistent “DEMO — synthetic data only” indicator. Local approval/run buttons must explicitly state that no real action was executed.

## Screens
1. Overview: organization summary, projects, pending approvals, recent activity.
2. Projects: searchable list, status, owner, progress and detail drawer.
3. Team & Access: synthetic members, roles and scoped access labels.
4. Approvals: pending/approved/rejected filters and local-only decision interactions.
5. Documents: synthetic document list with type, owner, scope and date.
6. Decisions: decision records, rationale and status.
7. AI Agents: agent registry, status, assigned scope, allowed tools and mock run history.
8. Audit & Activity: synthetic event timeline, visibly marked demo data.
9. Settings: local organization profile and demo preferences.

## Replit Agent prompt
Build a polished responsive web app called MYNTI Workspace using React, TypeScript and Vite. Inspect the starter repository first. This is a front-end product prototype with synthetic in-memory data only, not production software.

Create a premium enterprise SaaS interface: dark navy/charcoal base, restrained cyan/teal accent, crisp typography, subtle borders, accessible contrast, spacious grid, compact tables and responsive layout. Use Lucide icons. Add a persistent “DEMO · SYNTHETIC DATA” badge.

Create a left sidebar with Overview, Projects, Team & Access, Approvals, Documents, Decisions, AI Agents, Audit & Activity and Settings. Add a top bar with a “MYNTI Demo” workspace selector, local search, notification icon and demo profile.

Implement all nine screens with realistic fictional data. Overview should show KPI cards, project health, pending approvals and recent activity. Projects should support local search/filter and a detail drawer. Team should show fictional members, roles and scoped-access labels. Approvals should show requester, scope, action, rationale and payload summary; Approve/Reject only update local demo state and display “Demo action only — no real action executed”. Documents and Decisions should have useful searchable lists and detail views. AI Agents should show owner, scope, allowlisted tools and mock runs; any Run Demo interaction only appends a local mock record. Audit & Activity must clearly label all events as synthetic and must not claim immutable storage. Settings edits only local demo state.

Use reusable typed components and a small mock-data module. Implement working navigation, local search, filters, tabs, drawers and modal forms. Include empty states and responsive behavior. Keep code modular. No external APIs, auth, database, environment secrets or real integrations. Add README run instructions. Run the build and available checks, fix errors, and report only checks actually run. Do not claim security controls are implemented.