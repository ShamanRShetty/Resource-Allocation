# ResilienceHub - Disaster Relief Management

A full-stack disaster relief coordination platform for registering beneficiaries, prioritizing aid by need, tracking distribution, and giving donors a transparent, tamper-evident record of where resources went.

Built by Team HackNet AI.

---

## Account security

Read the [Phase 4 access and migration guide](docs/SECURITY.md) before deployment. Provide a private random JWT_SECRET of at least 32 characters and a separate MFA_KEY for administrator TOTP. Sign in again after upgrading. Use Manage access to invite or suspend users and Operations to assign response permissions.

## Test roles on Windows, macOS or Linux

Use Node 24. Install dependencies once with `npm --prefix backend ci` and `npm --prefix frontend ci --include=dev` from the repository root. Run `npm run dev` inside **frontend** and visit http://127.0.0.1:5173/login. Choose any of the eight test roles. Sign out to switch roles.

The first selection looks for a local `mongod` executable on PATH or in the standard Windows MongoDB Server 7 or 8 installation folders. To specify another executable, set `MONGOMS_SYSTEM_BINARY` to its absolute path before starting Vite. Only the executable is reused. No existing service or database is opened.

If needed, the first selection downloads MongoDB from fastdl.mongodb.org. On Windows the download is about 600 MB. Leave the frontend terminal open to monitor progress. If downloads are restricted, install MongoDB Community Server 8.0 locally and restart Vite. A temporary loopback replica set and randomly generated session key isolate the test dashboards from configured accounts. Use synthetic data only. Restarting Vite resets the test database. No Bash, WSL or Docker is needed for this mode.

For regular credentials start `npm run dev` inside **backend** in a second terminal and choose **Sign in with email instead**. Use `npm run dev:api` inside frontend for credentials only. Regular production builds omit the test login.

## Run the local demo

Use Node.js 24, npm, Bash, and Docker with Linux containers. Run these commands from the project root on a fresh checkout.

```bash
npm ci
npm --prefix backend ci
npm --prefix frontend ci
npm run dev
```

Open `http://127.0.0.1:5173/login` on the same computer. Choose one of the eight **Local demo** role buttons without entering an email or password. See [role dashboards and account access](docs/DASHBOARDS.md) for the full walkthrough and instructions for regular accounts. Sign out before switching. This starts Vite with hot reload and its own loopback API. No separate backend process is needed. Use `npm run demo` for a production-style build with offline reload. Stop the process with Ctrl+C. The MongoDB container stays available until you run `docker stop relief-rs`.

The demo creates missing accounts in `resilience_demo` on the local replica set at port 27018. It keeps existing records and generates a new signing key each time it starts. Sign in again after restarting. Use synthetic data only. Quick login uses a demo-only loopback route. Ordinary password login rejects reserved demo identities. Build again without `VITE_DEMO` for other environments. Optional sample data is separate. After starting the replica set, `npm --prefix backend run seed` populates only the local `resilience_sample` database on port 27018. It ignores `MONGO_URI` and refuses to overwrite existing data. The demo still uses `resilience_demo`.

## Reset the website's relief data and keep logins

Use this only for a **test or demonstration database**. It replaces every household and related relief record, including the entire audit history. It does more than remove the three records flagged by the review tool. Login accounts, passwords, roles, unrelated collections and existing indexes are preserved.

1. Finish any offline sync on each device. Close the website and stop all API servers, scheduled jobs and other writers using this database. Old unsynced registrations can otherwise return after the reset.
2. In `backend/.env`, set `MONGO_URI` to the same Atlas database used by the website. Include the exact database name after the host slash and before the query string. Without a name MongoDB normally selects `test`. A shell environment variable takes precedence over the file. The reset needs database read/write access, transaction support and an existing active application administrator.
3. From PowerShell in the repository root, run the preview. Verify the host, database, login count and collection counts. If the numbers are unexpected, stop and check the URI.

```powershell
cd backend
node reset-and-seed.js --preview
```

4. From the same directory, run `node reset-and-seed.js`. Type the exact confirmation shown, including the database name, to replace the listed records. Enter alone cancels. There is no automatic confirmation.
5. After success, save the printed tracking ID. Start the normal backend with `npm start` and the frontend with `npm --prefix frontend run dev` from the repository root in another terminal. Use your existing credentials. The local `npm run demo` command uses a different database. Refresh Distribution and Recovery online to update device caches.

The reset writes raw BSON for each nonempty affected collection and a count manifest to a new `resilience-backup-*` folder in your home directory. **The backup is unencrypted and may contain sensitive data.** Keep it private and outside Git. It excludes login accounts, indexes, browser storage and uploaded files. For recovery, restore the BSON into a separate empty database with MongoDB Database Tools and verify it before replacing any data. The reset does not remove uploaded files.

The database changes run in one transaction. Failed seed validation aborts the changes. If the connection drops during commit, check the preview before retrying. The replacement includes ten synthetic households, five supplies, three completed handovers, one recovery case and housing program, one packed shipment, and a fresh ledger. Old tracking IDs and receipts will no longer work. Sample activity references existing active staff and donor accounts when available, with an administrator fallback for staff. No sample login credentials are added.

