# ResilienceHub repository audit

Phase 4 on resiliencehub-local-testing, following the Phase 0 audit of f9f6c0c. This is a source review plus [baseline checks](PROGRESS.md), without inspection of deployed infrastructure or user records. See [HTTP operations](API_REFERENCE.md), [database models](DATABASE_SCHEMA.md) and [prioritized debt](IMPLEMENTATION_ROADMAP.md).

## Phase 3 response workspace

The Operations page at /operations uses scoped React Query keys and an explicit disaster and organization selector. The operations router checks JWT identity, current membership, role and parent status. Each write runs in a transaction. Parent revision increments serialize writes against closure, suspension and membership changes. Shared parents may become a contention point. The scoped module uses separate collections, adapting the Beneficiary and Resource schemas. Existing routes, background tasks and offline replay still target the original global datasets. The original inventory below describes that legacy path.

## Runtime and ownership

Three npm manifests and lockfiles cover root orchestration, frontend and backend. Root dependencies overlap the frontend, so parent resolution can hide missing declarations. Skills/ contains design and coding reference packages with their own assets and tooling outside the application runtime. Their nested workflows do not run application CI.

React mounts through frontend/src/main.jsx. App.jsx composes providers, layout and routing. The typed app/router/routes.ts registry defines lazy pages, access and navigation labels. Route boundaries handle render failures. Express remains responsible for enforcing permissions. AuthProvider synchronizes session changes across tabs, clears query data on account changes and triggers eligible sync on reconnect and every minute online.

Under frontend/src, features/ contains authentication, households, distribution, inventory, allocation, logistics, donations, recovery, analytics and audit. Keep page composition in PascalCase components and orchestration in use-prefixed hooks. Use relative imports inside a feature and @/ for shared source imports. services/api.js owns HTTP configuration and session headers. Home and Dashboard use TanStack Query. Household and donation forms use React Hook Form and Zod. components/ groups UI states, layouts, forms and charts. TypeScript covers selected shared components, routes and session types alongside JS. Tailwind, Recharts and MapLibre remain in use.

### Interface and navigation

AppLayout selects the public header or the authenticated Navbar. The latter renders a collapsible rail or modal mobile drawer using the same role-filtered routes. The disaster and organization controls select a membership through the response query parameter on /dashboard and /operations. The server still authorizes operations. Legacy reports and field records keep their existing data scope. The notification drawer reports device connectivity, pending sync and membership loading errors.

frontend/src/design.css owns theme tokens, shared control styling and responsive rules. Inter and the public illustration ship as local assets. Kit.jsx wraps Radix Dialog for modal and drawer behavior and provides shared form, table and metric controls. Feedback.jsx handles confirmations and live notifications. Use the helpers in components/ui/feed_back.js for asynchronous confirmation and transient messages. Theme and rail preferences persist separately from authentication.

The backend biometric utility loads the face runtime and models on first use. Concurrent callers share initialization and a failed load can retry.

### Backend after Phase 1

One Node.js 24 process serves Express 4 and one Mongoose connection. The structure below is relative to backend/src. Start with npm --prefix backend start or use npm --prefix backend run dev for nodemon. The root backend/server.js remains a compatibility entry point for direct execution, the browser walkthrough and the demo.

- server/index.js loads dotenv, validates configuration through config/environment.cts, connects MongoDB and binds the listener. Missing or malformed settings stop startup with field names only. Node strips TypeScript types at runtime. npm --prefix backend run typecheck checks the TypeScript portion. Most code remains CommonJS JavaScript.
- app/index.js exposes createApp() without binding a port or connecting to a database. Tests and the demo supply their own connections. It installs request IDs, CORS, 50 MB body parsers, feature routers, stats and operational probes, then a 404 and the shared Express error handler.
- A route applies authentication and role guards. A controller binds a service to shared/middleware/endpoint.js, which passes body, query, params and authenticated user as plain input and translates the result to the existing HTTP status. Exceptions go to shared/errors. Sync calls the same services without an Express request or response.
- Feature validators use Zod and shared/validation for selected commands and queries. Unknown optional fields survive for compatibility. Domain checks, model validators and eligibility rules remain in force. Validation coverage is incremental.
- shared/database/relief.js retains transactionAsyncLocalStorage, nested transaction reuse and bounded retries for concurrent ledger block numbers. Database writes still need a replica set. No collection, index or schema migration was introduced. Legacy model paths resolve to the same Mongoose constructors.
- shared/utilities/logger.js emits JSON request summaries with the request ID, method, route template, duration and status. Request bodies, query strings, authorization headers and raw exceptions are excluded. Face model assets stay at backend/models/face-api-models. workers/cronScheduler.js remains opt-in.

