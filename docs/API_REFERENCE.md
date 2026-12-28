# Current HTTP API

Express mounts these paths under `/api` in backend/src/app/index.js. Send JSON and `Authorization: Bearer <token>` for protected calls. Staff means field_worker, ngo or admin. Managers means ngo or admin. Donors includes admin. Signed in means any active account at the router. Services may restrict record ownership further. Public calls need no token. Access below intersects router and endpoint guards.

| Method | Relative path | Access | Handler or purpose |
|---|---|---|---|
| GET | /health | Public | Process health and timestamp |
| GET | /ready | Public | Writable replica-set primary or router, otherwise 503 |
| GET | /stats | Public | Households, completed aid, active field workers and served districts |
| POST | /aid/distribute | Staff | distribute |
| POST | /aid/verify-biometric | Staff | verifyBiometric |
| GET | /aid/history | Staff | getHistory |
| GET | /aid/stats | Staff | getStats |
| GET | /aid/log/:id | Staff | getLogById |
| PUT | /aid/log/:id/cancel | Admin | cancelDistribution |
| POST | /auth/signup | Public | signup |
| POST | /auth/staff | Admin | signup |
| POST | /auth/login | Public | login |
| GET | /auth/me | Signed in | getMe |
| PUT | /auth/profile | Signed in | updateProfile |
| PUT | /auth/change-password | Signed in | changePassword |
| GET | /auth/users | Admin | getAllUsers |
| PUT | /auth/users/:id/toggle-active | Admin | toggleUserActive |
| GET | /beneficiaries/stats/overview | Staff | getStats |
| GET | /beneficiaries/eligible/aid | Staff | getEligibleForAid |
| GET | /beneficiaries/nearby/:lat/:lng | Staff | searchNearby |
| POST | /beneficiaries | Staff | register |
| GET | /beneficiaries | Staff | getAll |
| GET | /beneficiaries/reviews | Managers | getReviews |
| PUT | /beneficiaries/:id/review | Managers | resolveReview |
| GET | /beneficiaries/:id | Staff | getById |
| PUT | /beneficiaries/:id | Staff | update |
| PUT | /beneficiaries/:id/verify | Managers | verify |
| DELETE | /beneficiaries/:id | Admin | deleteBeneficiary |
| POST | /donations/create | Donors | createDonation |
| GET | /donations/my-donations | Donors | getMyDonations |
| GET | /donations/stats | Donors | getDonationStats |
| GET | /donations/ledger/my-entries | Donors | getMyLedgerEntries |
| GET | /donations/:id | Signed in | getDonationById |
| GET | /donor/verify/:transactionHash | Public | verifyTransaction |
| GET | /donor/stats | Donors | getDonorStats |
| GET | /donor/track/:resourceId | Donors | trackDonation |
| GET | /donor/impact | Donors | getImpact |
| GET | /donor/supply-chain | Donors | getSupplyChain |
| GET | /ledger/verify/chain | Public | verifyChain |
| GET | /ledger/verify/block/:blockNumber | Public | verifyBlock |
| GET | /ledger | Staff | getAll |
| GET | /ledger/search | Staff | search |
| GET | /ledger/stats/overview | Staff | getStats |
| GET | /ledger/types/:type | Staff | getByType |
| POST | /ledger/init | Admin | initializeLedger |
| GET | /ledger/:id | Staff | getById |
| POST | /logistics/match | Staff | matchSupplies |
| GET | /logistics/match | Staff | matchSupplies |
| POST | /logistics/route | Staff | generateRoute |
| GET | /logistics/inventory | Staff | getInventory |
| POST | /logistics/allocate | Managers | allocateResources |
| POST | /logistics/resources | Managers | createResource |
| GET | /logistics/resources | Staff | listResources |
| GET | /logistics/resources/:id | Staff | getResource |
| PUT | /logistics/resources/:id | Managers | updateResource |
| POST | /logistics/resources/:id/add-stock | Managers | addStock |
| GET | /priority/dashboard | Staff | dashboard |
| GET | /priority/by-level/:level | Staff | byLevel |
| POST | /priority/update/:id | Staff | update |
| POST | /priority/update-all | Admin | updateAll |
| GET | /priority/map-data | Staff | mapData |
| GET | /priority/stats | Staff | stats |
| POST | /recovery | Staff | Report loss |
| POST | /recovery/programs | Managers | Create program |
| GET | /recovery | Staff | List cases with program matches |
| PATCH | /recovery/:id | Managers | Update case |
| POST | /sync/upload | Staff | upload |
| GET | /sync/status | Staff | getStatus |
| POST | /sync/process | Admin | processQueue |
| GET | /sync/pending | Admin | getPending |
| POST | /sync/retry-failed | Admin | retryFailed |
| POST | /tracking/create | Managers | create |
| GET | /tracking/:trackingId | Public | lookup |
| PUT | /tracking/:trackingId/status | Managers | updateStatus |
| POST | /tracking/:trackingId/complete | Managers | Always 409 |
| GET | /tracking/driver/:driverId/active | Managers | activeForDriver |
| GET | /tracking/status/:status | Managers | byStatus |

