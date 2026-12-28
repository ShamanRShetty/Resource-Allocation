# ResilienceHub progress

## Phase 7 · household management

Built on user commit 43bdb79 on `resiliencehub-local-testing`. Read [Household management](HOUSEHOLDS.md) before testing or extending this workflow.

- Dashboard registration now supports emergency and detailed intake, validated steps, response-bound IndexedDB drafts, resume, review, duplicate warnings and offline replay. The server writes the household, roster, assessment, score and response events transactionally. Legacy beneficiary data remains in place.
- Added filtered search, profile links, member and support edits, supervisor review, activity and aid histories, rotating opaque QR cards, printing, download, camera and file scanning. Reused scoring and biometric utilities. Face capture requires consent. An unsuccessful scoped check requests manual review and does not block emergency aid.
- Added i18next and an English registry catalog. Regional catalogs are discovered from frontend/src/locales. Existing pages have not been fully translated.
- Verified server replay, scope denial, duplicate detection, edits, member changes, manual review, QR rotation and audit integrity. The disposable local browser walkthrough covers all eight roles, offline draft resume and sync, online detailed registration, QR upload and a synthetic camera stream. Legacy camera workflows and the 17-route production walkthrough passed. The Docker replica initially exhausted file descriptors. After restarting with a higher running limit, all 19 backend tests passed. Use the 8192 soft limit from scripts/mongo.sh for local test containers.
- Physical camera, printer and live biometric accuracy remain unverified. Fresh application startup, card issuance, search and profile edits need connectivity. Test accounts under the temporary Vite sandbox must synchronize before restarting. The scoped roster and history limits are documented in the household guide.

## Test database startup follow-up

The standalone frontend checks backend dependencies up front, detects local MongoDB executables including Windows Community Server installations, and allows 20 minutes for first login. Download verification stays enabled when an intermediary omits Content-Length. The login form distinguishes package, runtime, download and filesystem failures.

Verified a fresh Linux MongoDB 7.0.24 download and replica startup, frontend lint and build, and both tests in `node --test test/sandbox.test.mjs` from frontend. Windows detection was tested with temporary directory fixtures. The original Windows failure could not be identified from the generic message. If it persists, capture the new error and Node version.

## Local role testing from the frontend

Frontend `npm run dev` now presents all eight test roles on /login, with a credentials switch. The first click starts a temporary loopback MongoDB replica set and a separate demo API in Vite. The binary download requires internet access on first use. Restarting Vite resets the sample workspace. Use `npm run dev:api` for regular sign-in only.

Verified frontend lint, production build and credentials-only production login. From frontend, `node ../backend/test/roles.cjs --local` passed in Linux Chromium with an existing local MongoDB binary, covering all eight dashboards, three screen widths, keyboard login, accessibility scans, foreign origin denial and offline field replay. Windows and initial binary download still need native verification.

## Windows frontend startup

Run `npm run dev` separately in backend and frontend for regular login. Frontend starts Vite directly without Bash, WSL or Docker and proxies /api to localhost port 5000. The root demo still uses Bash and Docker via frontend `dev:demo`. Verified the committed npm scripts and Vite proxy configuration. Runtime testing remains pending because the cloud executor was unavailable.

## Phase 6 follow-up · local role picker

The local sign-in page now opens directly on eight role buttons with icons and responsibility summaries. Use **Sign in with email instead** for credentials and **Back to test roles** to return. Regular builds keep the credentials form. The development browser test checked layouts at 375, 768 and 1440 pixels, the form switch and keyboard login for every role. Frontend lint and production build passed.

## Phase 6 follow-up · development sign-in

- Root `npm run dev` and frontend `npm run dev:demo` now start Vite with hot reload and the loopback-only role API. Select a role at http://127.0.0.1:5173/login. Use the dedicated local demo database with synthetic data only. Bash and running Docker are required.
- Frontend `npm run dev:api` remains an alias for `npm run dev`. Backend development and deployed login keep their existing authentication. See [dashboard access](DASHBOARDS.md).
- Passed `npm run test:dev` for all eight roles in isolated Chromium sessions, including offline registration and replay. Frontend lint and the production build passed.