| Feature directory | HTTP surface under /api | Ownership |
|---|---|---|
| auth | auth | User, credential lookup, profiles, staff provisioning and activation |
| households | beneficiaries | Beneficiary registration, duplicate detection, verification, review and archive |
| inventory | logistics/inventory and logistics/resources | Resource, stock intake, issue and reversal within distribution transactions |
| allocation | logistics/match, logistics/allocate and priority | Matching, reservations, release, score refresh, summaries and map queries |
| distribution | aid | AidLog, verification, handover, linked dispatch completion and cancellation |
| logistics | logistics/route and tracking | Routing, DeliveryTracking, public projections and transitions |
| donations | donations and donor | Donor-attributed intake, impact and verification |
| recovery | recovery | Loss, RecoveryProgram, incident reports, matching and progress |
| sync | sync | Owner-scoped receipt queries, replay and legacy SyncQueue compatibility |
| audit | ledger | Ledger, chain and block verification, search and initialization |

The logistics router applies staff guards before mounting inventory and allocation subrouters. Preserve that order. Legacy route, controller, middleware and utility exports remain for existing imports. The historical unmounted trackingController is outside the active request path. New work should import feature services directly. Some services still query other features' models and use input envelopes shaped like HTTP requests. Further extraction should follow tests for each workflow.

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

Unknown URLs redirect home. Authentication uses short-lived bearer tokens stored in sessionStorage. The server reloads the active user and session version on protected calls. The account page is /account, the administrator directory is /access and code redemption is /redeem. The Operations selector uses server-issued membership permissions. The legacy role guards still apply to eligible legacy accounts. See the [permission matrix and migration procedure](SECURITY.md). User.organization remains descriptive text.

The legacy queue retains original owners and sends explicit legacy scope. New camp and warehouse creates can be queued in an already loaded response. Scoped replay requires an exact membership, account and response match. Its receipt shares a transaction with the record. Only lookup data is cleared on logout. Unsent operations remain on the device.

## Field operations and failure behavior

1. In production, dist/sw.js (generated by Vite from src/offline/sw.template) preloads the shell and hashed assets. It excludes API requests. First load and login require connectivity. Maps and remote services can still fail offline.
2. offline/fieldCache.js retains reduced household and stock lookups per account in localStorage for 24 hours. The documented distribution lookup limit is 500 of each. Open workflows online first. Expiry is checked on read. Names and reservations remain sensitive.
3. offline/indexedDB.js uses ResilienceHubDB version 3, offlineQueue, a device ID, account ownership and operation IDs. Registration, manual aid and loss reports can remain on device. Newly queued households need server IDs before dependent selection. Older ownerless rows require reconciliation.
4. App retries online for signed-in staff on activation and each minute. SyncButton also triggers replay. The client sends one record at a time. sync.service.js uses sync.repository.js to check actor and offlineId, then calls the registration, distribution or recovery service. Acknowledged IDs are removed. Keep failures for review. Device persistence is unencrypted at the application layer.
5. A second device can issue against stale availability. Server eligibility and stock checks remain authoritative. A duplicate acknowledgement identifies a prior write, without comparing full payloads. The collection-wide unique offlineId and owner-specific check differ in scope. No durable supervisor conflict inbox exists.

## Identity, scoring and allocation

beneficiary.service.js rejects repeated national IDs and exact name/phone matches. households/dedupe.js considers offline IDs, district name similarity and proximity. Errors can return no candidate. Registration optionally loads face-api.js and canvas weights from models/face-api-models, extracts 128 values and compares Euclidean distance against stored nonduplicate templates in application memory. Invalid supplied captures fail. The normal Beneficiary JSON transform removes biometric fields and reports enrollment. Review other projections separately.

Strong distance below 0.45 triggers pending review. A weaker match below 0.58 can produce possible if no earlier flag. Thresholds are configurable. Pending and duplicate block normal handover. Possible is advisory. Managers clear or confirm with a note. Review is not an automatic merge. Face-enrolled households require verification or a manager override with at least ten characters of justification. Other manual handovers require a reason. No field accuracy, liveness or bias conclusion follows from these checks.

Beneficiary.calculateVulnerabilityScore sums capped components, rounds and caps at 100. Medical severity contributes up to 50, family size, dependents and age 25, damage 40, isolation and access 25, elapsed aid time 30 and critical/high needs 90. No prior aid contributes 25. Elapsed 7/14/21/30 days contributes 10/20/25/30. Low scores below 30 receive a 72-hour estimate, medium 30–59 gets 48, high 60–79 gets 24 and critical 80+ gets 6. These are policy targets. Multiple combinations saturate at 100.

