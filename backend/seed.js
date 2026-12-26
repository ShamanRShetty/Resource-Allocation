/**
 * Database Seed Script - INDIA VERSION (Odisha Cyclone Response)
 * Realistic locations in cyclone-affected coastal Odisha
 */

const mongoose = require('mongoose');
const { distribute: distributeRecord } = require('./src/modules/distribution/aid.service');
const { report } = require('./src/modules/recovery/recovery.service');

// Import models
const User = require('./models/User');
const Beneficiary = require('./models/Beneficiary');
const Resource = require('./models/Resource');
const Ledger = require('./models/Ledger');

// Indian Realistic Locations - Cyclone-affected coastal Odisha
const indianBeneficiaryBases = [
  // Puri District (near Konark, Chilika)
  [85.8200, 19.8135], [85.8312, 19.8240], [85.8100, 19.8000],
  // Ganjam District (Gopalpur, Chatrapur)
  [84.9000, 19.3500], [84.9200, 19.3800], [84.8800, 19.3200],
  // Kendrapara District (near Paradip port)
  [86.6500, 20.3000], [86.6800, 20.3200],
  // Jagatsinghpur (Erasama - worst hit in 1999 supercyclone)
  [86.4000, 20.2500], [86.4200, 20.2700]
];

// Add small random offset (±1.5km) for natural clustering
const getIndianLocation = (index) => {
  const base = indianBeneficiaryBases[index % indianBeneficiaryBases.length];
  const offset = 0.015; // ~1.5km
  const lng = base[0] + (Math.random() - 0.5) * offset;
  const lat = base[1] + (Math.random() - 0.5) * offset;
  return {
    type: "Point",
    coordinates: [parseFloat(lng.toFixed(6)), parseFloat(lat.toFixed(6))]
  };
};

// Warehouse in Bhubaneswar (capital & logistics hub)
const warehouseCoordinates = [85.8245, 20.2961]; // Biju Patnaik International Airport area

// Create test users (unchanged)
const createUsers = async () => {
  console.log('Creating test users...');
  const users = [
    { name: 'Admin User', email: 'admin@test.com', password: require('node:crypto').randomUUID(), role: 'admin', phone: '+919876543210', organization: 'Odisha Disaster Response HQ' },
    { name: 'Field Worker', email: 'field@test.com', password: require('node:crypto').randomUUID(), role: 'field_worker', phone: '+919876543211', organization: 'Relief Team Odisha' },
    { name: 'NGO Manager', email: 'ngo@test.com', password: require('node:crypto').randomUUID(), role: 'ngo', phone: '+919876543212', organization: 'Odisha Relief Network' },
    { name: 'Donor User', email: 'donor@test.com', password: require('node:crypto').randomUUID(), role: 'donor', phone: '+919876543213', organization: 'India Cares Foundation' }
  ];
  const createdUsers = await User.create(users);
  console.log(`Created ${createdUsers.length} users`);
  return createdUsers;
};

// Create test beneficiaries - NOW WITH REAL INDIAN LOCATIONS
const createBeneficiaries = async (fieldWorkerId) => {
  console.log('Creating test beneficiaries (Odisha, India)...');

  const names = ['Asha Das', 'Mohan Sahu', 'Kavita Nayak', 'Rohan Behera', 'Nila Patra',
    'Suraj Rao', 'Mira Jena', 'Amit Sethy', 'Priya Mishra', 'Suman Panda'];
  const districts = ['Puri', 'Puri', 'Puri', 'Ganjam', 'Ganjam', 'Ganjam',
    'Kendrapara', 'Kendrapara', 'Jagatsinghpur', 'Jagatsinghpur'];
  const villages = ['Satapada', 'Gopalpur', 'Rajnagar', 'Erasama', 'Kakatpur', 'Astaranga', 'Parikud', 'Mahakalapada'];
  const needTypes = ['food', 'water', 'shelter', 'medicine', 'clothing'];
  const priorities = ['critical', 'high', 'medium', 'low'];

  const beneficiaries = [];

  for (let i = 1; i <= 10; i++) {
    beneficiaries.push({
      name: names[i - 1],
      notes: 'Synthetic training household',
      age: 25 + Math.floor(Math.random() * 45),
      gender: i % 2 === 0 ? 'male' : 'female',
      nationalId: `SAMPLE-${String(i).padStart(3, '0')}`,
      familySize: 3 + Math.floor(Math.random() * 6),
      dependents: Math.floor(Math.random() * 4),
      address: {
        village: villages[i % villages.length] + ` Village`,
        block: 'Cyclone-Affected Block',
        district: districts[i - 1],
        state: 'Odisha',
        pincode: '754000',
        country: 'India'
      },
      location: getIndianLocation(i - 1),
      needs: [
        {
          type: needTypes[i % 5],
          priority: priorities[i % 4],
          quantity: 1 + Math.floor(Math.random() * 10),
          description: `Urgent need for ${needTypes[i % 5]} after cyclone`
        }
      ],
      registeredBy: fieldWorkerId,
      verified: i <= 6
    });
  }

  const created = [];
  for (const fields of beneficiaries) {
    const household = new Beneficiary(fields);
    await household.updateVulnerabilityScore();
    await Ledger.addBlock('beneficiary_registration', {
      beneficiaryId: household.id, registeredBy: fieldWorkerId, timestamp: new Date()
    }, fieldWorkerId, 'Sample household registered');
    created.push(household);
  }
  console.log(`Created ${created.length} beneficiaries in Odisha, India`);
  return created;
};

