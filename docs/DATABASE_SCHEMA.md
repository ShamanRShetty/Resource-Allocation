# MongoDB schema after Phase 1

This inventory comes from the nine Mongoose schemas now owned by backend/src/modules/*/*.model.js, without querying user data. The original backend/models imports re-export the same constructors. Phase 1 retained the collection names, paths, validation constraints and indexes documented at f9f6c0c. Paths omit implicit IDs and version keys. Constraints show required flags, string enums and direct references. Consult model validators and middleware for defaults, ranges and derived values. Index declarations do not establish which indexes exist in a deployed database. References require application-level integrity checks.

## How records fit together

- User registers many Beneficiaries. A duplicate review points back to another Beneficiary. A household embeds needs, medical conditions and loss summaries. Loss is the separate case history. Recovery links by program text, so renames and identical names in other districts need reconciliation.
- A donation creates Resource stock linked to a donor. Each Resource can reserve quantities for many households. AidLog joins one recipient and distributing user to many stock lines and a ledger entry. DeliveryTracking links to the recipient and optionally AidLog. Match the string tracking ID on handover. Dispatch items are descriptive.
- Reconcile quantity against distributed and reserved totals and the sum of reservations. The availableQuantity virtual clamps the remainder at zero, so inspect negative raw balances separately. Reconcile completed lines against cancellations before backfills.
- Ledger orders events globally by blockNumber and previousHash. Preserve historical payloads verbatim. SyncQueue describes a legacy server queue. Live uploads use offlineId on three business collections.
- Location points use longitude then latitude. Check missing points, bounds and declared spherical indexes before spatial queries. Restrict templates, proofs, contact details, exact positions and medical history separately from operational summaries.
- User organization metadata does not establish membership. Before introducing scope, classify records by ownership, quarantine ambiguous links and inventory globally unique keys. Preserve legacy offline IDs during client upgrades. Add scoped indexes only after collision checks and migration tests.

## AidLog · `aidlogs`

| Path | Type | Constraints and references |
|---|---|---|
| `beneficiary` | ObjectId | required · → Beneficiary |
| `beneficiarySnapshot.name` | String |  |
| `beneficiarySnapshot.nationalId` | String |  |
| `beneficiarySnapshot.location.type` | String | Point |
| `beneficiarySnapshot.location.coordinates` | Array of Number |  |
| `items` | Array of subdocuments |  |
| `items[].resourceId` | ObjectId | → Resource |
| `items[].itemType` | String | required · food, water, shelter, medicine, clothing, hygiene, equipment, cash, other |
| `items[].itemName` | String |  |
| `items[].quantity` | Number | required |
| `items[].unit` | String |  |
| `items[].estimatedValue` | Number |  |
| `totalValue` | Number |  |
| `distributedBy` | ObjectId | required · → User |
| `distributionDate` | Date | required |
| `distributionLocation.type` | String | Point |
| `distributionLocation.coordinates` | Array of Number |  |
| `distributionSite` | String |  |
| `verificationMethod` | String | biometric, face, national_id, manual, none |
| `verificationNote` | String |  |
| `biometricMatch.verified` | Boolean |  |
| `biometricMatch.confidence` | Number |  |
| `biometricMatch.timestamp` | Date |  |
| `distributionPhoto` | String |  |
| `donor` | ObjectId | → User |
| `donorBatch` | String |  |
| `ledgerEntry` | ObjectId | → Ledger |
| `transactionHash` | String |  |
| `status` | String | completed, pending, cancelled, disputed |
| `statusReason` | String |  |
| `notes` | String |  |
| `recipientSignature` | String |  |
| `gpsAccuracy` | Number |  |
| `trackingId` | String |  |
| `offlineId` | String |  |
| `syncedAt` | Date |  |
| `createdOffline` | Boolean |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Declared indexes beyond the primary key

- `{"offlineId":1}` unique sparse.
- `{"beneficiary":1,"distributionDate":-1}`.
- `{"distributedBy":1,"distributionDate":-1}`.
- `{"donor":1}`.
- `{"distributionDate":-1}`.
- `{"distributionLocation":"2dsphere"}`.
- `{"transactionHash":1}` unique sparse.

## Beneficiary · `beneficiaries`

| Path | Type | Constraints and references |
|---|---|---|
| `name` | String | required |
| `age` | Number |  |
| `gender` | String | male, female, other, prefer_not_to_say |
| `nationalId` | String |  |
| `phone` | String |  |
| `familySize` | Number | required |
| `dependents` | Number | required |
| `address.street` | String |  |
| `address.village` | String |  |
| `address.district` | String |  |
| `address.region` | String |  |
| `address.postalCode` | String |  |
| `location.type` | String | Point |
| `location.coordinates` | Array of Number |  |
| `needs` | Array of subdocuments |  |
| `needs[].type` | String | required · food, water, shelter, medicine, clothing, hygiene, other |
| `needs[].priority` | String | critical, high, medium, low |
| `needs[].quantity` | Number |  |
| `needs[].description` | String |  |
| `losses` | Array of subdocuments |  |
| `losses[].type` | String | required · death, missing_person, home_destroyed, home_damaged, livelihood_lost, property_damage, infrastructure, injury, livestock_loss, crop_damage |
| `losses[].description` | String |  |
| `losses[].estimatedValue` | Number |  |
| `losses[].date` | Date |  |
| `biometric.faceImagePath` | String |  |
| `biometric.faceEmbedding` | Array of Number |  |
| `biometric.capturedAt` | Date |  |
| `biometric.capturedBy` | ObjectId | → User |
| `aidReceived` | Boolean |  |
| `lastAidDate` | Date |  |
| `aidCount` | Number |  |
| `registeredBy` | ObjectId | required · → User |
| `registrationDate` | Date |  |
| `verified` | Boolean |  |
| `verifiedBy` | ObjectId | → User |
| `verifiedAt` | Date |  |
| `offlineId` | String |  |
| `lastSyncedAt` | Date |  |
| `notes` | String |  |
| `status` | String | active, relocated, deceased, duplicate, invalid |
| `duplicateReview.status` | String | pending, possible, cleared, duplicate |
| `duplicateReview.matchedBeneficiaryId` | ObjectId | → Beneficiary |
| `duplicateReview.distance` | Number |  |
| `duplicateReview.flaggedAt` | Date |  |
| `duplicateReview.reviewedBy` | ObjectId | → User |
| `duplicateReview.reviewedAt` | Date |  |
| `duplicateReview.reviewNote` | String |  |
| `faceStatus` | String | enrolled, none, no_face_detected |
| `vulnerabilityScore` | Number |  |
| `priorityLevel` | String | CRITICAL, HIGH, MEDIUM, LOW |
| `priorityColor` | String | red, orange, yellow, green |
| `estimatedDelivery` | Date |  |
| `lastScoreUpdate` | Date |  |
| `scoreBreakdown.medical` | Number |  |
| `scoreBreakdown.family` | Number |  |
| `scoreBreakdown.damage` | Number |  |
| `scoreBreakdown.geographic` | Number |  |
| `scoreBreakdown.timeSinceAid` | Number |  |
| `scoreBreakdown.criticalNeeds` | Number |  |
| `medicalConditions` | Array of subdocuments |  |
| `medicalConditions[].condition` | String | chronic_illness, disability, pregnant, elderly_care, infant, mental_health, injury, other |
| `medicalConditions[].severity` | String | critical, high, medium, low |
| `medicalConditions[].description` | String |  |
| `medicalConditions[].diagnosedDate` | Date |  |
| `geographicFactors.isRemote` | Boolean |  |
| `geographicFactors.distanceToNearestRoad` | Number |  |
| `geographicFactors.distanceToNearestHealthcare` | Number |  |
| `geographicFactors.accessibilityScore` | Number |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Declared indexes beyond the primary key

- `{"nationalId":1}` unique sparse.
- `{"offlineId":1}` unique sparse.
- `{"vulnerabilityScore":1}`.
- `{"priorityLevel":1}`.
- `{"location":"2dsphere"}`.
- `{"registrationDate":-1}`.
- `{"status":1}`.
- `{"name":"text","address.district":"text"}`.
- `{"vulnerabilityScore":-1,"priorityLevel":1}`.
- `{"priorityLevel":1,"estimatedDelivery":1}`.
- `{"status":1,"vulnerabilityScore":-1}`.

## DeliveryTracking · `deliverytrackings`

| Path | Type | Constraints and references |
|---|---|---|
| `trackingId` | String | required |
| `beneficiary` | ObjectId | required · → Beneficiary |
| `aidLog` | ObjectId | → AidLog |
| `driver` | ObjectId | → User |
| `vehicle` | String |  |
| `status` | String | required · PACKED, IN_TRANSIT, OUT_FOR_DELIVERY, DELIVERED, FAILED, CANCELLED |
| `statusHistory` | Array of subdocuments |  |
| `statusHistory[].status` | String |  |
| `statusHistory[].timestamp` | Date |  |
| `statusHistory[].location.type` | String | Point |
| `statusHistory[].location.coordinates` | Array of Number |  |
| `statusHistory[].notes` | String |  |
| `statusHistory[].updatedBy` | ObjectId | → User |
| `origin.type` | String | Point |
| `origin.coordinates` | Array of Number | required |
| `origin.address` | String |  |
| `destination.type` | String | Point |
| `destination.coordinates` | Array of Number | required |
| `destination.address` | String |  |
| `currentLocation.type` | String | Point |
| `currentLocation.coordinates` | Array of Number |  |
| `plannedRoute.type` | String | LineString |
| `plannedRoute.coordinates` | Array of Array |  |
| `actualRoute` | Array of subdocuments |  |
| `actualRoute[].location.type` | String | Point |
| `actualRoute[].location.coordinates` | Array of Number |  |
| `actualRoute[].timestamp` | Date |  |
| `actualRoute[].speed` | Number |  |
| `actualRoute[].accuracy` | Number |  |
| `totalDistance` | Number |  |
| `distanceRemaining` | Number |  |
| `estimatedDuration` | Number |  |
| `eta` | Date |  |
| `items` | Array of subdocuments |  |
| `items[].itemType` | String |  |
| `items[].itemName` | String |  |
| `items[].quantity` | Number |  |
| `items[].unit` | String |  |
| `deliveryProof.photo` | String |  |
| `deliveryProof.signature` | String |  |
| `deliveryProof.receivedBy` | String |  |
| `deliveryProof.relationship` | String |  |
| `deliveryProof.timestamp` | Date |  |
| `deliveryProof.location.type` | String | Point |
| `deliveryProof.location.coordinates` | Array of Number |  |
| `scheduledPickup` | Date |  |
| `actualPickup` | Date |  |
| `scheduledDelivery` | Date |  |
| `actualDelivery` | Date |  |
| `notifications` | Array of subdocuments |  |
| `notifications[].type` | String | required · SMS, EMAIL, PUSH |
| `notifications[].recipient` | String |  |
| `notifications[].message` | String |  |
| `notifications[].sentAt` | Date |  |
| `notifications[].status` | String | SENT, DELIVERED, FAILED |
| `failureReason` | String |  |
| `failureNotes` | String |  |
| `rescheduledDate` | Date |  |
| `priority` | String | CRITICAL, HIGH, MEDIUM, LOW |
| `notes` | String |  |
| `lastLocationUpdate` | Date |  |
| `trackingActive` | Boolean |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Declared indexes beyond the primary key

- `{"trackingId":1}` unique.
- `{"beneficiary":1}`.
- `{"driver":1,"status":1}`.
- `{"status":1,"scheduledDelivery":1}`.
- `{"currentLocation":"2dsphere"}`.
- `{"origin":"2dsphere"}`.
- `{"destination":"2dsphere"}`.

## Ledger · `ledgers`

| Path | Type | Constraints and references |
|---|---|---|
| `blockNumber` | Number | required |
| `hash` | String | required |
| `previousHash` | String | required |
| `nonce` | Number |  |
| `transactionType` | String | required · aid_distribution, resource_received, beneficiary_registration, resource_transfer, donation_received, verification, duplicate_review_resolved, system_event |
| `data` | Mixed | required |
| `dataHash` | String | required |
| `relatedRecord.model` | String |  |
| `relatedRecord.id` | ObjectId |  |
| `createdBy` | ObjectId | → User |
| `timestamp` | Date | required |
| `sourceIdentifier` | String |  |
| `signature` | String |  |
| `description` | String |  |
| `tags` | Array of String |  |
| `verified` | Boolean |  |
| `verifiedAt` | Date |  |
| `verifiedBy` | ObjectId | → User |
| `confirmations` | Number |  |

Declared indexes beyond the primary key

- `{"blockNumber":1}` unique.
- `{"hash":1}` unique.
- `{"previousHash":1}`.
- `{"timestamp":-1}`.
- `{"transactionType":1}`.
- `{"relatedRecord.model":1,"relatedRecord.id":1}`.

## Loss · `losses`

| Path | Type | Constraints and references |
|---|---|---|
| `type` | String | required · death, missing_person, injury, home_destroyed, home_damaged, livelihood_lost, property_damage, infrastructure, livestock_loss, crop_damage |
| `severity` | String | critical, severe, moderate, minor |
| `beneficiary` | ObjectId | → Beneficiary |
| `affectedPerson.name` | String |  |
| `affectedPerson.age` | Number |  |
| `affectedPerson.gender` | String |  |
| `affectedPerson.nationalId` | String |  |
| `affectedPerson.relationship` | String |  |
| `familySize` | Number |  |
| `deceased.name` | String |  |
| `deceased.age` | Number |  |
| `deceased.gender` | String |  |
| `deceased.causeOfDeath` | String |  |
| `deceased.dateOfDeath` | Date |  |
| `deceased.deathCertificateNumber` | String |  |
| `missingPerson.name` | String |  |
| `missingPerson.age` | Number |  |
| `missingPerson.gender` | String |  |
| `missingPerson.lastSeenDate` | Date |  |
| `missingPerson.lastSeenLocation` | String |  |
| `missingPerson.physicalDescription` | String |  |
| `missingPerson.contactForInfo` | String |  |
| `propertyDetails.propertyType` | String | residential, commercial, agricultural, vehicle, livestock, other |
| `propertyDetails.description` | String |  |
| `propertyDetails.estimatedValue` | Number |  |
| `propertyDetails.replacementCost` | Number |  |
| `propertyDetails.salvageValue` | Number |  |
| `propertyDetails.insured` | Boolean |  |
| `propertyDetails.insuranceClaim` | String |  |
| `address.street` | String |  |
| `address.village` | String |  |
| `address.district` | String |  |
| `address.region` | String |  |
| `location.type` | String | Point |
| `location.coordinates` | Array of Number |  |
| `description` | String | required |
| `evidence` | Array of String |  |
| `documents` | Array of subdocuments |  |
| `documents[].type` | String | police_report, death_certificate, medical_report, insurance, property_deed, other |
| `documents[].documentNumber` | String |  |
| `documents[].filePath` | String |  |
| `documents[].issuedBy` | String |  |
| `documents[].issuedDate` | Date |  |
| `verified` | Boolean |  |
| `verifiedBy` | ObjectId | → User |
| `verifiedAt` | Date |  |
| `verificationNotes` | String |  |
| `reportedBy` | ObjectId | required · → User |
| `reportedDate` | Date |  |
| `incidentDate` | Date | required |
| `compensated` | Boolean |  |
| `compensationDetails` | String |  |
| `recoveryNeeds` | Array of String |  |
| `program` | String |  |
| `recoveryStatus` | String | not_started, in_progress, partially_recovered, fully_recovered |
| `status` | String | reported, under_review, verified, disputed, closed |
| `notes` | String |  |
| `offlineId` | String |  |
| `syncedAt` | Date |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Declared indexes beyond the primary key

- `{"offlineId":1}` unique sparse.
- `{"type":1,"severity":1}`.
- `{"beneficiary":1}`.
- `{"incidentDate":-1}`.
- `{"status":1}`.
- `{"location":"2dsphere"}`.
- `{"verified":1}`.

## RecoveryProgram · `recoveryprograms`

| Path | Type | Constraints and references |
|---|---|---|
| `name` | String | required |
| `service` | String | required · housing, livelihood, psychological, medical, financial, education, legal |
| `district` | String |  |
| `createdBy` | ObjectId | required · → User |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Declared indexes beyond the primary key

- `{"name":1,"service":1,"district":1}` unique.

## Resource · `resources`

| Path | Type | Constraints and references |
|---|---|---|
| `name` | String | required |
| `type` | String | required · food, water, shelter, medicine, clothing, hygiene, equipment, cash, other |
| `subType` | String |  |
| `description` | String |  |
| `quantity` | Number | required |
| `unit` | String | required |
| `reservations` | Array of subdocuments |  |
| `reservations[].beneficiary` | ObjectId | required · → Beneficiary |
| `reservations[].quantity` | Number | required |
| `reservedQuantity` | Number |  |
| `distributedQuantity` | Number |  |
| `minimumStock` | Number |  |
| `unitValue` | Number |  |
| `currency` | String |  |
| `totalValue` | Number |  |
| `storageLocation.warehouseId` | String |  |
| `storageLocation.warehouseName` | String |  |
| `storageLocation.section` | String |  |
| `storageLocation.shelf` | String |  |
| `location.type` | String | Point |
| `location.coordinates` | Array of Number |  |
| `donor` | ObjectId | → User |
| `donorName` | String |  |
| `donationBatch` | String |  |
| `donationDate` | Date |  |
| `receivedDate` | Date |  |
| `expiryDate` | Date |  |
| `condition` | String | new, good, fair, damaged, expired |
| `status` | String | available, reserved, in_transit, distributed, depleted, damaged |
| `priority` | String | critical, high, medium, low |
| `addedBy` | ObjectId | required · → User |
| `lastUpdatedBy` | ObjectId | → User |
| `notes` | String |  |
| `images` | Array of String |  |
| `tags` | Array of String |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Declared indexes beyond the primary key

- `{"type":1,"status":1}`.
- `{"reservations.beneficiary":1}`.
- `{"donor":1}`.
- `{"expiryDate":1}`.
- `{"status":1,"priority":-1}`.
- `{"location":"2dsphere"}`.
- `{"name":"text","description":"text","tags":"text"}`.

## SyncQueue · `syncqueues`

| Path | Type | Constraints and references |
|---|---|---|
| `offlineId` | String | required |
| `recordType` | String | required · beneficiary, aid_log, loss, resource, other |
| `payload` | Mixed | required |
| `userId` | ObjectId | required · → User |
| `deviceId` | String |  |
| `deviceInfo.userAgent` | String |  |
| `deviceInfo.platform` | String |  |
| `deviceInfo.appVersion` | String |  |
| `createdOfflineAt` | Date | required |
| `receivedAt` | Date |  |
| `status` | String | pending, processing, completed, failed, duplicate |
| `priority` | Number |  |
| `attempts` | Number |  |
| `maxAttempts` | Number |  |
| `processedAt` | Date |  |
| `processingTime` | Number |  |
| `createdRecordId` | ObjectId |  |
| `resultMessage` | String |  |
| `error.message` | String |  |
| `error.stack` | String |  |
| `error.code` | String |  |
| `payloadHash` | String |  |
| `duplicateOf` | ObjectId | → SyncQueue |
| `hasConflict` | Boolean |  |
| `conflictDetails.conflictType` | String |  |
| `conflictDetails.existingRecordId` | ObjectId |  |
| `conflictDetails.resolution` | String |  |
| `conflictDetails.resolvedBy` | ObjectId |  |
| `conflictDetails.resolvedAt` | Date |  |
| `batchId` | String |  |
| `batchSize` | Number |  |
| `batchPosition` | Number |  |
| `nextRetryAt` | Date |  |
| `expiresAt` | Date |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Declared indexes beyond the primary key

- `{"userId":1,"status":1}`.
- `{"status":1,"priority":-1,"receivedAt":1}`.
- `{"offlineId":1,"recordType":1}` unique.
- `{"batchId":1,"batchPosition":1}`.
- `{"expiresAt":1}`.

## User · `users`

| Path | Type | Constraints and references |
|---|---|---|
| `name` | String | required |
| `email` | String | required |
| `password` | String | required |
| `role` | String | field_worker, ngo, admin, donor |
| `phone` | String |  |
| `organization` | String |  |
| `isActive` | Boolean |  |
| `lastLogin` | Date |  |
| `createdAt` | Date |  |
| `updatedAt` | Date |  |

Declared indexes beyond the primary key

- `{"email":1}` unique.
