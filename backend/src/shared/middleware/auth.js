const jwt = require('jsonwebtoken');
const { AppError } = require('../errors');
const User = require('../../modules/auth/User.model');
const { memberRoles } = require('../../modules/auth/permissions');
const { models } = require('../../modules/operations/models');

exports.protect = async (req, res, next) => {
  try {
    const header = req.get('Authorization');
    if (!header?.startsWith('Bearer ')) throw new AppError(401, 'Sign in required');
    const decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET, {
      algorithms: ['HS256'],
      maxAge: '15m'
    });
    const account = await User.findById(decoded.id);
    if (!account || !decoded.jti || decoded.v !== account.sessionVersion)
      throw new AppError(401, 'Session revoked');
    if (!account.isActive) throw new AppError(403, 'Account has been deactivated');
    const profile = account.getPublicProfile();
    req.user = { ...profile, id: account._id, sessionVersion: decoded.v };
    const scoped =
      account.scopedOnly || (memberRoles.includes(account.role) && account.role !== 'field_worker');
    if (
      !['/api/auth', '/api/operations', '/api/dashboard'].includes(req.baseUrl) &&
      profile.role !== 'admin' &&
      (scoped || (await models.memberships.exists({ user: account.id })))
    )
      throw new AppError(403, 'Select an authorized response in Operations');
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    if (err instanceof jwt.JsonWebTokenError) return next(new AppError(401, 'Invalid or expired session'));
    next(err);
  }
};
