const { Work, context, verify } = require('./work');
const { models: m } = require('../operations/models');
const { id } = require('../operations/validation');
const { reject } = require('../../shared/errors');
const Resource = require('../inventory/Resource.model');
const { Types } = require('mongoose');
const { z } = require('zod');
const filters = z.object({
  response: id.optional(),
  camp: id.optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  detail: z.string().max(60).optional(),
  search: z.string().trim().max(256).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1)
});
const available = {
  $max: [
    0,
    {
      $subtract: [
        { $subtract: ['$quantity', { $ifNull: ['$reservedQuantity', 0] }] },
        { $ifNull: ['$distributedQuantity', 0] }
      ]
    }
  ]
};
const stockFields = {
  name: 1,
  unit: 1,
  quantity: 1,
  reservedQuantity: 1,
  distributedQuantity: 1,
  available: 1,
  expiryDate: 1
};
module.exports = async function summary({ query, user }) {
  const parsed = filters.strict().safeParse(query);
  if (!parsed.success) reject(400, 'Invalid dashboard filters');
  const { response, camp, from, to, detail, page, search } = parsed.data;
  if (from && to && from > to) reject(400, 'Start must precede end');
  const range =
    from || to
      ? { ...(from && { $gte: new Date(from) }), ...(to && { $lte: new Date(to + 'T23:59:59.999Z') }) }
      : null;
  const date = (key) => (range ? { [key]: range } : {});
  const result = { metrics: [], records: [], allowed: [] };
  const jobs = [];
  // Bind each drill-down to the same match pipeline as its metric.
  function metric(label, Model, stages, projection, sum = 1, sort = { _id: -1 }) {
    if (detail && detail !== label) return;
    const item = { label };
    result.metrics.push(item);
    jobs.push(
      (async () => {
        const [data] = await Model.aggregate([
          ...stages,
          {
            $facet: {
              total: [{ $group: { _id: null, value: { $sum: sum } } }],
              ...(detail && {
                rows: [{ $sort: sort }, { $skip: (page - 1) * 20 }, { $limit: 21 }, { $project: projection }]
              })
            }
          }
        ]);
        item.value = data.total[0]?.value ?? 0;
        if (detail) {
          result.more = data.rows.length > 20;
          result.records = data.rows.slice(0, 20);
        }
      })()
    );
  }
  async function finish() {
    if (detail && !result.metrics.length) reject(403, 'Report unavailable');
    await Promise.all(jobs);
    return result;
  }
  if (user.role === 'donor') {
    if (response || camp) reject(403, 'Personal history only');
    result.role = 'donor';
    const donated = [{ $match: { donor: user.id, ...date('createdAt') } }, { $set: { available } }];
    const projection = {
      name: 1,
      unit: 1,
      quantity: 1,
      distributedQuantity: 1,
      createdAt: 1,
      status: 1,
      totalValue: 1,
      currency: 1
    };
    metric('Donation history', Resource, donated, projection);
    metric(
      'Contributions (USD)',
      Resource,
      [...donated, { $match: { currency: 'USD' } }],
      projection,
      '$totalValue'
    );
    metric(
      'Supplies distributed',
      Resource,
      [...donated, { $match: { distributedQuantity: { $gt: 0 } } }],
      projection
    );
    metric(
      'Awaiting distribution',
      Resource,
      [...donated, { $match: { $expr: { $gt: ['$quantity', '$distributedQuantity'] } } }],
      projection
    );
    return finish();
  }
  const { rows, scope, allowed, role } = await context(user, response);
  Object.assign(result, { role, allowed });
  const manager = ['disaster_admin', 'ngo_coordinator'].includes(role);
  const field = role === 'field_worker';
  const inventory = role === 'warehouse_manager';
  const auditor = role === 'auditor';
  const site = camp ? { camp: new Types.ObjectId(camp) } : {};
  const active = { ...scope, archivedAt: null };
  if (camp && !(await m.camps.exists({ ...active, _id: camp }))) reject(404, 'Camp unavailable');
  result.camps = await m.camps.find(active, 'name').sort({ name: 1 }).limit(100);
  const stock = [
    { $match: active },
    {
      $set: {
        available: {
          $cond: [
            {
              $or: [
                { $in: ['$condition', ['expired', 'damaged']] },
                { $in: ['$status', ['damaged', 'in_transit', 'distributed']] },
                {
                  $and: [
                    { $ne: [{ $ifNull: ['$expiryDate', null] }, null] },
                    { $lte: ['$expiryDate', new Date()] }
                  ]
                }
              ]
            },
            0,
            available
          ]
        }
      }
    }
  ];
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const events = { ...scope, ...site, ...date('at') };
  const join = [
    { $lookup: { from: Work.collection.name, localField: '_id', foreignField: 'parent', as: 'resolution' } },
    { $set: { status: { $ifNull: [{ $first: '$resolution.kind' }, 'open'] } } }
  ];
  const log = (label, filter = {}, open = false, base = events) => {
    const stages = [
      { $match: { ...base, ...filter } },
      ...join,
      {
        $set: {
          status: {
            $switch: {
              branches: [
                { case: { $eq: ['$status', 'complete'] }, then: 'completed' },
                { case: { $eq: ['$status', 'receive'] }, then: 'delivered' },
                { case: { $eq: ['$status', 'approve'] }, then: 'approved' },
                { case: { $eq: ['$status', 'resolve'] }, then: 'resolved' },
                { case: { $eq: ['$status', 'review'] }, then: 'reviewed' },
                {
                  case: {
                    $in: [
                      '$kind',
                      ['complete', 'verify', 'receive', 'approve', 'resolve', 'review', 'distribute']
                    ]
                  },
                  then: 'recorded'
                }
              ],
              default: '$status'
            }
          }
        }
      }
    ];
    if (open) stages.push({ $match: { status: 'open' } });
    metric(label, Work, stages, {
      kind: 1,
      at: 1,
      quantity: 1,
      status: 1,
      ...(!auditor && { note: 1 }),
      camp: 1,
      ...(role === 'volunteer' ? {} : { actor: 1, household: 1, resource: 1, parent: 1 })
    });
  };
  if (manager || field) {
    const hh = { ...active, ...site, ...date('createdAt') };
    const fields = {
      name: 1,
      householdId: 1,
      familySize: 1,
      verified: 1,
      aidReceived: 1,
      vulnerabilityScore: 1,
      createdAt: 1
    };
    const households = (label, where = {}, sum) =>
      metric(label, m.households, [{ $match: { ...hh, ...where } }], fields, sum);
    households('Registered households', search ? { householdId: search } : {});
    if (manager) {
      households('Affected population', {}, '$familySize');
      households('Served', { aidReceived: true });
      households('Unserved', { aidReceived: { $ne: true } });
      households('Critical cases', { vulnerabilityScore: { $gte: 80 } });
      households('Pending verification', { $or: [{ verified: { $ne: true } }, { reviewRequested: true }] });
      const camps = [{ $match: { ...active, ...(camp && { _id: site.camp }) } }];
      for (const [label, sum] of [
        ['Assigned camps', 1],
        ['Camp occupancy', '$occupancy'],
        ['Capacity', '$capacity']
      ])
        metric(label, m.camps, camps, { name: 1, occupancy: 1, capacity: 1, status: 1 }, sum);
      metric(
        'Active disasters',
        m.disasters,
        [{ $match: { _id: { $in: rows.map((r) => r.disaster._id) }, status: 'active', archivedAt: null } }],
        { name: 1, phase: 1 }
      );
      log('Resource requests', { kind: 'request' });
      log('Pending approvals', { kind: 'request' }, true);
      log('Field worker activity', { role: 'field_worker' });
      metric(
        'Field registrations',
        m.households,
        [
          { $match: hh },
          {
            $lookup: {
              from: m.memberships.collection.name,
              localField: 'registeredBy',
              foreignField: 'user',
              as: 'staff'
            }
          },
          { $match: { staff: { $elemMatch: { ...active, role: { $in: ['worker', 'field_worker'] } } } } }
        ],
        { ...fields, registeredBy: 1 }
      );
      log('Recent activity');
      log('Open incidents', { kind: { $in: ['damage', 'emergency', 'discrepancy'] } }, true);
      log('Duplicate reviews', { kind: 'duplicate' }, true);
      log('Active shipments', { kind: { $in: ['incoming', 'outgoing'] } }, true);
      if (!detail && allowed.includes('task'))
        result.volunteers = await m.memberships
          .find({ ...active, role: 'volunteer' }, 'user')
          .populate('user', 'name')
          .limit(100);
    }
    if (field) {
      log('My actions today', { actor: user.id, at: { $gte: today } }, false, { ...scope, ...site });
      metric(
        'My registrations today',
        m.households,
        [{ $match: { ...active, ...site, registeredBy: user.id, createdAt: { $gte: today } } }],
        fields
      );
    }
  }
  if (manager || inventory || field) {
    const supplies = (label, match) => metric(label, m.resources, [...stock, { $match: match }], stockFields);
    supplies('Available inventory', { available: { $gt: 0 } });
    if (manager || inventory) {
      if (!detail && allowed.includes('incoming'))
        result.warehouses = await m.warehouses.find({ ...active, status: 'open' }, 'name').limit(100);
      supplies('Low stock', { $expr: { $lte: ['$available', '$minimumStock'] } });
      supplies('Reserved stock', { reservedQuantity: { $gt: 0 } });
      supplies('Expiring in 30 days', {
        expiryDate: { $gte: now, $lte: new Date(+now + 30 * 86400000) },
        available: { $gt: 0 }
      });
      log('Incoming shipments', { kind: 'incoming' }, true);
      log('Outgoing dispatches', { kind: 'outgoing' }, true);
      metric('Stock movements', m.movements, [{ $match: { ...active, ...date('timestamp') } }], {
        movementType: 1,
        quantity: 1,
        timestamp: 1,
        resource: 1,
        source: 1,
        destination: 1
      });
      const demand = [
        { $match: { ...events, kind: 'request' } },
        ...join,
        { $match: { status: 'open' } },
        { $group: { _id: '$resource', demand: { $sum: '$quantity' } } },
        {
          $lookup: {
            from: m.resources.collection.name,
            let: { rid: '$_id' },
            pipeline: [...stock, { $match: { $expr: { $eq: ['$_id', '$$rid'] } } }],
            as: 'supply'
          }
        },
        {
          $set: {
            available: { $ifNull: [{ $first: '$supply.available' }, 0] },
            name: { $first: '$supply.name' },
            unit: { $first: '$supply.unit' }
          }
        }
      ];
      metric(
        'Resource shortages',
        Work,
        [...demand, { $match: { $expr: { $gt: ['$demand', '$available'] } } }],
        { name: 1, demand: 1, available: 1, unit: 1 }
      );
      if (!detail)
        result.demand = await Work.aggregate([
          ...demand,
          { $sort: { demand: -1 } },
          { $limit: 12 },
          { $unset: 'supply' }
        ]);
    }
    if (!detail && allowed.includes('distribute'))
      result.resources = await m.resources.aggregate([
        ...stock,
        { $sort: { name: 1 } },
        { $limit: 100 },
        { $project: stockFields }
      ]);
  }
  if (role === 'volunteer') log('Assigned tasks', { kind: 'task', assignee: user.id });
  if (auditor) {
    log('Audit events');
    log('Unresolved discrepancies', { kind: 'discrepancy' }, true);
    log('Duplicate reviews', { kind: 'duplicate' }, true);
    if (!detail) result.ledger = await verify(scope);
  }
  return finish();
};
