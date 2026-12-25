# Migration sequence and technical debt

Phase 0 documents the existing system. Later phases are recommendations. Keep each change independently releasable on resiliencehub-local-testing. Read the [baseline](PROGRESS.md) and [target](TARGET_ARCHITECTURE.md) before selecting a slice.

## Prioritized debt

P0 blocks use with real relief data or shared deployments. P1 concerns operational correctness and maintainability. P2 concerns scale and cleanup. These are engineering priorities, not measured incident severities.

| Priority | Evidence and consequence | First action and acceptance criterion |
|---|---|---|
| P0 | App.jsx stores bearer auth locally. indexedDB.js can hold sensitive submissions. Registration logs names and match distances. | Define retention and consent, remove identifying diagnostics, protect sessions and device data. Test shared-device sign-out and recovery without losing pending work. |
| P0 | Global roles and editable organization text cannot isolate incidents. Public tracking includes approximate positions and items. | Approve a role, scope and field matrix. Verify denied cross-organization reads, writes, aggregates and replay, and minimal public responses. |
| P0 | Seven-day exclusion spans all aid categories. Possible matches can proceed. Face comparison lacks field validation. | Obtain policy approval, review and appeal procedures and an accessible manual path. Validate bias and error rates with consent before operational reliance. |
| P0 | Direct resource edits spread request fields in routes/logistics.js and bypass the reservation service. Disconnected workers can promise the same stock. | Allowlist metadata, centralize movements and prove concurrent handovers, cancellations and lost acknowledgements reconcile exactly once. |
| P1 | Two committed browser checks stop on changed text. No root application CI. | Restore semantic assertions and run isolated CI on every change. Keep downstream inventory assertions. |
| P1 | syncController omits losses in status. Admin pending/retry handlers return static compatibility responses. | Expose meaningful device state, distinguish conflicts and retries, and test three record types across restarts and revoked access. |
| P1 | matchSupplies ignores priority. Scheduler is disconnected. Capped scores can tie. | Define filter semantics, test score boundaries with a controlled clock and report stale rankings. |
| P1 | Server request limits are broad, some handlers expose raw error text and configuration examples drift. Health is process-only. | Validate configuration at startup, cap requests by operation, standardize safe errors, add readiness and test restores. |
| P1 | FieldWorker and Register duplicate intake. Inconsistent labels, notices and routing providers complicate field work. | Share validated inputs and provider contracts. Check keyboard, screen reader, zoom, weak connectivity and accurate fallback messages. |
| P2 | Linear face matching, per-resource donor queries, whole-chain verification and large eager bundles can scale poorly. | Measure realistic synthetic datasets, bound queries, benchmark route loading and preserve offline shell coverage after code splitting. |
| P2 | Legacy controllers, duplicate assets, unused form files and overlapping manifests obscure dependencies. | Trace imports and runtime paths, compare asset checksums and verify clean installs and enrollment before removal. |

## Delivery plan

1. **Make the baseline reproducible.** Pin supported runtimes, exercise all three installs and add CI with Chromium and disposable replica-set databases. Repair selector drift, separate map-provider mocks from integration checks and add authorization and response-shape tests. Pass all existing checks without skipping assertions.
2. **Protect current flows and extract a first module.** Address P0 logging, consent, stock-edit and session risks before pilots. Move recovery reporting behind one service shared by direct and queued writes. Preserve routes and error semantics. Prove transaction rollback leaves no extra loss, score change or audit event. Retain the old adapter during comparison.
3. **Introduce organizations and incidents.** Add nullable scope references, memberships and explicit grants. Dry-run a resumable backfill against an isolated restored copy. Compare counts by scope, references, reservations, event order and unmatched rows. Require review of ambiguous ownership. Shadow-check policies before enabling mandatory scope. Never fall back to global reads on denial.
4. **Upgrade offline operations.** Accept both payload versions before releasing an additive IndexedDB migration. Exercise interrupted upgrades, ownerless rows, account switches, duplicate ID with changed payload, lost responses, stale stock and dependent records. Require one committed outcome per accepted operation. Keep the old upload adapter until older clients drain.
5. **Unify stock and fulfillment.** Move donations, stock changes, reservations, releases, tracking and handover into coordinated services. Reconcile movements against balances and completed logs. Test simultaneous releases, partial collection, expiry, failed dispatch and cancellation. Enable by warehouse after comparison. Never replay physical issues to roll back software.
6. **Deliver spatial monitoring.** Add incident boundaries, authorized viewport queries, cluster summaries and accessible list views. Test coordinate order, zero coordinates, missing GPS, stale data, provider failure, public precision and response times under load. Retain current lists when maps fail.
7. **Evaluate intelligent allocation.** Version scoring rules, schedule refreshes and compare explained suggestions with historical or synthetic scenarios. Check thresholds, ties, scarcity, exclusion rates, fairness, override audit and infeasible routes. Keep manual allocation available. Require operational sign-off before recommendations affect reservations.
8. **Pilot and retire legacy paths.** Complete accessible page consolidation, bundle and offline performance checks, recovery drills, retention enforcement, monitoring and support instructions. Verify a limited pilot, measure old-client usage and remove compatibility paths only after documented exit criteria.

## Release and rollback discipline

Before data changes, take an authorized backup and prove restore in isolation. Expand schemas first, deploy compatible readers, then writers, then backfill in checkpointed batches. Compare old and new projections and index plans before enforcing constraints. Monitor conflicts, queue age, stock differences, authorization denials and errors during rollout. On divergence, pause writes for the affected scope, disable the new path and reconcile accepted operations. Preserve receipts, audit history and unsent work. Do not reset data or rewrite old blocks. Record evidence and outstanding decisions in PROGRESS.md at every gate.