## Request and response notes

Use the table for route names and [schema inventory](DATABASE_SCHEMA.md) for value types and enums. These are current contracts and key fields, not exhaustive validation rules. Pagination and envelopes differ between handlers. Many writes return 201 and an entity, updates typically 200. Expect 400 for validation, 401 for missing or expired authentication, 403 for denied actions, 404 for missing records and 409 for conflicts. The shared error middleware keeps success and message and adds code and requestId. Selected validation failures include fields. Unexpected errors return a safe 500 message. Unsupported transactions return 503. Per-record sync errors remain inside the 200 results envelope.

### Correlation and probes

Responses include X-Request-Id. Clients may supply a 1–100 character ID containing letters, digits, underscores, dots and hyphens. Otherwise the server generates a UUID. Never put personal data into this header.

- GET /api/health retains success, message and timestamp. It measures process liveness.
- GET /api/ready checks the current connection and a MongoDB hello response. A writable replica-set primary or mongos returns HTTP 200 with success and ready true. Other outcomes return 503 with ready false. This probe does not test external providers, face accuracy or write permissions.

Example error body

```json
{"success":false,"message":"Route not found","code":"NOT_FOUND","requestId":"example-42"}
```

### Accounts and households

- Signup and staff creation accept name, email, password, optional phone, organization and role. Public signup supports donor only. Specify the intended role for staff. Login uses email and password. Authentication returns a token and profile. Profile edits take name, phone and organization. Password changes take currentPassword and newPassword. Users can be filtered by role, isActive and search.
- Registration accepts name, phone, nationalId, age, gender, familySize, dependents, address, needs, losses, medicalConditions, geographicFactors, notes, optional offlineId, paired latitude/longitude and optional biometric.faceImageData (JPEG or PNG data URL). Preserve the returned beneficiary ID and inspect review flags. Status changes are admin-only. DELETE archives. Review takes decision (cleared or duplicate) and note of at least ten characters.
- Priority map filters include priorityLevel and bounds in minLng,minLat,maxLng,maxLat order. By-level supports page and limit. Single and bulk score updates mutate stored rankings.

### Stock, handover and delivery

- Donation creation needs name, type, quantity, unit and unitValue. It records inventory. GET donations/:id additionally checks donor ownership or admin. My donations supports page, limit and status. Impact accepts startDate and endDate. Donor verification looks up an aid transactionHash, distinct from the ledger block hash.
- Resource list supports type, status (including usable), search, page and limit. Add-stock takes quantity and unitValue. Both resource creation and restocking mention donor in local guards but the upstream staff guard excludes that role. Use donations/create for donor intake.
- Both match methods read district and needType from the query string. The priority parameter is unused. Route takes beneficiaryIds and startLocation. Allocate takes resourceId, unique beneficiaryIds and positive integer quantityPerBeneficiary, or release set true to remove household reservations.
- Create tracking with beneficiaryId, driverId, items, origin, scheduledDelivery and priority as applicable. Status takes status, notes and location. Public lookup returns tracking with rounded coordinates, items, ETA and status history. Use aid/distribute to complete.
- Biometric precheck takes beneficiaryId and faceImageData. Distribution takes beneficiaryId, items with resourceId and positive quantity, verificationMethod, biometricData for face checks or notes for manual checks, optional trackingId, distributionLocation, distributionSite and offlineId. The server resolves stock metadata. Precheck alone does not issue aid. Cancel with reason. Aid stats accept startDate and endDate.
- Ledger search takes query and optional limit. Type lookup accepts limit. Verification endpoints check the chain or a numbered block. Initialization is an administrative operation.