## Review registrations safely

Set `MONGO_URI` privately in the environment or in the ignored `backend/.env` file. Use a read-only account. If the URI omits the database name, the scanner looks for exactly one accessible database containing both users and beneficiaries. If several match, specify the database name after the host slash and before the query string. Run the following command from the repository root.

```sh
npm --prefix backend run review:data
```

If Atlas blocks database discovery, run `node review-data.js --db DATABASE_NAME` from inside `backend`, replacing `DATABASE_NAME` with the exact database containing `users` and `beneficiaries`. This skips database and collection listing.

The command scans households and user accounts. It lists IDs, dates and reasons for review, followed by counts. To inspect flagged names on a trusted local screen, append `-- --show-names`. Keep the output private. Missing optional contact, GPS, national ID or biometric data alone does not flag a registration. The checks recognize a limited set of placeholder names and invalid or missing fields. Review individual matches with the original registrant before acting.

The command makes no changes. For a confirmed unwanted household, the administrator API supports `DELETE /api/beneficiaries/:id`. This archives the household, records an audit entry and preserves history. Resolve open reservations and shipments first. Archiving retains personal data and the registered national ID. It does not erase the record or make the ID available for reuse.

## Walk through one relief operation

1. Sign in as an administrator. The dashboard can create staff and donor accounts. Public signup creates donors only.
2. Open **Register**. Enter a name and needs. Phone, national ID and face capture are optional. The **Field Worker** page at `/field-worker` also records quantities, priorities and dependents. GPS requires permission. Use the duplicate review screen to resolve flagged identities.
3. Open **Recovery**. Select a household, record the loss and requested help, and optionally attach the incident location. An NGO or administrator can add real programs to the directory, review service and district matches, and record a referral and its progress.
4. Sign in as a donor and record a delivered contribution. Alternatively, staff can enter stock in **Logistics**. Treat donor-entered stock as a demo assertion until warehouse receipt controls are added.
5. In **Logistics**, compare eligible needs with stock and reserve supplies for a household. Check units manually. For a shipment, select a geotagged household and enter the depot coordinates. Advance the shipment to **Out for delivery** and retain its tracking ID. Route planning uses OSRM Trip with fixed first and last stops. Check road closures and safety independently.
6. In **Distribution**, find the household, enter its tracking ID for a shipment, verify identity, select items and confirm. Face-enrolled households require online face verification or a documented NGO/admin override. For an unenrolled household, document the manual identity check. A successful handover consumes stock, releases unused household reservations, updates eligibility and appends a ledger receipt in one transaction.
7. Check the donor portal for the contribution and receipt. Use **Audit Ledger** to verify the hash chain or export a page of summaries. Tracking links show approximate reported positions and poll every 15 seconds. They do not provide continuous vehicle GPS.

## Offline operation

Sign in online first and open Distribution and Recovery before going out of coverage. The built site needs HTTPS or loopback for service workers and camera access. Distribution caches a limited lookup list of up to 500 households and 500 supplies per user for 24 hours. Offline search uses names. Newly registered households must sync before they can be selected in later workflows.

Registrations, loss reports and manual handovers saved offline remain provisional. Keep the app open on reconnection with the same user signed in. It retries on reconnect and once per minute. Sync also runs on request. The client removes only acknowledged IDs. If a record fails, keep the device and browser data intact and reconcile it with a supervisor. Disconnected devices cannot see each other's pending handovers.

## Development and checks

- `npm test` starts or reuses local MongoDB and runs an API integration test against an isolated temporary database.
- `npm run test:browser` builds the site and runs the Chromium workflow with a separate temporary database. Set `CHROMIUM_PATH` if Chromium is outside `/usr/bin/chromium`. The test blocks external requests.
- `npm --prefix frontend run lint` checks the React project. Run `npm --prefix frontend run typecheck` for TypeScript files.
- For hot reload, stop the demo, run `bash scripts/mongo.sh`, and set `MONGO_URI` and a private `JWT_SECRET` for the backend. Run `npm --prefix backend run dev` and `npm --prefix frontend run dev` in separate terminals. Vite proxies `/api` to port 5000. For offline testing use the built site. The local database URI for demo accounts is `mongodb://127.0.0.1:27018/resilience_demo?directConnection=true`.
- Other deployments require a transaction-capable MongoDB replica set or Atlas, a private signing secret and a same-origin API proxy or appropriate `VITE_API_URL` and `FRONTEND_URL`. Configure `VITE_MAP_STYLE`, `VITE_OSRM_URL`, and optional MapTiler or Mapbox keys for approved providers. Location lookup, route generation and maps can transmit coordinates to external services.

## Limits before field use

