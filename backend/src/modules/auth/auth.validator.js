const { z, validate, nonBlank } = require('../../shared/validation');
const credentials = z.looseObject({ email: nonBlank, password: z.string().min(1) });
const account = credentials.extend({ name: nonBlank, role: z.string().optional() });
exports.signup = (body) => validate(account, body, 'Please provide name, email, and password');
exports.login = (body) => validate(credentials, body, 'Please provide email and password');
