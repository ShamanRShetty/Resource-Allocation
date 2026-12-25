# ResilienceHub repository audit

Baseline commit f9f6c0c on resiliencehub-local-testing. This is a source review plus [baseline checks](PROGRESS.md), without inspection of deployed infrastructure or user records. See [76 HTTP operations](API_REFERENCE.md), [nine database models](DATABASE_SCHEMA.md) and [prioritized debt](IMPLEMENTATION_ROADMAP.md).

## Runtime and ownership

Three npm manifests and lockfiles cover root orchestration, frontend and backend. Root dependencies overlap the frontend, so parent resolution can hide missing declarations. Skills/ contains design and coding reference packages with their own assets and tooling outside the application runtime. Their nested workflows do not run application CI.

React mounts through frontend/src/main.jsx. App.jsx owns authentication context, online state, sync timer, Navbar, OfflineBanner, browser routes and role redirects. Pages call Axios through utils/api.js and also perform their own mapping, validation and component state updates. Tailwind, index.css and page-level utility classes share presentation. Recharts and MapLibre provide charts and maps. Imports eagerly pull substantial page code into startup.

backend/server.js exports an Express app for tests and connects before listening when run directly. CORS permits a configured origin. JSON and form parsers accept up to 50 MB. Request logging, 11 routers, stats, health, 404 and error handlers share one process. Nine controllers cover auth, beneficiary, aid, donation, donor, ledger, logistics, sync and tracking files. Trace actual wiring before editing. Tracking handlers live in routes/tracking.js. Recovery and priority also implement behavior in routers, as does resource CRUD. Sync imports two controllers and the recovery route. This couples transport objects to domain writes.

Mongoose methods own eligibility, scoring, stock counters, tracker transitions and chain verification. utils/relief.js provides coordinate validation, endpoint error mapping and transaction propagation with async local storage. Nested work can reuse a session. Concurrent ledger number conflicts get bounded retries. Multi-document writes require a replica set. Direct stock administration takes separate paths from donation and allocation transactions.

## Page and feature inventory

Staff includes field workers, NGOs and admins. Managers are NGOs and admins.

| Route and page | Audience | Existing behavior and review notes |
|---|---|---|
| / · Home | Public | Live counts and entry links. Statistics outages need a distinct unavailable state. |
| /login · Login | Public | Sign-in and account access. Signed-in users redirect through dashboard. |
| /track and /track/:trackingId · LiveTracking | Public | ID lookup, map, status timeline, polling and retry. Data freshness depends on staff updates. |
| /dashboard · Dashboard | Staff | Household, aid and inventory overview, sync and admin staff creation. Donors redirect to their portal. |
| /register · Register | Staff | Household intake, address, GPS, camera capture and offline submissions. The route registers beneficiaries, not accounts. |
| /field-worker · FieldWorker | Staff | Alternate intake with needs and queue management. Reconcile payload and validation differences before sharing form logic. |
| /aid-distribution · AidDistribution | Staff | Household and supply lookup, verification, handover and offline queue. Cached stock is provisional. |
| /recovery · Recovery | Staff | Loss reporting, offline capture, suggested programs and manager updates. Referrals are local records. |
| /priority-dashboard · PriorityDashboard | Staff | Priority summaries, urgent cases, map and recalculation. Auto-refresh reads data. Bulk writes require admin. |
| /logistics · Logistics | Managers | Needs matching, stock, routing and Dispatch component. Staff API read access is broader than this page. |
| /duplicate-reviews · DuplicateReviews | Managers | Inspect pending and possible matches and record a decision with justification. |
| /donor-portal · DonorPortal | Donors and admins | Inline delivered-goods entry, impact, donation history and transaction lookup. No payment settlement. |
| /ledger · LedgerExplorer | Staff | Examine events and integrity checks. Public verification is also available through the API. |

Unknown URLs redirect home. The UI is a navigation aid. Server middleware enforces access. User hashes passwords with bcryptjs. Login issues JWTs. App persists auth in localStorage. Axios attaches bearer credentials and handles unauthorized responses. protect verifies the token, reloads the user and rejects disabled accounts. Its cookie branch has no corresponding cookie parser in server.js. roleCheck.authorize tests global roles. Public signup creates donors. Admins provision staff. Donor queries and field recovery have some ownership filters. User.organization is editable text, unsuitable for authorization. No incident membership boundary exists.

## Field operations and failure behavior

1. In production, public/sw.js preloads the shell and hashed assets. It excludes API requests. First load and login require connectivity. Maps and remote services can still fail offline.
2. utils/fieldCache.js retains reduced household and stock lookups per account in localStorage for 24 hours. The documented distribution lookup limit is 500 of each. Open workflows online first. Expiry is checked on read. Names and reservations remain sensitive.
3. utils/indexedDB.js uses ResilienceHubDB version 3, offlineQueue, a device ID, account ownership and operation IDs. Registration, manual aid and loss reports can remain on device. Newly queued households need server IDs before dependent selection. Older ownerless rows require reconciliation.
4. App retries online for signed-in staff on activation and each minute. SyncButton also triggers replay. The client sends one record at a time. syncController checks actor and offlineId, then calls the live write handlers. Acknowledged IDs are removed. Keep failures for review. Device persistence is unencrypted at the application layer.
5. A second device can issue against stale availability. Server eligibility and stock checks remain authoritative. A duplicate acknowledgement identifies a prior write, without comparing full payloads. The collection-wide unique offlineId and owner-specific check differ in scope. No durable supervisor conflict inbox exists.

## Identity, scoring and allocation