## Phase 6 · role dashboards and local access

Based on user commit 4aba129 on `resiliencehub-local-testing`. Read [role dashboards and sign-in](DASHBOARDS.md) for setup, the calculation catalog and operational limits.

- All eight account types can enter Dashboard. Staff select a membership and donors see personal contributions. Preserved the original overview for unassigned legacy users. Repaired imports after the feedback helper rename and consolidated duplicate exports.
- Added scoped summaries and paged records, household registration and replay, local QR photo decoding, stock issuance, incident and duplicate reports, approval and shipment workflows, volunteer assignment and completion, verification and a per-response event chain. No existing collections were reset. No production account or password was changed.
- The loopback demo offers eight role buttons. Its test harness uses a separate build, a randomly named local test database and synthetic identities.
- Passed 19 backend tests, production build, frontend lint and typecheck, workflow and tracking scripts, the 17-route production walkthrough with both theme scans, and all eight role sign-ins at three widths with desktop axe checks. The role walkthrough confirms offline household save, sync and drill-down. The donor redirect assertion now follows Dashboard to Donor portal. Vite still reports the large map bundle and outdated browser data.
- Remaining work includes searchable options beyond 100 records, a field-device QR camera check and linkage between legacy and response-specific histories. The response ledger covers dashboard events only. Verify inventory reservations and delivery evidence separately from shipment reports. No automated scan certifies accessibility.

## Phase 5 · responsive operations interface

Branch `resiliencehub-local-testing`. Updated the existing React application without changing production endpoints, database schemas, queue formats or biometric matching rules.

- Reworked public landing, tracking and sign-in, authenticated navigation, registration, assessments, distribution, stock controls, dashboards, logistics, donations, recovery and ledger views. Account, access, operations and review pages share the responsive shell and theme. Tables scroll within their container where needed.
- Added local Inter, light and dark tokens, role-aware navigation, breadcrumbs, connection and pending sync feedback, accessible confirmations, toasts, skeletons, chart legends and searchable paginated access records.
- Selecting a disaster opens Operations. Organization choices follow authorized memberships. Legacy pages retain their original API scope. Notifications show local status and errors only. There is no server notification inbox.
- To repeat the Chromium checks with isolated synthetic records, run `CHECK_LAYOUTS=1 LAYOUT_DIR=/tmp/resilience-layouts npm run test:browser` from the repository root. Omit LAYOUT_DIR to skip images. Layouts checks page overflow at 375, 768 and 1440 pixels, tests keyboard dismissal of the mobile drawer and runs axe WCAG checks in both themes at desktop width.
- Passed frontend build, lint, TypeScript, workflow and tracking tests, 18 backend tests and the production Chromium walkthrough. All 17 routes passed the 51 viewport checks and 34 theme scans. Vite still warns about the large maps bundle and outdated browser data.
- Automated checks cannot establish WCAG 2.2 AA conformance. Test screen readers, physical cameras, real field devices, live map tiles and slow networks before rollout.

## Phase 4 · identity, membership permissions and session security

Branch `resiliencehub-local-testing`, based on 8b02c2f. Read [SECURITY.md](SECURITY.md) before rollout. It covers all eight roles, aliases, initial grants, deployment settings, shared devices and rollback. No production data or existing accounts were migrated. Previous tokens require a fresh login.

