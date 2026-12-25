# ResilienceHub progress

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
