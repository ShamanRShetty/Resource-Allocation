# Response household management

## Field workflow

1. Sign in as Field worker, Disaster administrator or NGO coordinator. Select the correct disaster and organization on Dashboard. Managers expand **Response actions**. A platform administrator needs a corresponding membership.
2. Select **Register household**. Emergency mode takes a representative or temporary identifier, size, place or camp, and reported needs. The optional phone and dependents can be left blank or zero. Detailed mode adds a roster, age groups, housing damage, current shelter, accessibility, medical help and optional identity consent. Neither mode requires government identification or biometrics.
3. Review the actual values before submitting. A matching normalized name or exact phone within this response prompts a warning. The server repeats that check on commit, including offline replay. Suspected duplicates create a review event without merging households or denying emergency assistance. A supervisor can inspect the profile from Duplicate reviews, compare records using search and mark the review complete.
4. A successful online registration opens the profile. Use **Search household** for a name prefix, exact phone or reference. Filter by camp or verification and page through 15 results at a time. Profile links also appear on household report rows. The profile shows up to 100 members, 10 assessments, 50 recovery cases, 50 distributions and 50 recent actions. Authorized writers can change household details, needs and members. Reopening the profile refreshes the records.
5. Use **Download card** for a PNG or **Print card** for a card-only print view. With camera permission on localhost or HTTPS, **Scan QR card** reads a live stream. An uploaded image is decoded on the device. Enter the printed reference if scanning fails. A scan locates a household within the current response. It is not evidence of identity or eligibility.
6. To recover a lost card, locate the household, verify the claimant through the appropriate local process and choose **Replace lost card**. Confirm replacement. The old QR no longer looks up the household. Its human reference stays valid for manual recovery.

## Privacy, verification and scoring

The stable household UUID and rotating random QR UUID are separate. A new card displays a short reference and no name, phone, member data or location. QR contents consist only of the rotating identifier. Existing scoped households keep their reference and receive an identity and token when a writer issues a card. No migration runs on startup. Existing unscoped beneficiary records remain in their original collection and registration, scoring, review and distribution workflows. They are not attributed to any new organization. The scoped wizard is reached through Dashboard, while /register remains the compatibility form.

The scoped workflow uses the existing vulnerability calculator on registration and edits. The profile shows its component contributions before rounding and the 100-point cap. Household size, dependents, selected urgency, reported housing damage and medical support feed that calculation. Age bands are descriptive. No exact ages are inferred. Recorded unmet needs remain until staff update them.

Explicit consent is requested separately for optional capture. The server generates an embedding using the existing biometric utility. It stores the template and capture metadata, never the submitted image in the household record. A subsequent capture compares to that household alone. A failed comparison or unavailable model requests supervisor review. Supervisors use Pending verification or the profile to record a manual decision. A successful comparison records a match, leaving final verification to the supervisor. Legacy camera prompts now request consent before launching and retain previous distribution controls.

## Offline and translations

Open the dashboard in the authorized response while connected. The wizard saves one draft per user, membership, organization and disaster in IndexedDB. Reopen the wizard to resume. Offline submission moves the payload into the existing scoped queue. Reconnect under the same identity and select Sync now. A UUID and request digest protect against repeated creation after a lost response. Cards and server-side reviews become available after synchronization. Use the same test server until sync completes because the temporary development sandbox resets on restart.

Drafts and queued records include personal information. Browser storage provides application-level partitioning, not encryption at rest. Use a protected device profile, synchronize before sharing it and avoid clearing browser storage with outstanding work. Face photos are never part of a scoped draft or queued payload.

The new registry uses i18next with browser language detection and English fallback. Copy frontend/src/locales/en.json to a BCP 47 locale filename in that folder, translate values and rebuild. The application discovers locale files automatically. The wider legacy UI, shared controls, server diagnostics and free-text data remain in their original languages.
