# Role dashboards and sign-in

## Test roles on Windows, macOS or Linux

Use Node 24. Install dependencies once with `npm --prefix backend ci` and `npm --prefix frontend ci --include=dev` from the repository root. Run `npm run dev` inside **frontend** and visit http://127.0.0.1:5173/login. Choose any of the eight test roles. Sign out to switch roles.

The first selection looks for a local `mongod` executable on PATH or in the standard Windows MongoDB Server 7 or 8 installation folders. To specify another executable, set `MONGOMS_SYSTEM_BINARY` to its absolute path before starting Vite. Only the executable is reused. No existing service or database is opened.

If needed, the first selection downloads MongoDB from fastdl.mongodb.org. On Windows the download is about 600 MB. Leave the frontend terminal open to monitor progress. If downloads are restricted, install MongoDB Community Server 8.0 locally and restart Vite. A temporary loopback replica set and randomly generated session key isolate the test dashboards from configured accounts. Use synthetic data only. Restarting Vite resets the test database. No Bash, WSL or Docker is needed for this mode.

For regular credentials start `npm run dev` inside **backend** in a second terminal and choose **Sign in with email instead**. Use `npm run dev:api` inside frontend for credentials only. Regular production builds omit the test login.

## Try every role locally

Use Node 24, npm, Bash and Docker with Linux containers. Install dependencies from the repository root on the testing branch.

```bash
npm ci
npm --prefix backend ci
npm --prefix frontend ci
npm run dev
```

