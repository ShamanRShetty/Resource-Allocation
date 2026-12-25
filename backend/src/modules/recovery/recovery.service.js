const { validateReport } = require('./recovery.validator');
const { point, transaction, reject } = require('../../shared/database/relief');
const Program = require('./RecoveryProgram.model');
const Loss = require('./Loss.model');
const Beneficiary = require('../households/Beneficiary.model');
const Ledger = require('../audit/Ledger.model');
async function report({ body, user }) {
  validateReport(body);
  return transaction(async () => {
    const household = await Beneficiary.findOne({ _id: body.beneficiaryId, ...Beneficiary.activeFilter() });
    if (!household) reject(404, 'Select a registered household');
    const { type, description, severity, offlineId, recoveryNeeds } = body;
    const incidentDate = new Date(body.incidentDate || Date.now());
    if (!(incidentDate <= new Date())) reject(400, 'Invalid incident date');
    const loss = await Loss.create({
      type,
      description,
      severity,
      incidentDate,
      offlineId,
      recoveryNeeds,
      beneficiary: household.id,
      reportedBy: user.id,
      location: point(body.latitude, body.longitude)
    });
    household.losses.push({ type, description, date: incidentDate });
    await household.updateVulnerabilityScore();
    await Ledger.addBlock('system_event', { lossId: loss.id, status: loss.status }, user.id, 'Loss reported');
    return { success: true, loss };
  });
}

exports.report = report;

exports.createProgram = async ({ body, user }) => {
  const { name, service, district } = body;
  const program = await Program.create({ name, service, district, createdBy: user.id });
  return { program };
};

exports.listCases = async ({ user }) => {
  const cases = await Loss.find(user.role === 'field_worker' ? { reportedBy: user.id } : {})
    .populate('beneficiary', 'name address.district')
    .sort('-updatedAt')
    .limit(200)
    .lean();
  const programs = await Program.find().select('name district service').sort('name').lean();
  for (const record of cases) {
    const district = record.beneficiary?.address?.district?.trim().toLowerCase();
    record.matches = programs.filter(
      (p) =>
        record.recoveryNeeds?.includes(p.service) && (!p.district || p.district.toLowerCase() === district)
    );
  }
  return { cases };
};

exports.updateCase = (input) =>
  transaction(async () => {
    const { recoveryStatus, program } = input.body;
    const loss = await Loss.findById(input.params.id);
    if (!loss) reject(404, 'Case not found');
    if (typeof program !== 'string' || !program.trim() || !recoveryStatus)
      reject(400, 'Specify a program and progress');
    loss.program = program;
    loss.recoveryStatus = recoveryStatus;
    loss.status = recoveryStatus === 'fully_recovered' ? 'closed' : 'under_review';
    await loss.save();
    await Ledger.addBlock(
      'system_event',
      { lossId: loss.id, recoveryStatus, program },
      input.user.id,
      'Recovery updated'
    );
    return { success: true, loss };
  });
