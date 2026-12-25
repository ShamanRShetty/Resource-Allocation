module.exports = {
  ...require('../src/modules/households/beneficiary.controller'),
  registerRecord: require('../src/modules/households/beneficiary.service').register
};
