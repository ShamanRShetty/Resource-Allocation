module.exports = {
  ...require('../src/modules/logistics/logistics.controller'),
  ...require('../src/modules/allocation/allocation.controller'),
  getInventory: require('../src/modules/inventory/inventory.controller').getInventory
};