- Added server-side permission checks, role-aware response navigation, account settings, activation and suspension, administrator invitations and reset codes, encrypted optional TOTP, password policy, rate limiting and separate security events.
- Replaced persistent browser credentials with 15-minute tab sessions and database revocation. Restricted quick login to the explicit loopback demo. Legacy unsent records retain their original owner. New scoped camp and warehouse creates use a separate IndexedDB queue. Replay verifies owner, membership and scope inside a transaction, including retries after a lost acknowledgement.
- Passed frontend lint, frontend and backend typechecks, npm test (18/18), production build, npm run test:browser and both frontend Playwright scripts. Coverage includes expiration, logout, suspended accounts, role escalation, isolation, wrong-owner replay, changed retry data, TOTP replay, reset and invitation redemption, throttling, account navigation and offline warehouse replay. Existing map bundle and browser-data warnings remain.
- The local test MongoDB process hit its 1,024-file soft limit. Increased the running test container limit and set 8,192 for newly created local replicas. Earlier interrupted tests may have left disposable test databases. No cleanup of unrelated data was attempted.
- Limits include manual code delivery, process-local throttling, best-effort event writes, unencrypted browser queues and a separate legacy trust domain. Review proxy settings, managed device policy, MFA key backup and recovery before deployment. Live provider delivery and production rollout were not tested.

## Phase 3 · disaster and organization management

