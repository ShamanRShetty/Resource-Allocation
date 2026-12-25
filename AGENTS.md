# ResilienceHub working agreement

Before changing anything, read this file and [docs/PROGRESS.md](docs/PROGRESS.md). Check the working tree and branch. Keep this phased upgrade on `resiliencehub-local-testing`. Never change, push to or merge into main without explicit user direction. Preserve unrelated edits.

- Trace the existing page, API, authorization, persistence, offline replay and tests before adding an implementation. Reuse working behavior. Avoid unnecessary rewrites and unrelated changes.
- Preserve existing data, identifiers, audit history and unsent field records. Maintain backward compatibility where practical. Plan verification and rollback for migrations.
- Never expose secrets or credentials in code, output, fixtures, screenshots or documentation. Redact personal and biometric data. Browser environment variables are public.
- Never run destructive resets or seeds against existing user data. Use isolated disposable test databases for automation. Inspect connection targets and cleanup guards first. Never point tests at a shared application database.
- Deliver a runnable application after each phase. Use real data and explicit loading, empty, stale and error states. No placeholder functionality or hardcoded dashboard values.
- Add appropriate automated tests for new and changed behavior. Run relevant builds, lint and tests. See docs/PROGRESS.md for commands and prerequisites. Check denied access, retries and rollback when applicable.
- Update affected documentation and docs/PROGRESS.md after each phase. Record scope, checks, failures, remaining work and next steps. Report incomplete features and blockers honestly. Distinguish proposed work from shipped behavior.