### Recovery and offline replay

Report with beneficiaryId, type, severity, description, incidentDate, recoveryNeeds and optional coordinates and offlineId. GET returns cases with matches, limited to 200 recent records and to the reporter for field workers. Program creation takes name, service and district. PATCH accepts program text and recoveryStatus. Fully recovered cases close.

Upload accepts 1–100 entries. Example envelope with a synthetic registration follows.

```json
{"records":[{"owner":"<authenticated user ID>","scope":"legacy","offlineId":"example-42","recordType":"beneficiary","data":{"name":"Sample Household","familySize":3}}]}
```

Other types are aid_log and loss with the corresponding write payload. Results contain success (offlineId and createdId), duplicates (offlineId and existingId) and failed (offlineId and error). Acknowledge only matching successes or duplicates. Retry unchanged operations with the original ID. Status counts registrations and aid only. The admin process, pending and retry-failed endpoints are compatibility responses and cannot recover a device queue.

## Phase 4 authentication and permissions

See the [role migration and access guide](SECURITY.md) for the effective permission matrix. Use Authorization bearer headers. Tokens expire in 15 minutes. Login accepts an additional string code for enrolled accounts. HTTP 401 requires reauthentication for expired or revoked sessions, 403 indicates denied access and 429 indicates rate limiting. Existing global staff APIs reject scoped accounts.

| Method and path under /api | Access and body |
|---|---|
| POST /auth/logout | Signed in. Increments session version for sign-out everywhere. |
| POST /auth/invitations | Super administrator. name, email and canonical role. Returns code and expires once. |
| POST /auth/users/:id/reset | Super administrator. Active target. Returns a reset code and expiry. |
| POST /auth/redeem | Public. code and password only. Creates an invited account or changes a password. Sign in separately. |
| POST /auth/mfa/start | Administrator. Current password. Returns the setup secret for manual enrollment. |
| POST /auth/mfa/confirm or /auth/mfa/disable | Administrator. password and fresh six-digit code. Sign in again. |
| GET /auth/events | Super administrator. Latest 100 security events. |
| POST /operations/replay | Authorized response member. Same organization and disaster query parameters as scoped CRUD. JSON fields owner, membership, operationId (UUID), kind (camps or warehouses) and data. Duplicate acknowledgements return the original _id. A changed payload under the same ID returns 409. |

## Scoped operations

All routes below require an active staff JWT. Responses are marked no-store. The scope is explicit per request and does not change the existing endpoints above.

- GET `/api/operations/contexts` lists the caller's active memberships with populated disaster and verified organization. Use their nested _id values to select a response. An administrator manages catalogs but also needs a membership to access operational data.
- GET `/api/operations/managers?organization=<id>&disaster=<id>` returns active warehouse manager choices (ID and name) for that pair.
- For each entity below, GET and POST `/api/operations/<entity>` list active records and create one. GET, PATCH and DELETE `/api/operations/<entity>/<id>` read, partially update and archive one. DELETE retains history and rejects active dependencies. Revoking a manager closes their warehouses.
- The first three entities require global admin. Every other entity requires both query parameters, e.g. `/api/operations/camps?organization=<id>&disaster=<id>`. The server checks the exact pair and all referenced records. Supply no scope in operational bodies. Closed responses are read-only. Writes require both write access and the entity permission. Volunteer, auditor and observer grants require read access. Manager-only records below are restricted to disaster_admin, ngo_coordinator or legacy manager in this pair. GET contexts includes permissions.read and permissions.write entity arrays.
- Successful reads return an array or object. Writes return _id and archived, with HTTP 201 on creation and 200 otherwise. Validation returns 400, missing credentials 401, denied membership 403, unavailable or foreign IDs 404, duplicates and lifecycle conflicts 409. Writes require MongoDB transactions.

