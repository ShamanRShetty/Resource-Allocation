const mongoose = require('mongoose');
const crypto = require('node:crypto');
const { z } = require('zod');
const User = require('./User.model');
const { reject } = require('../../shared/errors');
const { memberRoles, canonical } = require('./permissions');
const { enroll, verify } = require('./factors');
const Ticket = mongoose.model(
  'AccountTicket',
  new mongoose.Schema({
    digest: { type: String, unique: true },
    email: String,
    role: String,
    name: String,
    user: mongoose.Schema.Types.ObjectId,
    version: Number,
    expires: { type: Date, expires: 0 },
    used: Date
  })
);
const Event = mongoose.model(
  'SecurityEvent',
  new mongoose.Schema({
    actor: mongoose.Schema.Types.ObjectId,
    target: mongoose.Schema.Types.ObjectId,
    action: String,
    status: Number,
    at: { type: Date, default: Date.now, index: true }
  })
);
function audit(req, res, next) {
  const base = req.baseUrl;
  res.set('Cache-Control', 'no-store');
  res.on('finish', () => {
    if (req.method === 'GET' && res.statusCode < 400) return;
    const key = req.params.id || req.params.key || res.locals.target;
    Event.create({
      actor: req.user?.id || res.locals.actor,
      target: mongoose.isObjectIdOrHexString(key) ? key : undefined,
      action:
        req.method +
        ' ' +
        base +
        (req.route?.path || 'denied') +
        (req.params.kind === 'memberships' ? ' memberships' : ''),
      status: res.statusCode
    }).catch(() => console.error('Security event write failed'));
  });
  next();
}
function policy(password) {
  if (
    typeof password !== 'string' ||
    password.trim().length < 12 ||
    Buffer.byteLength(password) > 72 ||
    new Set(password).size < 5 ||
    /^(password|123456|qwerty|resiliencehub)/i.test(password)
  )
    reject(
      400,
      'Use a unique passphrase of 12 or more characters, at most 72 bytes, without common prefixes'
    );
}
const digest = (code) => crypto.createHash('sha256').update(code).digest('hex');
async function issue({ body, params }) {
  let fields;
  if (params.id) {
    const target = await User.findOne({ _id: params.id, isActive: true });
    if (!target) reject(404, 'Active user required');
    fields = { user: target.id, version: target.sessionVersion };
  } else {
    const parsed = z
      .strictObject({
        name: z.string().trim().min(1).max(100),
        email: z.email().toLowerCase(),
        role: z.enum([...memberRoles, 'donor', 'super_admin'])
      })
      .safeParse(body);
    if (!parsed.success) reject(400, 'Invalid invitation');
    fields = parsed.data;
    if (await User.exists({ email: fields.email })) reject(409, 'Account already exists');
  }
  const code = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + (params.id ? 15 : 1440) * 60000);
  await Ticket.create({ ...fields, digest: digest(code), expires });
  return { code, expires };
}
async function redeem({ body }) {
  const { code, password } = body || {};
  policy(password);
  if (typeof code !== 'string' || code.length !== 43) reject(400, 'Invalid or expired code');
  return mongoose.connection.transaction(async (session) => {
    const ticket = await Ticket.findOneAndUpdate(
      { digest: digest(code), used: null, expires: { $gt: new Date() } },
      { used: new Date() },
      { session }
    );
    if (!ticket) reject(400, 'Invalid or expired code');
    if (ticket.user) {
      const user = await User.findOne({ _id: ticket.user, isActive: true }).session(session);
      if (!user || user.sessionVersion !== ticket.version) reject(400, 'Reset expired');
      user.password = password;
      user.$inc('sessionVersion', 1);
      await user.save({ session });
    } else {
      const { name, email, role } = ticket;
      await new User({ name, email, password, role, scopedOnly: memberRoles.includes(role) }).save({
        session
      });
    }
    return { success: true };
  });
}
async function factor({ user, body, params }) {
  if (!['super_admin', 'disaster_admin'].includes(canonical(user.role)))
    reject(403, 'Administrator required');
  const account = await User.findById(user.id).select('+password +factor +pendingFactor');
  if (typeof body?.password !== 'string' || !(await account.matchPassword(body.password)))
    reject(400, 'Incorrect current password');
  if (params.action === 'start' && !account.factor) {
    const { secret, sealed } = enroll(account);
    account.pendingFactor = sealed;
    await account.save();
    return { secret };
  }
  if (params.action === 'confirm' && account.pendingFactor && !account.factor)
    await verify(account, body.code, true);
  else if (params.action === 'disable' && account.factor) {
    await verify(account, body.code);
    await User.updateOne(
      { _id: user.id, factor: account.factor },
      { $unset: { factor: 1, pendingFactor: 1, lastStep: 1 }, $inc: { sessionVersion: 1 } }
    );
  } else reject(400, 'Invalid enrollment state');
  return { success: true };
}
module.exports = { audit, policy, issue, redeem, factor, Event };
