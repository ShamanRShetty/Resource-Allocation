const router = require('express').Router();
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleCheck');
const { endpoint, point, transaction, reject } = require('../utils/relief');
const Program = require('../models/RecoveryProgram');
const Loss = require('../models/Loss');
const Beneficiary = require('../models/Beneficiary');
const Ledger = require('../models/Ledger');

router.use(protect, authorize('field_worker', 'ngo', 'admin'));

async function report({ body, user }) {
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
    await Ledger.addBlock(
      'system_event',
      { lossId: loss.id, status: loss.status },
      user.id,
      'Loss reported'
    );
    return { success: true, loss };
  });
}

router.post('/', endpoint(report));
router.post(
  '/programs',
  authorize('ngo', 'admin'),
  endpoint(async ({ body, user }) => {
    const { name, service, district } = body;
    const program = await Program.create({ name, service, district, createdBy: user.id });
    return { program };
  })
);

router.get(
  '/',
  endpoint(async ({ user }) => {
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
          record.recoveryNeeds?.includes(p.service) &&
          (!p.district || p.district.toLowerCase() === district)
      );
    }
    return { cases };
  }, 200)
);

router.patch(
  '/:id',
  authorize('ngo', 'admin'),
  endpoint(
    (req) =>
      transaction(async () => {
        const { recoveryStatus, program } = req.body;
        const loss = await Loss.findById(req.params.id);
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
          req.user.id,
          'Recovery updated'
        );
        return { success: true, loss };
      }),
    200
  )
);

module.exports = { router, report };
