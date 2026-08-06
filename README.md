# ResilienceHub - Disaster Relief Management

A full-stack disaster relief coordination platform for registering beneficiaries, prioritizing aid by need, tracking distribution, and giving donors a transparent, tamper-evident record of where resources went.

Built by Team HackNet AI.

---

## The Problem

In a disaster response, three things usually break down:

- **Duplicate registrations** — the same person gets registered (and given aid) multiple times, while others get missed.
- **Aid going to the wrong people first** — without a consistent way to rank need, the loudest or closest-to-the-depot beneficiaries get served first, not the most vulnerable.
- **No audit trail** — donors and oversight bodies have no reliable way to verify aid actually reached who it was meant for.
- **No connectivity in the field** — field workers registering people in disaster zones often don't have reliable internet.

ResilienceHub is built around these four problems specifically, not as a generic CRUD app.

## Core Features

- **Biometric deduplication** — face recognition (via `face-api.js` + TensorFlow.js) checks new beneficiary registrations against existing records to catch duplicates before double-allocating aid.
- **Vulnerability-based prioritization** — beneficiaries get a calculated vulnerability score (0–100) that maps to a priority level (Critical / High / Medium / Low), so aid distribution can be ranked by need instead of order of arrival.
- **Blockchain-style audit ledger** — every aid distribution is written to an append-only ledger where each entry is cryptographically hashed and linked to the previous entry (a hash chain), so tampering with a past record breaks the chain and is detectable.
- **Offline-first field registration (PWA)** — field workers can register beneficiaries and log aid distribution with no connectivity. Data queues locally (IndexedDB) and syncs to the server once a connection is available, with duplicate protection via offline device IDs.
- **Live logistics tracking** — delivery tracking with map views (Leaflet / Mapbox GL) for aid shipments in transit.
- **Role-based access** — four roles with different permissions: `field_worker`, `ngo`, `admin`, `donor`.
- **Donor portal** — lets donors see how their contributions were used, backed by the same ledger data.

## Tech Stack

**Frontend**
- React 18 + Vite
- Tailwind CSS
- React Router
- Leaflet / React-Leaflet + Mapbox GL (maps)
- Recharts (dashboards/analytics)
- Socket.IO client (real-time updates)
- `idb` (IndexedDB wrapper for offline storage)
- Turf.js (geospatial calculations)
- Fuzzball (fuzzy string matching, used in dedupe logic)

**Backend**
- Node.js + Express
- MongoDB + Mongoose
- JWT authentication + bcrypt password hashing
- `face-api.js` + TensorFlow.js (`tfjs-core`, `tfjs-backend-webgl`) — biometric face matching
- `canvas` + `sharp` — image processing for face recognition pipeline
- Redis + Bull — background job queue for processing the offline sync queue
- Multer — file/image uploads
- Node `crypto` — hash chain generation for the ledger

## Project Structure

```
Resource-Allocation/
├── backend/
│   ├── config/            # DB connection
│   ├── controllers/       # aid, auth, beneficiary, donor, ledger, logistics, sync
│   ├── middleware/        # auth (JWT), roleCheck
│   ├── models/            # Beneficiary, AidLog, Ledger, Loss, Resource, SyncQueue, User, DeliveryTracking
│   ├── models/face-api-models/  # pretrained face recognition model weights
│   ├── routes/            # REST endpoints per resource
│   ├── services/          # vulnerabilityService (priority scoring)
│   ├── utils/             # biometric matching, hash chain, dedupe, logging
│   ├── jobs/               # cron-based background sync scheduler
│   └── server.js
└── frontend/
    ├── src/
    │   ├── pages/          # Home, Login, Register, Dashboard, FieldWorker,
    │   │                   #   AidDistribution, Logistics, LiveTracking,
    │   │                   #   LedgerExplorer, PriorityDashboard, DonorPortal
    │   └── ...
    └── public/             # PWA manifest + service worker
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
| `/api/health` | Health check |

## Getting Started

### Prerequisites
- Node.js 18+
- MongoDB (local or Atlas)
- Redis (for the background sync queue)

### Backend

```bash
cd backend
npm install
cp .env.example .env   # then fill in MONGO_URI, JWT_SECRET, MAPBOX_API_KEY, Redis config
npm run dev             # nodemon
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env   # fill in VITE_API_URL and VITE_MAPBOX_API_KEY
npm run dev
```

### Environment Variables

**Backend (`backend/.env`)**
| Variable | Purpose |
|---|---|
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret for signing auth tokens — generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `JWT_EXPIRE` | Token lifetime (e.g. `7d`) |
| `REDIS_HOST` / `REDIS_PORT` | Redis connection for Bull queue |
| `MAPBOX_API_KEY` | Mapbox API key |

**Frontend (`frontend/.env`)**
| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Backend API base URL |
| `VITE_MAPBOX_API_KEY` | Mapbox API key |
| `VITE_APP_NAME` | Display name |
| `VITE_DEBUG` | Debug mode toggle |

## Roles

| Role | Access |
|---|---|
| `field_worker` | Registers beneficiaries, logs aid distribution (default role) |
| `ngo` | Manages operations, views logistics/tracking |
| `admin` | Full system access |
| `donor` | Views donor portal, contribution tracking |

## License

MIT