Open [local sign-in](http://127.0.0.1:5173/login) on the same machine. Under **Local demo**, select Super administrator, Disaster administrator, NGO coordinator, Field worker, Warehouse manager, Volunteer, Donor or Auditor. No email or password entry is needed. Sign out before changing roles. Sessions expire in 15 minutes. Stop with Ctrl+C.

The demo creates missing synthetic accounts and a common verified response in the dedicated local resilience_demo database. It assigns the platform administrator a disaster administrator membership. Passwords are random and ordinary login rejects these identities. Never expose the demo server through a tunnel or public host. Rebuild without VITE_DEMO before deployment. Hosted builds have no quick-login endpoint. Run `npm run dev` from the repository root or `npm run dev:demo` from frontend for Vite with the local role picker. Use `npm run demo` for offline reload testing. Both use port 5173, so stop one before starting the other. For a separately configured backend, run `npm run dev` (alias `npm run dev:api`) in frontend and `npm run dev` in backend. This mode requires normal credentials.

On a normal deployment, an administrator issues an invitation or **Manage access → Issue reset code** after verifying the recipient. Redeem it at /redeem and set a personal password. The administrator assigns staff through **Operations → Memberships**. See [security procedures](SECURITY.md). Existing password hashes cannot identify the original password.

## Exercise an operation

1. In the administrator account, use Operations to add a camp and an open warehouse with a manager. Select the same disaster and organization in every staff account.
2. As warehouse manager, add stock with its unit, low-stock threshold and optional expiry date. Record a dispatch and confirm its delivery from Outgoing dispatches. Shipment logs track status separately from physical stock adjustments.
3. As field worker, choose **Register household**. Use [emergency or detailed registration](HOUSEHOLDS.md), then find the household by printed reference, name, phone or opaque card QR. The QR identifies a record for lookup only. The legacy biometric rules are separate.
4. While the dashboard is open, disconnect and register another household. Reconnect and use Sync now. Registration uses the existing membership and owner-bound IndexedDB queue and receipt. A fresh response selection requires connectivity. Distribution and incident reports require the server. Emergency reports go to the response team and do not contact emergency services.
5. Request supplies for a camp. The coordinator can use Pending approvals to approve a request, review incidents, confirm household verification, or assign a task with a camp and instructions. Volunteers complete only their own tasks. Approval closes a request without issuing stock. Use Distribute aid for actual issuance.
6. Report a stock discrepancy or flag a duplicate. As auditor, inspect the response ledger and open reviews. A coordinator or disaster administrator can close reviews individually. These actions do not merge or delete records.
7. As donor, record a donation in Donor portal and return to Dashboard to see personal history. This existing donation flow is independent of response warehouses.

## Scope and calculations

The dashboard selects the first accessible membership when no response is specified. Use the header to switch disaster and organization. The server resolves the membership on every request. An account role alone gives no access to response data. Closed disasters are read-only. Archived records and unverified organizations are excluded. Unassigned legacy staff retain the original dashboard until assigned. New scoped staff without an assignment see instructions. Donors have a personal date filter only.

Dates include both endpoints in UTC. Household filters use registration creation date, events use occurrence date, donations use resource creation date and movements use their timestamp. Current states are evaluated when queried, even for a past cohort. Camp restricts households, camps and linked events. Events without a camp are excluded by a camp filter. Warehouse stock, ledger integrity and assignments are current snapshots. Select a metric for up to 20 records per page. Zero means the query returned no qualifying rows, and failures display an error.

| Metric | Calculation |
|---|---|
| Active disasters | Distinct accessible disaster IDs with active status across the user's current memberships |
| Registered households and population | Count scoped households and sum familySize once per household |
| Served, unserved and coverage | Count aidReceived true and all remaining households separately. Divide served by registered and round to a whole percent. No denominator shows an empty state |
| Critical and pending verification | Count vulnerabilityScore at least 80 and count households with verified other than true or a manual review request, independently |
| Assigned operations and camps | Accessible disaster and organization pairs in the selector. Count nonarchived camp records in the selection |
| Camp occupancy and capacity | Sum reported occupancy and capacity separately across matching camps, independent of household counts |
| Available inventory | Count lots with positive usable balance. Balance is max(0, quantity − reservedQuantity − distributedQuantity), zero for damaged, expired, in-transit or distributed stock. Drill down for quantities in their native units |
| Reserved, low and expiring stock | Count lots with reservedQuantity above zero, balance at or below minimumStock, and positive balance expiring within the next 30 days, respectively |
| Resource requests and pending approvals | Count request events and the subset without an approval |
| Demand, supply and shortages | Sum pending request quantities per resource ID and compare to that lot's usable balance. Chart shows the 12 largest requested quantities. Count IDs where demand exceeds balance. Archived lots have zero supply |
| Active shipments, incoming and outgoing | Count incoming and outgoing shipment reports without receipt or delivery confirmation. Active is the combined count |
| Movement history | Count scoped StockMovement transfer and return records. StockMovement records are distinct from dispatch notes |
| Recent activity and audit events | Count response events including resolutions. Drill down in descending record ID order. Legacy global audit records are excluded |
| Field activity and registrations | Count events written in a field worker membership and separately count registrations by current field worker or worker members |
| My actions and registrations today | Count the signed-in worker's events and registrations since UTC midnight, ignoring the date range |
| Pending sync | IndexedDB operations for this account, organization, disaster and membership on the current device |
| Open incidents, discrepancies and duplicate reviews | Count emergency, damage and discrepancy events without resolutions. Discrepancies and duplicate flags without reviews also have separate views |
| Volunteer assignments | Count task records for the signed-in assignee. A linked completion gives completed status |
| Donation history and contributions | Count owned donation lots. Sum their stored totalValue for USD lots only. Show each lot's own unit and currency |
| Distribution impact | Count lots with distributedQuantity above zero and lots with quantity greater than distributedQuantity. Partial lots appear in both. Lot details show inventory status and distributed amounts without recipient data. Distribution does not prove final receipt |
| Response ledger | Stream the entire response event sequence and check consecutive sequence numbers, predecessor hashes and SHA-256 content digests. Show empty, verified count or first mismatch. No external checkpoint protects against truncation |
| Legacy compatibility view | Existing overview total, aid statistics totalDistributions, number of inventory summary groups and device pending count. Charts use the district and aid type aggregates |

## Limits and verification

The response event log covers dashboard actions. Direct Operations edits and legacy transactions retain their own histories. The donor portal has no disaster or camp attribution. Action selectors currently list up to 100 camps, volunteers, warehouses or supply lots. Large deployments need searchable selectors. Ledger checks run on the server and take time proportional to response history.

Run `npm test`, then `npm run test:roles` with port 5173 free. The latter builds an isolated demo bundle and runs Chromium against a disposable local database. It checks every role at 375, 768 and 1440 pixels, runs axe at desktop width and exercises offline registration and replay. Run `CHECK_LAYOUTS=1 npm run test:browser` for the standard production walkthrough.
