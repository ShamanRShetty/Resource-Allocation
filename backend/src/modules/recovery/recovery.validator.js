const { z, identifier, validate } = require('../../shared/validation');
const report = z.looseObject({ beneficiaryId: identifier });
exports.validateReport = (body) => validate(report, body, 'Select a registered household');
