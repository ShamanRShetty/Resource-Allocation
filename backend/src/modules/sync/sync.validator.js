const { z, validate, nonBlank } = require('../../shared/validation');
// Validate each operation independently so one invalid record cannot reject the entire batch.
const batch = z.looseObject({ records: z.array(z.unknown()).min(1).max(100) });
const record = z.looseObject({ offlineId: nonBlank, recordType: z.string(), data: z.looseObject({}) });
exports.validateBatch = (body) => validate(batch, body, 'Send 1–100 records');
exports.isRecord = (value) => record.safeParse(value).success;