| Entity | POST fields and rules |
|---|---|
| disasters | name, type, optional description, severity (low/moderate/high/critical), area, startDate, optional endDate, phase (Preparedness/Response/Stabilization/Recovery/Closed). Status is derived. |
| organizations | name, type, contact, location, verificationStatus (pending/verified/suspended) |
| memberships | user, organization, disaster, role (disaster_admin, ngo_coordinator, field_worker, warehouse_manager, volunteer or auditor, plus legacy manager/worker/observer), access (read/write). Only role and access can be patched. |
| camps | name, location, capacity, occupancy, facilities (list), contact, status (open/full/closed) |
| households | householdId, name, familySize, dependents, location, optional camp, verified and vulnerabilityScore (0–100) |
| members | Manager only. household, name, age, relationship, needs (list) |
| assessments | Manager only. household, assessmentDate, food, water, shelter (nonnegative counts), medical and other (lists) |
| warehouses | name, location, manager (eligible user ID), status (open/closed) |
| resources | warehouse, name, type (Resource category), quantity, unit |
| movements | resource, positive quantity, movementType (transfer/return), source (resource warehouse), destination (different warehouse), timestamp. Responsible user comes from the session. Records movement reports only. |
| cases | Manager only. household, assistance and milestones (lists), status (open/in_progress/resolved). Assigned to selected organization. |

References are 24-character hexadecimal IDs. Dates accept YYYY-MM-DD or ISO UTC timestamps. Lists contain strings. Location and area use GeoJSON, for example `{"type":"Point","coordinates":[76,10]}`. Unknown fields are rejected. See [schema and migration](DATABASE_SCHEMA.md).

## Phase 6 dashboards

- GET /api/dashboard?response=<membershipId> returns role, allowed actions, labeled metrics and authorized selector data. Donors omit response and get personal records only. Optional camp is a scoped ID. Dates from and to use YYYY-MM-DD. Use detail equal to a returned metric label for records, page starting at 1 and more for continuation. Search matches an exact householdId on Registered households. Unknown reports and unauthorized memberships are denied.
- POST /api/dashboard?response=<membershipId> takes JSON with kind and the required fields below. Returns 201 with id. Validation failures return 400, denied actions 403, missing linked records 404 and duplicate closures or insufficient stock 409. Every write rechecks membership, disaster phase and organization verification transactionally.

| Kind | Required fields alongside kind |
|---|---|
| task | assignee (volunteer user ID), camp, note |
| emergency | camp, note |
| damage, duplicate | household, note |
| verify | household |
| request | camp, resource, quantity |
| distribute | household, resource, quantity |
| incoming, outgoing, discrepancy | note |
| approve, complete, review, resolve, receive | parent (original event ID) |

Use MongoDB IDs in relationships, a positive integer quantity and 1–300 characters for note. Scoped Operations now accepts households in replay and optional minimumStock and expiryDate on resources. See [calculations and workflows](DASHBOARDS.md).

## Household registry

All routes below use /api/dashboard/households and require a response query parameter equal to an active membership ID. Only field worker, disaster administrator and coordinator memberships can access profiles. Writes require write access and a response that is not closed. See [field workflow](HOUSEHOLDS.md).

| Method | Suffix | Purpose |
|---|---|---|
| GET | base | Return rows and more. Optional q, token, camp, verified (yes or no) and one-based page |
| GET | /:key | Fetch a scoped profile by MongoDB household ID, including permitted actions and bounded histories |
| POST | /check | Check name and phone for a potential duplicate. No matching personal data returned |
| POST | base | Submit the validated emergency or detailed registration with operationId UUID. Returns id and reference, with duplicate flag on first creation |
| POST | /:key | Use kind edit with revision and updated household fields, member with optional member ID, card to issue or rotate, manual to request review, or face with explicit consent and image |

The existing dashboard verify and review actions record supervisor decisions. The creation contract and allowed enums are defined in backend/src/modules/households/registry.js. Reuse of a registration key with different content returns 409.
