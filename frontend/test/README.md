# Frontend regression checks

Run from the repository root with both packages installed. The browser scripts use the existing `playwright-core` dependency in `backend`. Set `CHROMIUM_PATH` if Chromium is installed outside `/usr/bin/chromium`.

For the production build and database walkthrough, run `npm run test:browser`. It uses a disposable database and checks offline registration, synchronization, donation entry, loss reporting, aid distribution and remaining stock. Registration is first opened offline and reloaded to check lazy asset caching. It also opens the other staff pages and checks for browser and API errors.

The workflow suite simulates camera capture and both rejected and accepted verification responses. It cannot establish real face matching accuracy.

For repeatable failure cases, start `npm --prefix frontend run dev`. Run these commands in a second terminal. Set `FRONTEND_URL` if Vite uses a different address from `http://localhost:5173`.

```sh
node frontend/test/workflows.cjs
node frontend/test/tracking.cjs
```

The scripts use isolated browser sessions and simulated API responses. A successful run exits with code zero.

| Area | What the failure tests check |
| --- | --- |
| Home and sign-in | Unavailable statistics and incorrect credentials stay visible |
| Role navigation | Donors return to their portal from staff URLs. Field workers cannot request a bulk recalculation through the UI |
| Registration and field assessment | Chromium's simulated camera produces a preview and captured frame. A failed network request queues a household locally |
| Donor portal | Missing statistics do not appear as zero. Changing a transaction hash clears the previous verification |
| Operations | Failed requests do not imply an empty review queue, a lack of requests or reports, or an empty ledger or inventory |
| Priorities | The page reports failed map requests and failed recalculation requests |
| Delivery tracking | Temporary outages, unknown IDs, retries, stale updates, stopped deliveries and mobile layout |

Before field use, test camera permissions and GPS accuracy on the intended devices. Check actual road routing and map availability with non-sensitive test coordinates. The browser tests do not validate live third-party services or biometric accuracy.
