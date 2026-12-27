# Phase 4 access and rollout guide

## Deploy and migrate

1. Back up MongoDB and the application configuration. On an isolated restore, review active administrators, shared accounts, duplicate identities and current memberships. Do not infer ownership from editable User.organization text. Use Node 24, install the locked packages in the root, backend and frontend and run the checks in PROGRESS.md.
2. Set a server-only random JWT_SECRET of at least 32 characters. Use separate keys by environment and HTTPS. Sessions have a fixed 15-minute lifetime. JWT_EXPIRE is retired. To enable administrator TOTP setup, supply a separate MFA_KEY consisting of 32 random bytes encoded as base64. Keep a recoverable copy in your secret manager. Losing or replacing this key prevents enrolled users from signing in. No secrets belong in Vite variables.
3. Before switching, sync outstanding work under each original account. Retain the original device and browser profile until every receipt is confirmed. Deploy server and frontend together. Old tokens lack a version and session ID and are rejected. The updated client removes the old localStorage auth entry and requires a fresh sign-in. The service worker must update on each device.
4. No rewrite of users, password hashes or operational data is required. Missing sessionVersion defaults to zero. Existing bcrypt hashes still verify. Use the mappings below for provisioning. Check the original administrator can sign in before suspending old accounts. Test a read-only grant, revocation and wrong-organization access before onboarding staff.
5. For each verified organization and disaster, use **Manage access** to invite the person, then **Operations → Memberships** to grant the accepted user a response role and read or write access. For existing staff, grant directly. Check permissions using the user's response selector. Revoke with Archive. A different role may be granted in each pair. A platform account label is not itself a response grant.
6. For rollback, pause access, preserve queued work and take another snapshot. Avoid running the older app against users created with new roles or enrolled MFA. Restore the verified earlier application and snapshot in isolation, rotate signing secrets and reconcile later changes before reopening. Old clients lack these protections.

## Permission matrix

The server policy lives in backend/src/modules/auth/permissions.js. Legacy admin maps to super_admin and ngo to ngo_coordinator. field_worker and donor keep their names. Existing manager, worker and observer memberships map to ngo_coordinator, field_worker and auditor. Old role strings remain readable. The public profile represents a super administrator as admin for existing pages.

| Role | Access |
|---|---|
| Super Administrator | Accounts, invitations, resets, suspension, global security events, disaster and organization catalogs and membership administration. Requires a separate membership for response records. |
| Disaster Administrator | All operational entities in the granted pair. No global catalog or account control. |
| NGO Coordinator | All operational entities in the granted pair, including individual needs and recovery cases. |
| Field Worker | Read camps, warehouses, households and resources. Write camps and households. |
| Warehouse Manager | Read camps, warehouses, resources and movement reports. Write warehouses, resources and movements. |
| Volunteer | Read camps only. |
| Donor | Personal donation portal and existing donor APIs. No response membership. |
| Auditor | Read camps, warehouses, resources, movement reports and household summaries. No individual member, assessment, case or platform security log access. |

Read access prevents Operations mutations. Volunteer and auditor grants must be read-only. The dashboard permits a volunteer to append a completion only to their own open task in an active response. Auditors cannot write. Closed responses are read-only. Suspended organizations lose operational access. Reassign warehouses after removing or demoting a manager. The membership grant is authoritative even when the account label differs. Only a platform administrator can grant or change it.

Legacy unassigned staff and platform administrators retain the prior global endpoints. New staff created by invitation or the staff endpoint are scoped. Non-admin staff with a membership, including archived memberships, cannot return to the global data by removing the grant. Legacy records and public reports have no tenant boundary. Keep that dataset in its original trust domain pending ownership review. The scoped workspace currently exposes camps and warehouses in the UI. Other scoped resources use the API.

## Account and device procedures

- Send the recipient the /redeem address and the one-time code separately via verified private channels. Verify identity before issuing a reset. No automatic mail delivery is configured. Codes are random, stored as digests and atomically consumed. Invitations expire after 24 hours and resets after 15 minutes. A session version change invalidates earlier resets. Password resets preserve MFA. Treat unredeemed administrator invitations as privileged access until expiry.
- New passwords require at least 12 trimmed characters, five distinct characters, at most 72 UTF-8 bytes and no blocked common prefix. New hashes use bcrypt cost 12. Existing users can change their password under My account.
- Super and disaster administrator accounts can enroll under My account by confirming a password and a six-digit authenticator code. Enter the displayed setup key privately, using SHA-1 TOTP with a 30-second step. Wait for a fresh code after confirmation. The server accepts one adjacent time step and rejects reused steps. Disabling requires both factors. Keep a second verified administrator available. There is no self-service lost-factor bypass.
- Authentication uses an explicit bearer header without cookie credentials. The token lives in sessionStorage, accessible to same-origin scripts, so enforce strong XSS controls. Logout, password changes, resets, MFA changes and suspension revoke all sessions via a version increment. Offline sign-out clears this browser's session and signals other open tabs. A disconnected device cannot revoke server sessions until online. Remaining tokens expire within 15 minutes.
- Legacy IndexedDB rows retain their original owner. Missing scope on a known legacy row means legacy only. Ownerless records are never claimed. Scoped household, camp and warehouse creation requires an already loaded response. Sync manually in that response after reconnecting. Replay checks user, membership, disaster, organization, current permission and operation identity. A revoked grant leaves pending work on the original device for review. Do not reassign or clear it. Logout clears lookup caches and retains unsent operations. Browser storage is not encrypted by the app. Use separate managed OS/browser profiles and disk encryption on shared equipment.
- The auth router limits traffic to 300 requests per 15 minutes per IP, with a shared 15-attempt bucket for signup, login, redemption, password and MFA operations. Counters are per process. Review reverse proxy address handling and shared-IP capacity before deployment. Security events are written after responses and are best effort. Monitor event write failures. These events are separate from the relief ledger.
- The root and frontend `npm run dev` commands and root `npm run demo` enable quick login. The local server binds loopback, checks the local origin and uses resilience_demo. Ordinary login rejects the reserved demo identities. Never expose or proxy the local demo. Use synthetic data only.