Branch `resiliencehub-local-testing`, starting from c8a68df. Added eleven scoped and catalog models including adapted household and resource schemas, GeoJSON indexes, membership checks, validated references, archive APIs and five response phases. See [schema and migration runbook](DATABASE_SCHEMA.md) and [operations endpoints](API_REFERENCE.md#scoped-operations).

Open Operations from the staff menu. As admin, create a disaster, verify an organization and grant an active staff member a membership. Choose the pair to manage camps and warehouses. Warehouse assignment requires an active manager. Detailed household, member, assessment, resource, movement and recovery case operations are API-only.

### Checks

- Frontend lint, frontend and backend typechecks and production build passed. Existing compatibility-data, Zod annotation and large map chunk warnings remain.
- npm test passed 17/17. The isolated operations test created two disasters, two organizations and three camps. It checked pair isolation, private records, unauthorized and revoked access, warehouse closure, foreign references, duplicate names, location bounds, closure and dry-run/apply/reapply using synthetic data.
- The local MongoDB container stopped during a browser run. After restart, node backend/test/browser.cjs passed against the same production build, including existing offline workflows and creation of a disaster, organization, membership, camp and warehouse. The interrupted run may have left an isolated relief_ui_ test database.
- No automatic migration or remote data change. The version 3 script marks uncertain legacy ownership unassigned. No live user dataset was inspected.

### Rollout limits

Keep legacy data within its existing trust boundary. Role-based legacy screens, statistics and queues remain global and do not switch with Operations. Review historical ownership and extend scope through those APIs, offline storage and replay before a shared rollout. Movement reports do not post stock balances. Add inventory reconciliation, pagination and load tests before scale-up. A production backup restore drill remains outstanding.

## Phase 2 · frontend modularization

Starting from a3c0b4f on `resiliencehub-local-testing`, migrated the 13 pages into ten features without a visual redesign. Existing paths and role rules share a typed route registry. App providers handle session changes, connectivity, query cache and sync. Lazy pages share loading and error handling. Charts, layout controls, forms and empty states now have reusable homes.

- Split registration, field assessments and aid distribution into smaller views and workflow hooks. React Hook Form and Zod cover household and donation forms. Removed the two unused donation form files after tracing the routed portal.
- Moved transport to services and server reads for Home and Dashboard to TanStack Query. Keep offline writes in the existing IndexedDB queue. No database migration or cache key reset is required.
- Production builds generate the service worker with lazy chunks in the offline cache. Face inference remains on the server. Its runtime and models load on demand, sharing concurrent initialization.
- Passed frontend lint, incremental TypeScript checking, production build, both frontend Chromium suites, root production browser walkthrough and 16 backend tests. Browser checks covered sign-in, page navigation, a first offline visit to registration and reload, queued registration and distribution, synchronization, stock, donations, tracking and recovery.
- Camera rejection and acceptance used simulated inputs and responses. Model loading was tested separately. Real biometric accuracy, physical field devices and live routing providers remain unverified. Page smoke checks do not exercise every action or role combination.
- Follow up on the large MapLibre chunk, offline installation bandwidth, stale browser compatibility data and Zod bundler annotation warnings. Extend types to JS workflows incrementally and measure first verification latency.

## Phase 1 · backend modularization complete

Branch `resiliencehub-local-testing`, starting from bb0cd90. This phase followed the requested modular monolith scope. The Phase 0 audit below is historical. Read the [current architecture](CURRENT_ARCHITECTURE.md), [API reference](API_REFERENCE.md) and [remaining roadmap](IMPLEMENTATION_ROADMAP.md) before starting the next phase.

### Shipped

- Migrated all mounted operations into the app and ten feature directories. Auth, households, inventory, allocation, distribution, logistics, donations, recovery, sync and audit share one process and database. Legacy import paths remain available. No stored schema, index, collection name, UI or user data migration.
- Kept controllers focused on HTTP. Sync now calls registration, distribution and recovery services directly. The seed utility also calls the services. The sync repository scopes existing ID lookups by actor. Distribution delegates stock issue and reversal while retaining the original transaction boundary and ledger writes.
- Split app construction from startup. Centralized safe errors, JSON request logs and X-Request-Id propagation. Added GET /api/ready alongside GET /api/health. Added Zod validation on selected service boundaries and typed startup validation in config/environment.cts.
- Updated the two browser suites to match current Home, DonorPortal and Register wording. No workflow assertions were skipped. Added backend/test/modules.test.js with isolated integration and contract checks.

### Verification

Node 24 and local Docker MongoDB replica set. All automated database operations used disposable, uniquely named databases. No standalone reset, seed or user-data review command was run.

| Check | Result |
|---|---|
| npm test | Passed 8/8 before migration and 16/16 after, including nested tests. Covers disabled accounts, malformed credentials and captures, role checks, partial replay, ownership, loss retries, audit rollback, inventory and legacy adapters. |
| npm --prefix backend run typecheck | Passed. TypeScript currently covers configuration. JavaScript remains executable directly. |
| npm run test:browser | Passed, including the Vite production build, offline registration, replay, donation, recovery, aid and remaining stock. Existing chunk-size and browser data warnings remain. |
| npm --prefix frontend run lint | Passed. No repository backend lint script. A separate static check of backend/src JavaScript found no unresolved variables, unreachable code, empty blocks or unused locals. |
| node frontend/test/workflows.cjs and node frontend/test/tracking.cjs | Both passed against the local Vite dev server. |
| Express route inventory | All 76 prior method/path pairs retained, with readiness as the only addition. All 77 matched the API table. This checks registration, not every response variant. |
| Server smoke test | The new startup entry connected to an isolated replica-set database. Health and readiness returned 200 with generated request IDs. Disconnected readiness returned 503 in the automated suite. |

### Remaining work

Incremental TypeScript and Zod coverage, CI and further separation of cross-feature model access remain open. Scheduled refresh remains opt-in to avoid introducing background writes. The old unmounted tracking controller and unused assets still need a separate consumer audit. Offline conflict resolution, incident permissions, retention and accessibility remain future work. Model loading and invalid capture handling were checked. Real biometric accuracy, live routing, production readiness and field-device behavior require separate verification. Roll back the code as a unit to the preceding application version if necessary. No down migration is required.

## Phase 0 · repository audit complete

Branch `resiliencehub-local-testing`. Source baseline `f9f6c0c`. The local checkout initially pointed to 8cbf3c2 and was fast-forwarded to the existing GitHub frontend update. The only new tracked work in this phase is documentation. No application, schema, dependency manifest or test changes. No user database was inspected, seeded or reset.

Read [working agreement](../AGENTS.md), [audit and feature inventory](CURRENT_ARCHITECTURE.md), [schema](DATABASE_SCHEMA.md), [API](API_REFERENCE.md), [proposed architecture](TARGET_ARCHITECTURE.md) and [roadmap and debt](IMPLEMENTATION_ROADMAP.md). The API index was checked against 74 Express router operations plus health and stats. The schema reference was derived from nine model declarations.

### Reproduction and results

Node 24.22.3, npm 11.19.1, Vite 7.2.4, Docker MongoDB 8.0.12 replica set on loopback port 27018, Chromium and playwright-core. Install dependencies with npm ci at root and separately under backend and frontend. Root test scripts invoke scripts/mongo.sh. Verify a dedicated local test environment first. Tests generate separate random database names and guard cleanup by connection name. Backend reset and seed tests run solely against disposable fixtures. No live service credentials are needed for this baseline.

| Command from repository root | Result |
|---|---|
| npm test | Passed 8/8, including nested checks. Ran on 8cbf3c2. Backend and test scripts unchanged at f9f6c0c. Includes field writes, duplicate decisions, counts, validation, inventory, retries, recovery, audit, database selection, fixture safety and rollback. Mapbox returned 403 during testing. Live routes remain unverified. |
| npm --prefix frontend run lint | Passed with zero allowed warnings on latest checkout. No separate backend lint script. |
| npm --prefix frontend run build | Passed as part of the latest browser command. Main JS chunk 1,221.39 kB minified, 334.77 kB gzip. Vite warns above 500 kB. Browser compatibility data also needs refreshing. |
| npm run test:browser | Failed at backend/test/browser.cjs line 71 after offline registration, sync and donation submission. Test expects “Donation recorded in inventory.” while DonorPortal renders the same message without its final period. |
| node frontend/test/workflows.cjs | Failed at line 25. Home renders “Statistics are currently unavailable” without the expected final period. Additional stale locators below. |
| node frontend/test/tracking.cjs | Passed, including simulated outage, retry, terminal and mobile cases. |

For the last two commands run npm --prefix frontend run dev in another terminal first. Use the default localhost port 5173 or configure FRONTEND_URL. Run these suites separately from the demo. The two simulated suites use browser mocks. The production walkthrough uses Express and a disposable database.

**Diagnostic reruns** on f9f6c0c passed both failed suites using in-memory changes to test locators only. The production walkthrough needed just the donation punctuation correction. Workflows needed the Home punctuation change, “Transaction hash” instead of “Paste transaction hash here...”, “Verified on ledger” instead of “Verified on Blockchain” and “Photo captured” instead of “Photo captured successfully!”. No assertion was skipped. The checked-in suites remain red. Prefer accessible role and status assertions that retain the intended checks.

**Environment history.** Initial lint passed but the preinstalled frontend lacked the locked DM Sans dependency, blocking the build and browser run. A clean frontend install using a writable npm cache resolved it. The earlier checkout then passed the production walkthrough. Initial mock runs with an alternate Vite launch timed out. Both passed on that checkout using the frontend working directory and default URL. The table records the later branch results.

### Operational boundaries and next phase

Root npm run demo uses scripts/demo.sh and backend/demo.js with a dedicated demo database and generated session secret. Backend dev uses nodemon, start uses server.js and review:data is a data review utility. Treat review output as private. Keep standalone seed, reset:data and diagnostics out of normal startup and CI against existing data. Frontend preview serves built assets and requires an API arrangement.

Unverified areas include real devices and offline endurance, biometric accuracy and fairness, live routing and tile availability, assistive technology, production configuration, disaster-scale concurrency and legacy data quality. Loaded model files do not establish recognition quality.

**Next phase** should repair the two browser suites, add isolated CI and cover role denials, sensitive response fields and concurrent stock changes before extracting recovery services. Obtain coordinator decisions on cooldowns, overrides, consent, retention, organization sharing and approved location providers before a field pilot. Record subsequent baseline changes and rollback evidence here.
