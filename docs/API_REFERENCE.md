# Current HTTP API

Express mounts these paths under `/api` in backend/server.js. Send JSON and `Authorization: Bearer <token>` for protected calls. Staff means field_worker, ngo or admin. Managers means ngo or admin. Donors includes admin. Signed in means any active account at the router. Controllers may restrict record ownership further. Public calls need no token. Access below intersects router and endpoint guards.

| Method | Relative path | Access | Handler or purpose |
|---|---|---|---|
| GET | /health | Public | Process health and timestamp |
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
| POST | /logistics/resources | Managers | Inline in logistics.js |
| GET | /logistics/resources | Staff | Inline in logistics.js |
| GET | /logistics/resources/:id | Staff | Inline in logistics.js |
| PUT | /logistics/resources/:id | Managers | Inline in logistics.js |
| POST | /logistics/resources/:id/add-stock | Managers | Inline in logistics.js |
| GET | /priority/dashboard | Staff | Inline in priority.js |
| GET | /priority/by-level/:level | Staff | Inline in priority.js |
| POST | /priority/update/:id | Staff | Inline in priority.js |
| POST | /priority/update-all | Admin | Inline in priority.js |
| GET | /priority/map-data | Staff | Inline in priority.js |
| GET | /priority/stats | Staff | Inline in priority.js |
| POST | /recovery | Staff | Report loss |
| POST | /recovery/programs | Managers | Create program |
| GET | /recovery | Staff | List cases with program matches |
| PATCH | /recovery/:id | Managers | Update case |
| POST | /sync/upload | Staff | upload |
| GET | /sync/status | Staff | getStatus |
| POST | /sync/process | Admin | processQueue |
| GET | /sync/pending | Admin | getPending |
| POST | /sync/retry-failed | Admin | retryFailed |
| POST | /tracking/create | Managers | Inline in tracking.js |
| GET | /tracking/:trackingId | Public | Inline in tracking.js |
| PUT | /tracking/:trackingId/status | Managers | Inline in tracking.js |
| POST | /tracking/:trackingId/complete | Managers | Always 409 |
| GET | /tracking/driver/:driverId/active | Managers | Inline in tracking.js |
| GET | /tracking/status/:status | Managers | Inline in tracking.js |

## Request and response notes

Use the table for route names and [schema inventory](DATABASE_SCHEMA.md) for value types and enums. These are current contracts and key fields, not exhaustive validation rules. Pagination and envelopes differ between handlers. Many writes return 201 and an entity, updates typically 200. Expect 400 for validation, 401 for missing or expired authentication, 403 for denied actions, 404 for missing records and 409 for conflicts. Some older handlers return 500 with error details. The shared write wrapper maps unavailable transaction support to 503. Check per-record results even on HTTP success.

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
{"records":[{"offlineId":"example-42","recordType":"beneficiary","data":{"name":"Sample Household","familySize":3}}]}
```

Other types are aid_log and loss with the corresponding write payload. Results contain success (offlineId and createdId), duplicates (offlineId and existingId) and failed (offlineId and error). Acknowledge only matching successes or duplicates. Retry unchanged operations with the original ID. Status counts registrations and aid only. The admin process, pending and retry-failed endpoints are compatibility responses and cannot recover a device queue.
