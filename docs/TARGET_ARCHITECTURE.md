# Proposed architecture

Keep one Express deployment, one transaction-capable MongoDB cluster and one React application. Introduce feature boundaries incrementally, starting with one tested operation. Preserve existing URLs, CommonJS server modules and collection names during extraction. Phase 1 implemented the server and app split, ten backend feature directories, shared middleware, typed startup configuration and service-based replay. See [current architecture](CURRENT_ARCHITECTURE.md) for shipped behavior. Phase 2 introduced ten frontend features, shared providers, lazy routes and offline asset caching. The remaining boundaries, schema extensions and rollout safeguards below are targets. In particular, direct cross-feature model access remains in several services. Phase 3 scopes the new Operations module. Extending that scope through existing workflows, the outbox and a new sync protocol remains future work.

## Module boundaries

Use backend/src/modules/<feature>/ with routes, validation, application services, policies, repositories, models and tests as needed. The composition root wires routes, database sessions, scheduling and providers. Use frontend/src/features/<feature>/ for pages, API clients, forms, hooks, queue adapters and tests. Keep routing and providers in app/ and accessible controls, session transport and storage primitives in components/, services/ and offline/. Leave compatibility exports at old paths until callers migrate.

| Owner | Data and responsibilities | Consumers |
|---|---|---|
| Identity and access | Accounts, organizations, memberships, permissions and revocation | Every protected operation |
| Incidents | Disaster lifecycle, operating areas, participating organizations and assignments | Field intake, dashboards, reporting |
| Households | Restricted identity, enrollment per incident, consent and review decisions | Recovery, scoring and handover |
| Recovery | Cases, program catalog and referral history | Household assessment and scoring |
| Prioritization | Versioned scoring rules, inputs, explanations and recalculation | Allocation and maps |
| Inventory and donations | Warehouses, lots, stock movements, holds and donor attribution | Matching, distribution and reporting |
| Distribution and logistics | Approved allocations, dispatch, tracking and verified handover | Field operations and donor summaries |
| Sync and audit | Replay receipts, conflicts, immutable event payloads and verification | Online and offline command handlers |
| Geospatial reporting | Authorized location projections, aggregates and provider adapters | Maps, routes and operational dashboards |

Call module services through explicit inputs and results. No module should import another router or mutate another module's model directly. Distribution coordinates inventory, household eligibility, tracking and ledger writes within one transaction. Store an outbox record in that transaction for optional post-commit work such as notifications. Retry workers by event ID. Keep external calls outside transactions.

## Permission and data model

Introduce Organization, Disaster, Participation and Membership with effective dates and scoped permissions. A disaster can involve multiple organizations. An account can hold different assignments across them. Derive the actor from the verified session, validate the selected organization and incident against active assignments and enforce action plus resource scope on the server. Apply the same scope to lookups, aggregations, spatial queries, jobs and replay. Restrict cross-organization sharing to explicit grants. Keep platform administration separate from operational access. Audit exceptional access.

Retain existing Beneficiary IDs. Add incident enrollment for changing needs, eligibility and score history. Separate restricted identifying data from operational summaries. Scope stock by owner and warehouse, and earmark quantities for incidents explicitly. Use incident-specific cases, reservations and deliveries. Preserve donor attribution across transfers. Add stable program references alongside historical names. Never infer access from a profile string or silently assign unclassified legacy data. Keep the global ledger ordering initially and authorize read projections separately.

## Offline-first execution

1. Provision an authorized field dataset with scope, revision, expiry and last successful refresh. Minimize sensitive fields. Use managed device controls and a reviewed key recovery and retention policy before persisting sensitive captures.
2. Atomically save a local operation and provisional view. Include actor, organization, disaster, device, operation ID, payload version, base revision and dependency IDs. Migrate old queue rows in place without dropping the old store. Require review for ambiguous ownership.
3. Replay dependencies first on reconnection. Resolve provisional household IDs to server IDs. Recheck authorization, eligibility and inventory at commit. A unique scoped receipt and business writes share a transaction. Identical retries return the stored result. Changed content under one ID produces a conflict.
4. Surface pending, syncing, accepted, rejected and supervisor-review states. Apply bounded backoff for transport failures. Never silently overwrite quantities or discard failed records. Retain receipts across lost acknowledgements and device restarts. Restrict review to authorized staff.
5. Use incremental updates and tombstones with a scoped cursor. Stop replay on account changes. Handle revoked access without exposing prior users' local data or losing unsent work.

## Geospatial monitoring and intelligent allocation

Store validated GeoJSON points and incident polygons with spherical indexes. Filter by authorized incident and viewport before returning clusters or detail. Show source, precision, last observation time and connectivity. Provide a searchable list with equivalent actions and coarse public views. Use approved routing adapters, bounded timeouts and clearly identified estimates. A stale or unavailable route cannot certify road access.

Begin with deterministic recommendations in shadow mode. Snapshot demand, current score components, time waiting, reservations, expiring lots, capacity, access constraints and travel estimates. Exclude ineligible cases and unusable stock first. Allocate by approved urgency and unmet need, then waiting time and stable ID. Prefer earlier usable expiry and feasible travel for equivalent supply. Show shortages, exclusions, policy version and tradeoffs. Compare with operator choices and measure unmet demand, waiting times and geographic disparities. Require human approval or a documented override. Revalidate versions and balances before reservation. Never let a recommendation directly confirm delivery.

## Operational safeguards

Use schema-validated configuration, least-privilege credentials, TLS, request limits, session expiry, redacted diagnostics and role-specific response projections. Provide a non-biometric path, explicit consent, deletion procedures and appeal. Monitor queue age, conflicts, low stock, scoring freshness, routing failures and ledger consistency without personal data in metrics. Schedule jobs with leases and resumable checkpoints. Keep independent backups and verification checkpoints, test recovery, and distinguish liveness from dependency readiness. Release by feature flag with a tested fallback.