// Create test resources (updated warehouse location)
const createResources = async (donorId, adminId) => {
  console.log('Creating test resources (Bhubaneswar Warehouse)...');

  const resources = [
    {
      name: 'Rice Bags (50kg)',
      type: 'food',
      subType: 'Dry Ration',
      description: '50kg rice bags for family relief kits',
      quantity: 800,
      unit: 'bags',
      unitValue: 2500,
      minimumStock: 100,
      donor: donorId,
      donorName: 'Sample inventory',
      storageLocation: { warehouseId: 'WH-BBSR-01', warehouseName: 'Bhubaneswar Central Warehouse', section: 'Food', shelf: 'A1' },
      location: { type: 'Point', coordinates: warehouseCoordinates },
      addedBy: adminId,
      status: 'available'
    },
    {
      name: 'Tarpaulin Sheets',
      type: 'shelter',
      subType: 'Temporary Shelter',
      description: 'Heavy-duty waterproof tarpaulins',
      quantity: 1200,
      unit: 'sheets',
      unitValue: 800,
      minimumStock: 200,
      donor: donorId,
      storageLocation: { warehouseId: 'WH-BBSR-01', warehouseName: 'Bhubaneswar Central Warehouse', section: 'Shelter', shelf: 'B2' },
      location: { type: 'Point', coordinates: warehouseCoordinates },
      addedBy: adminId,
      status: 'available'
    },
    {
      name: 'Drinking Water Pouches',
      type: 'water',
      subType: 'Packaged Water',
      description: '500ml water pouches (pack of 12)',
      quantity: 5000,
      unit: 'packs',
      unitValue: 120,
      minimumStock: 500,
      donor: donorId,
      storageLocation: { warehouseId: 'WH-BBSR-01', warehouseName: 'Bhubaneswar Central Warehouse', section: 'Water', shelf: 'C1' },
      location: { type: 'Point', coordinates: warehouseCoordinates },
      addedBy: adminId,
      status: 'available'
    },
    {
      name: 'Hygiene Kits',
      type: 'hygiene',
      subType: 'Sanitation',
      description: 'Soap, sanitizer, masks, sanitary pads',
      quantity: 600,
      unit: 'kits',
      unitValue: 450,
      minimumStock: 100,
      donor: donorId,
      storageLocation: { warehouseId: 'WH-BBSR-01', warehouseName: 'Bhubaneswar Central Warehouse', section: 'Hygiene', shelf: 'D3' },
      location: { type: 'Point', coordinates: warehouseCoordinates },
      addedBy: adminId,
      status: 'available'
    },
    {
      name: 'Blankets',
      type: 'clothing',
      subType: 'Bedding',
      description: 'Warm cotton blankets',
      quantity: 900,
      unit: 'pieces',
      unitValue: 350,
      minimumStock: 150,
      donor: donorId,
      storageLocation: { warehouseId: 'WH-BBSR-01', warehouseName: 'Bhubaneswar Central Warehouse', section: 'Clothing', shelf: 'E1' },
      location: { type: 'Point', coordinates: warehouseCoordinates },
      addedBy: adminId,
      status: 'available'
    }
  ];

  const created = await Resource.create(resources, { ordered: true });
  console.log(`Created ${created.length} resources`);
  return created;
};

// Never seed the application database, even when MONGO_URI is set.
async function seedSample() {
  const { db, name } = mongoose.connection;
  if (!/^resilience_sample(_[a-f0-9]+)?$/.test(name)) throw new Error('Expected a sample database');
  for (const collection of await db.collections()) {
    if (await collection.findOne({}, { projection: { _id: 1 } })) {
      throw new Error('Sample database is not empty. No records changed.');
    }
  }
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const users = await createUsers();
  await seedRelief(users);
}

async function seedRelief(users) {
  const admin = users.find(u => u.role === 'admin');
  const worker = users.find(u => u.role === 'field_worker') || admin;
  const donor = users.find(u => u.role === 'donor');
  const households = await createBeneficiaries(worker.id);
  const stock = await createResources(donor?.id, admin.id);

  // Use the same stock, priority and audit updates as a real handover.
  for (const item of stock.slice(0, 3)) {
    const household = households.find(h => h.needs[0].type === item.type);
    await distributeRecord({ user: worker, body: {
      beneficiaryId: household.id, items: [{ resourceId: item.id, quantity: 2 }],
      verificationMethod: 'manual', notes: 'Simulated household check',
      distributionSite: 'Puri Relief Camp'
    } });
  }
  await report({ user: worker, body: {
    beneficiaryId: households[0].id, type: 'home_damaged', severity: 'severe',
    description: 'House damaged during cyclone', recoveryNeeds: ['housing'],
    incidentDate: new Date(Date.now() - 20 * 86400000)
  } });
}

module.exports = seedSample;
module.exports.seedRelief = seedRelief;
if (require.main === module) {
  mongoose.connect('mongodb://127.0.0.1:27018/resilience_sample?directConnection=true')
    .then(seedSample)
    .then(() => console.log('Created synthetic data in resilience_sample.'))
    .catch(error => {
      console.error(error.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