Registration and loss reporting recalculate scores. priority.service.js uses vulnerabilityService for summaries and updates. workers/cronScheduler.js is not started by server.js, so elapsed time alone may leave rankings stale. Eligibility separately enforces active status and a seven-day interval across categories. Coordinators must validate this rule before field use.

allocation.service.js sorts by score then registration date, filters eligibility and review flags, aggregates need quantities and looks up usable stock per type. A manager selects households and equal quantities. Allocation validates need type, availability and existing holds and writes reservations and a ledger event. The system does not optimize across warehouses, vehicles or incidents.

## Inventory through recovery

- Donations create donor-linked Resource records and ledger events. Donor reporting follows completed AidLog lines by resource. Supply-chain queries loop across resources. Measure database round trips at volume.
- Dispatch creates PACKED tracking. Updates advance to IN_TRANSIT then OUT_FOR_DELIVERY or stop as FAILED or CANCELLED. Public tracking rounds positions to two decimals and strips history details. Treat links and cargo as sensitive. Logistics uses browser OSRM Trip while the server route can fall back from Mapbox to sequential estimates. Neither confirms road safety.
- aid.service.js resolves stock lines from the database, consumes stock, releases remaining reservations for that recipient, and optionally completes a matching out-for-delivery shipment. The transaction links household, issue and audit changes. A partial handover can release other holds. Verify this policy with operators. Admin cancellation requires a reason and stock reconciliation.
- Recovery creates Loss and embeds a household loss summary in one transaction, recalculates score and appends a ledger event. Matching compares requested services and district. Program text and recovery progress are recorded manually. Reconcile duplicated loss representations before changing scoring.
- Ledger.model.js stores sequential hashes, prior links and data hashes. Verification checks consistency within MongoDB. Independent anchoring, physical receipt evidence and coverage of every administrative mutation remain separate concerns.

## UI, accessibility and maintenance

Register and AidDistribution exceed 650 lines each. Form state, transport and device lifecycle are intertwined. Register now pairs labels with inputs and Dashboard announces loading. FieldWorker still separates several labels from controls without htmlFor. DonorPortal relies on placeholders for supply name, quantity, unit and value. AidDistribution still uses gray utility colors alongside the newer theme variables elsewhere. Test accessible names, persistent instructions, keyboard focus after validation, live announcements for queue outcomes, text equivalents for map locations and priority colors, and mobile zoom. Tracking has mobile regression checks. No screen-reader, contrast or complete WCAG assessment was performed.

features/donations/DonationForm.jsx is the single routed form. Phase 2 removed the unused and empty copies. backend/models/index.js is empty. No active route imports the separate trackingController.js. Compare root backend face shards against the runtime model directory before deleting any assets. Review utils/hashChain.js and saveFaceImage.js against active model and registration paths. SyncQueue and admin sync commands describe a superseded workflow. Preserve public compatibility until usage is measured.

## Deployment and configuration

Use separate installs for root, backend and frontend. Vite dev proxies /api from 5173 to 5000. Production requires static frontend/dist hosting with SPA fallback, HTTPS for camera and service worker, an API proxy or configured origin, native canvas support, model assets and transaction-capable MongoDB. Build emits source maps. Decide their publication policy. GET health checks process liveness. GET ready checks database writability and topology. Restore drills remain outstanding. No root application CI pipeline or production deployment manifest was found.

| Scope | Configuration read by code |
|---|---|
| Server | MONGO_URI and JWT_SECRET are essential. MFA_KEY enables administrator enrollment. PORT, NODE_ENV and FRONTEND_URL configure runtime behavior. |
| Optional integrations | MAPBOX_API_KEY is optional. FACE_MATCH_STRONG and FACE_MATCH_WEAK default to 0.45 and 0.58. Strong must be positive and lower than weak. |
| Browser | VITE_API_URL defaults to /api. VITE_DEMO, VITE_MAP_STYLE, VITE_MAPTILER_KEY and VITE_OSRM_URL are build-time public settings. Restrict any browser provider key. |
| Test harness | CHROMIUM_PATH selects the browser. FRONTEND_URL also selects the mock test target. |

Example files drift from these consumers. Backend examples mention Redis, upload and sync settings despite fixed parser and replay limits. Frontend examples mention Mapbox while active map pages use MapLibre styles, MapTiler and OSRM. Do not send real coordinates to unapproved providers. Keep demo provisioning separate from live startup.


## Phase 6 reporting

The analytics feature loads membership contexts, picks an authorized response and requests only the permitted summary and current detail page. Donors use a separate personal projection. The dashboard module applies permissions after bearer authentication and builds both count and record queries from the same MongoDB match stages. Response events are distinct from legacy global transactions. Field registration reuses the scoped create and receipt flow. See [dashboard semantics](DASHBOARDS.md).
