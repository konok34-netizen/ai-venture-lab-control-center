# Development authorization and safety boundaries

The project owner has authorized the development workflow to proceed without per-step approval, including implementation, code changes on the development branch, isolated database migrations, CI runs, integration/security/end-to-end tests, and periodic progress summaries.

Exact owner instruction (Finnish):
> SAAT JA ANNAN LUVAN SUORITTAA TAI HOITAA KAIKKI TULEVAT TYÖVAIHEET/TYÖTEHTÄVÄT TAI TESTIAJOT MITÄ ON TULOSSA. ILMAN ETTÄ ILMOITAT TAI PYYDÄT LUPAA MINULTA.

Operational interpretation:
- Continue routine engineering and test work without asking for approval after each task.
- Keep work on the development branch and use isolated disposable/test databases for migrations and tests.
- Do not apply migrations to production, deploy to production, expose or rotate secrets, delete production data, or modify the separate MYNTI Next/Base44 application without separate explicit authorization.
- Do not merge a pull request or change production infrastructure as an assumed consequence of development authorization.
- Report progress periodically, not after every individual commit.
- Treat this file as project operating guidance; it does not grant GitHub Copilot, GitHub AI, or any other external service permissions beyond the account's existing repository permissions.
