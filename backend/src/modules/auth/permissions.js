const { AppError } = require('../../shared/errors');
// Legacy names remain valid. Account roles never confer an operational grant by themselves.
const aliases = {
  admin: 'super_admin',
  ngo: 'ngo_coordinator',
  manager: 'ngo_coordinator',
  worker: 'field_worker',
  observer: 'auditor'
};
const canonical = (role) => (Object.hasOwn(aliases, role) ? aliases[role] : role);
const sites = ['camps', 'warehouses'];
const stock = [...sites, 'resources', 'movements'];
const all = [...stock, 'households', 'members', 'assessments', 'cases'];
const matrix = {
  super_admin: { platform: ['accounts', 'catalog', 'audit'], read: [], write: [] },
  disaster_admin: { read: all, write: all },
  ngo_coordinator: { read: all, write: all },
  field_worker: { read: [...sites, 'households', 'resources'], write: ['households', 'camps'] },
  warehouse_manager: { read: stock, write: ['warehouses', 'resources', 'movements'] },
  volunteer: { read: ['camps'], write: [] },
  auditor: { read: [...stock, 'households'], write: [] },
  donor: { read: [], write: [] }
};
const memberRoles = Object.keys(matrix).filter((r) => matrix[r].read.length);
const managers = ['manager', 'ngo_coordinator', 'disaster_admin', 'warehouse_manager'];
function grants(member) {
  const role = matrix[canonical(member.role)];
  return { read: role?.read || [], write: member.access === 'write' ? role?.write || [] : [] };
}
const platform = (role, action) => matrix[canonical(role)]?.platform?.includes(action) === true;
function permit(action) {
  return (req, res, next) =>
    platform(req.user.role, action) ? next() : next(new AppError(403, 'Insufficient permission'));
}
module.exports = { matrix, memberRoles, canonical, managers, grants, platform, permit };
