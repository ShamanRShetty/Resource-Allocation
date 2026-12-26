const { TOTP, Secret } = require('otpauth');
const crypto = require('node:crypto');
const { reject } = require('../../shared/errors');
const User = require('./User.model');
function key() {
  const bytes = Buffer.from(process.env.MFA_KEY || '', 'base64');
  if (bytes.length !== 32) reject(503, 'Administrator MFA key unavailable');
  return bytes;
}
function enroll(user) {
  const secret = new Secret({ size: 20 }).base32;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(user.id));
  const data = Buffer.concat([cipher.update(secret), cipher.final()]);
  return { secret, sealed: Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64') };
}
async function verify(user, code, pending = false) {
  const value = Buffer.from(pending ? user.pendingFactor : user.factor, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), value.subarray(0, 12));
  decipher.setAAD(Buffer.from(user.id));
  decipher.setAuthTag(value.subarray(12, 28));
  const secret = Buffer.concat([decipher.update(value.subarray(28)), decipher.final()]).toString();
  const totp = new TOTP({ secret });
  const timestamp = Date.now();
  const delta =
    typeof code === 'string' && /^\d{6}$/.test(code)
      ? totp.validate({ token: code, timestamp, window: 1 })
      : null;
  if (delta === null) reject(401, 'Authenticator code required or invalid');
  const step = totp.counter({ timestamp }) + delta;
  const filter = {
    _id: user.id,
    sessionVersion: user.sessionVersion || { $in: [null, 0] },
    [pending ? 'pendingFactor' : 'factor']: pending ? user.pendingFactor : user.factor
  };
  if (!pending) filter.$or = [{ lastStep: { $lt: step } }, { lastStep: null }];
  const update = pending
    ? {
        $set: { factor: user.pendingFactor, lastStep: step },
        $unset: { pendingFactor: 1 },
        $inc: { sessionVersion: 1 }
      }
    : { $set: { lastStep: step } };
  if (!(await User.updateOne(filter, update)).matchedCount) reject(401, 'Code expired or already used');
}
module.exports = { enroll, verify };
