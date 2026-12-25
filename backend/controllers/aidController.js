module.exports = {
  ...require('../src/modules/distribution/aid.controller'),
  distributeRecord: require('../src/modules/distribution/aid.service').distribute
};