beneficiaryController rejects repeated national IDs and exact name/phone matches. utils/dedupe.js considers offline IDs, district name similarity and proximity. Errors can return no candidate. Registration optionally loads face-api.js and canvas weights from models/face-api-models, extracts 128 values and compares Euclidean distance against stored nonduplicate templates in application memory. Invalid supplied captures fail. The normal Beneficiary JSON transform removes biometric fields and reports enrollment. Review other projections separately.

Strong distance below 0.45 triggers pending review. A weaker match below 0.58 can produce possible if no earlier flag. Thresholds are configurable. Pending and duplicate block normal handover. Possible is advisory. Managers clear or confirm with a note. Review is not an automatic merge. Face-enrolled households require verification or a manager override with at least ten characters of justification. Other manual handovers require a reason. No field accuracy, liveness or bias conclusion follows from these checks.

Beneficiary.calculateVulnerabilityScore sums capped components, rounds and caps at 100. Medical severity contributes up to 50, family size, dependents and age 25, damage 40, isolation and access 25, elapsed aid time 30 and critical/high needs 90. No prior aid contributes 25. Elapsed 7/14/21/30 days contributes 10/20/25/30. Low scores below 30 receive a 72-hour estimate, medium 30–59 gets 48, high 60–79 gets 24 and critical 80+ gets 6. These are policy targets. Multiple combinations saturate at 100.

Registration and loss reporting recalculate scores. priority.js uses vulnerabilityService for summaries and updates. jobs/cronScheduler.js is not started by server.js, so elapsed time alone may leave rankings stale. Eligibility separately enforces active status and a seven-day interval across categories. Coordinators must validate this rule before field use.

logisticsController sorts by score then registration date, filters eligibility and review flags, aggregates need quantities and looks up usable stock per type. A manager selects households and equal quantities. Allocation validates need type, availability and existing holds and writes reservations and a ledger event. The system does not optimize across warehouses, vehicles or incidents.

## Inventory through recovery

- Donations create donor-linked Resource records and ledger events. Donor reporting follows completed AidLog lines by resource. Supply-chain queries loop across resources. Measure database round trips at volume.
- Dispatch creates PACKED tracking. Updates advance to IN_TRANSIT then OUT_FOR_DELIVERY or stop as FAILED or CANCELLED. Public tracking rounds positions to two decimals and strips history details. Treat links and cargo as sensitive. Logistics uses browser OSRM Trip while the server route can fall back from Mapbox to sequential estimates. Neither confirms road safety.
- aidController resolves stock lines from the database, consumes stock, releases remaining reservations for that recipient, and optionally completes a matching out-for-delivery shipment. The transaction links household, issue and audit changes. A partial handover can release other holds. Verify this policy with operators. Admin cancellation requires a reason and stock reconciliation.
- Recovery creates Loss and embeds a household loss summary in one transaction, recalculates score and appends a ledger event. Matching compares requested services and district. Program text and recovery progress are recorded manually. Reconcile duplicated loss representations before changing scoring.
- Ledger.js stores sequential hashes, prior links and data hashes. Verification checks consistency within MongoDB. Independent anchoring, physical receipt evidence and coverage of every administrative mutation remain separate concerns.

## UI, accessibility and maintenance

Register and AidDistribution exceed 650 lines each. Form state, transport and device lifecycle are intertwined. Register now pairs labels with inputs and Dashboard announces loading. FieldWorker still separates several labels from controls without htmlFor. DonorPortal relies on placeholders for supply name, quantity, unit and value. AidDistribution still uses gray utility colors alongside the newer theme variables elsewhere. Test accessible names, persistent instructions, keyboard focus after validation, live announcements for queue outcomes, text equivalents for map locations and priority colors, and mobile zoom. Tracking has mobile regression checks. No screen-reader, contrast or complete WCAG assessment was performed.

The routed donor form is inline. src/DonationForm.jsx appears unreferenced and components/DonationForm.jsx is empty. backend/models/index.js is empty. No active route imports the separate trackingController.js. Compare root backend face shards against the runtime model directory before deleting any assets. Review utils/hashChain.js and saveFaceImage.js against active model and registration paths. SyncQueue and admin sync commands describe a superseded workflow. Preserve public compatibility until usage is measured.

## Deployment and configuration

Use separate installs for root, backend and frontend. Vite dev proxies /api from 5173 to 5000. Production requires static frontend/dist hosting with SPA fallback, HTTPS for camera and service worker, an API proxy or configured origin, native canvas support, model assets and transaction-capable MongoDB. Build emits source maps. Decide their publication policy. GET health checks process liveness. Add database readiness and restore drills. No root application CI pipeline or production deployment manifest was found.

| Scope | Configuration read by code |
|---|---|
| Server | MONGO_URI and JWT_SECRET are essential. JWT_EXPIRE, PORT, NODE_ENV and FRONTEND_URL control session and runtime behavior. |
| Optional integrations | MAPBOX_API_KEY, FACE_MATCH_STRONG, FACE_MATCH_WEAK and LOG_LEVEL appear in server code or helpers. Verify active consumers before rollout. |
| Browser | VITE_API_URL defaults to /api. VITE_DEMO, VITE_MAP_STYLE, VITE_MAPTILER_KEY and VITE_OSRM_URL are build-time public settings. Restrict any browser provider key. |
| Test harness | CHROMIUM_PATH selects the browser. FRONTEND_URL also selects the mock test target. |

Example files drift from these consumers. Backend examples mention Redis, upload and sync settings despite fixed parser and replay limits. Frontend examples mention Mapbox while active map pages use MapLibre styles, MapTiler and OSRM. Do not send real coordinates to unapproved providers. Keep demo provisioning separate from live startup.
