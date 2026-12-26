const User = require('./User.model');

exports.findByEmail = (email, { includePassword = false } = {}) => {
  const query = User.findOne({ email: email.toLowerCase() });
  return includePassword ? query.select('+password +factor') : query;
};