- The inherited seven-day cooldown applies across all aid categories. Relief coordinators must validate that policy, scoring weights and exceptions before using them for real decisions.
- The browser stores pending personal records locally without application-level encryption. Protect devices and establish consent, retention, account recovery and data deletion procedures. Older queues without an owner need manual reconciliation. Review legacy duplicate identifiers and stock counts before introducing unique indexes or migrating data.
- Face matching requires independent accuracy, bias, consent and liveness evaluation. Fingerprint hardware and official program integrations are outside this implementation. Matching suggests locally recorded programs and staff still confirm referrals.
- The ledger is a hash chain in MongoDB. It has no independent external anchor. It cannot prove physical receipt or prevent a privileged database operator from rewriting history. Audit access, donor intake, field security, duplicate review, offline conflict handling and operational load require further validation before deployment.

## The Problem

Four problems recur during disaster response.

- **Duplicate registrations** — the same person gets registered (and given aid) multiple times, while others get missed.
- **Aid going to the wrong people first** — without a consistent way to rank need, the loudest or closest-to-the-depot beneficiaries get served first, not the most vulnerable.
- **No audit trail** — donors and oversight bodies have no reliable way to verify aid actually reached who it was meant for.
- **No connectivity in the field** — field workers registering people in disaster zones often don't have reliable internet.

## Core Features

- **Biometric deduplication** — face recognition (via `face-api.js` + TensorFlow.js) checks new beneficiary registrations against existing records to catch duplicates before double-allocating aid.
- **Vulnerability-based prioritization** — beneficiaries get a calculated vulnerability score (0–100) that maps to a priority level (Critical / High / Medium / Low), so aid distribution can be ranked by need instead of order of arrival.
- **Blockchain-style audit ledger** — every aid distribution is written to an append-only ledger where each entry is cryptographically hashed and linked to the previous entry (a hash chain), so tampering with a past record breaks the chain and is detectable.
- **Offline-first field registration (PWA)** — field workers can register beneficiaries and log aid distribution with no connectivity. Data queues locally (IndexedDB) and syncs to the server once a connection is available, with duplicate protection via offline device IDs.
- **Delivery tracking** — recorded dispatch stages and MapLibre views of approximate positions.
- **Role-based access** — four roles with different permissions: `field_worker`, `ngo`, `admin`, `donor`.
- **Donor portal** — lets donors see how their contributions were used, backed by the same ledger data.

## Tech Stack

**Frontend**
- React 18 + Vite
- Tailwind CSS
- React Router
- MapLibre (maps), TanStack Query, React Hook Form and Zod
- Recharts (dashboards/analytics)
- Periodic refresh for tracking and priority maps
- `idb` (IndexedDB wrapper for offline storage)
- Turf.js (geospatial calculations)
- Fuzzball (fuzzy string matching, used in dedupe logic)

**Backend**
- Node.js + Express
- MongoDB + Mongoose
- JWT authentication + bcrypt password hashing
- `face-api.js` + TensorFlow.js (`tfjs-core`, `tfjs-backend-webgl`) — biometric face matching
- `canvas` + `sharp` — image processing for face recognition pipeline
- Direct per-record sync with MongoDB transactions
- Multer — file/image uploads
- Node `crypto` — hash chain generation for the ledger

Run `npm --prefix backend run typecheck` for the typed configuration. The backend uses Node 24 native type stripping. Check `/api/health` for process liveness and `/api/ready` for writable MongoDB topology. See [architecture](docs/CURRENT_ARCHITECTURE.md) and the [API reference](docs/API_REFERENCE.md).

## Project Structure

```
Resource-Allocation/
├── backend/
│   ├── src/
│   │   ├── app/           # Express factory and operational probes
│   │   ├── server/        # configuration, database and listener startup
│   │   ├── config/        # TypeScript environment validation
│   │   ├── modules/       # ten feature modules, including models and services
│   │   ├── shared/        # middleware, errors, database, validation and utilities
│   │   └── workers/       # opt-in score scheduler
│   ├── models/face-api-models/  # pretrained face recognition model weights
│   ├── test/              # API regressions and Chromium walkthrough
│   └── server.js          # compatibility entry point
└── frontend/
    ├── src/
    │   ├── app/            # Routes, providers and layouts
    │   ├── features/       # Business pages and hooks
    │   ├── components/     # Shared UI, forms, layouts and charts
    │   ├── services/       # HTTP and geocoding
    │   └── offline/        # IndexedDB, field cache and worker template
    └── public/             # Static assets. Vite generates dist/sw.js at build time.
```

## API Overview

All routes are mounted under `/api`:

| Route | Purpose |
|---|---|
| `/api/auth` | Register/login, JWT issuance |
| `/api/beneficiaries` | Beneficiary CRUD + biometric dedupe check |
| `/api/aid` | Log aid distribution |
| `/api/priority` | Vulnerability scoring / priority ranking |
| `/api/ledger` | Blockchain-style audit trail read/write |
| `/api/logistics` | Resource/logistics management |
| `/api/tracking` | Delivery tracking |
| `/api/sync` | Offline sync queue processing |
| `/api/donor` | Donor-facing views |
| `/api/recovery` | Loss reports, programs and referrals |
| `/api/health` | Health check |

## License

MIT
