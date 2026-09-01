/**
 * Database Seed Script - INDIA VERSION (Odisha Cyclone Response)
 * Realistic locations in cyclone-affected coastal Odisha
 */

require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Import models
const User = require('./models/User');
const Beneficiary = require('./models/Beneficiary');
const Resource = require('./models/Resource');
const AidLog = require('./models/AidLog');
const Ledger = require('./models/Ledger');
const Loss = require('./models/Loss');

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

// Connect to MongoDB
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB connected for seeding');
  } catch (error) {
    console.error('MongoDB connection error:', error.message);
    process.exit(1);
  }
};

// Clear existing data
const clearData = async () => {
  console.log('Clearing existing data...');
  await User.deleteMany({});
  await Beneficiary.deleteMany({});
  await Resource.deleteMany({});
  await AidLog.deleteMany({});
  await Ledger.deleteMany({});
  await Loss.deleteMany({});
  console.log('Existing data cleared');
};

// Create test users (unchanged)
const createUsers = async () => {
  console.log('Creating test users...');
  const users = [
    { name: 'Admin User', email: 'admin@test.com', password: 'admin123', role: 'admin', phone: '+919876543210', organization: 'Odisha Disaster Response HQ' },
    { name: 'Field Worker', email: 'field@test.com', password: 'field123', role: 'field_worker', phone: '+919876543211', organization: 'Relief Team Odisha' },
    { name: 'NGO Manager', email: 'ngo@test.com', password: 'ngo123', role: 'ngo', phone: '+919876543212', organization: 'Odisha Relief Network' },
    { name: 'Donor User', email: 'donor@test.com', password: 'donor123', role: 'donor', phone: '+919876543213', organization: 'India Cares Foundation' }
  ];
  const createdUsers = await User.create(users);
  console.log(`Created ${createdUsers.length} users`);
  return createdUsers;
};

// Create test beneficiaries - NOW WITH REAL INDIAN LOCATIONS
const createBeneficiaries = async (fieldWorkerId) => {
  console.log('Creating test beneficiaries (Odisha, India)...');

  const districts = ['Puri', 'Ganjam', 'Kendrapara', 'Jagatsinghpur'];
  const villages = ['Satapada', 'Gopalpur', 'Rajnagar', 'Erasama', 'Kakatpur', 'Astaranga', 'Parikud', 'Mahakalapada'];
  const needTypes = ['food', 'water', 'shelter', 'medicine', 'clothing'];
  const priorities = ['critical', 'high', 'medium', 'low'];

  const beneficiaries = [];

  for (let i = 1; i <= 10; i++) {
    beneficiaries.push({
      name: `Beneficiary ${i} (Family Head)`,
      age: 25 + Math.floor(Math.random() * 45),
      gender: i % 2 === 0 ? 'male' : 'female',
      nationalId: `AADHAR${String(i).padStart(12, '0')}`,
      phone: `+91${97780 + i}${String(Math.floor(Math.random() * 99999)).padStart(5, '0')}`,
      familySize: 3 + Math.floor(Math.random() * 6),
      dependents: Math.floor(Math.random() * 4),
      address: {
        village: villages[i % villages.length] + ` Village`,
        block: 'Cyclone-Affected Block',
        district: districts[Math.floor(i / 3)],
        state: 'Odisha',
        pincode: '754000',
        country: 'India'
      },
      location: getIndianLocation(i),
      needs: [
        {
          type: needTypes[i % 5],
          priority: priorities[i % 4],
          quantity: 1 + Math.floor(Math.random() * 10),
          description: `Urgent need for ${needTypes[i % 5]} after cyclone`
        }
      ],
      registeredBy: fieldWorkerId,
      verified: i <= 6,
      aidReceived: i <= 4,
      aidCount: i <= 4 ? 1 : 0,
      lastAidDate: i <= 4 ? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) : null
    });
  }

  const created = await Beneficiary.insertMany(beneficiaries);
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
      donorName: 'India Cares Foundation',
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
      type: 'medicine',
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

  const created = await Resource.insertMany(resources);
  console.log(`Created ${created.length} resources`);
  return created;
};

// Rest of your functions remain UNCHANGED
const createAidLogs = async (beneficiaries, resources, fieldWorkerId, donorId) => {
  console.log('Creating test aid logs...');
  const aidLogs = [];
  for (let i = 0; i < 3; i++) {
    const beneficiary = beneficiaries[i];
    const resource = resources[i];
    aidLogs.push({
      beneficiary: beneficiary._id,
      beneficiarySnapshot: { name: beneficiary.name, nationalId: beneficiary.nationalId },
      items: [{ resourceId: resource._id, itemType: resource.type, itemName: resource.name, quantity: 2, unit: resource.unit, estimatedValue: resource.unitValue * 2 }],
      totalValue: resource.unitValue * 2,
      distributedBy: fieldWorkerId,
      distributionDate: new Date(Date.now() - (10 - i) * 24 * 60 * 60 * 1000),
      distributionSite: 'Puri Relief Camp',
      verificationMethod: 'manual',
      donor: donorId,
      status: 'completed'
    });
  }
  const created = await AidLog.insertMany(aidLogs);
  console.log(`Created ${created.length} aid logs`);
  return created;
};

const createGenesisBlock = async () => {
  console.log('Creating genesis block...');
  try {
    const genesis = await Ledger.createGenesisBlock();
    console.log(`Genesis block created: ${genesis.hash.substring(0, 16)}...`);
    return genesis;
  } catch (error) {
    if (error.message === 'Genesis block already exists') {
      console.log('Genesis block already exists');
      return await Ledger.getGenesisBlock();
    }
    throw error;
  }
};

const createLosses = async (beneficiaries, fieldWorkerId) => {
  console.log('Creating sample loss reports...');
  const losses = [
    {
      type: 'home_damaged',
      severity: 'severe',
      beneficiary: beneficiaries[0]._id,
      affectedPerson: { name: beneficiaries[0].name },
      propertyDetails: { propertyType: 'residential', description: 'Kutcha house completely destroyed', estimatedValue: 300000 },
      description: 'House destroyed due to cyclone storm surge',
      location: { type: 'Point', coordinates: warehouseCoordinates },
      reportedBy: fieldWorkerId,
      incidentDate: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
      verified: true
    }
  ];
  const created = await Loss.insertMany(losses);
  console.log(`Created ${created.length} loss reports`);
  return created;
};

// Main seed function
const seedDatabase = async () => {
  try {
    console.log('\nStarting INDIA database seeding (Odisha Cyclone Response)...\n');
    await connectDB();
    await clearData();

    const users = await createUsers();
    const admin = users.find(u => u.role === 'admin');
    const fieldWorker = users.find(u => u.role === 'field_worker');
    const donor = users.find(u => u.role === 'donor');

    const beneficiaries = await createBeneficiaries(fieldWorker._id);
    const resources = await createResources(donor._id, admin._id);

    await createAidLogs(beneficiaries, resources, fieldWorker._id, donor._id);
    await createGenesisBlock();
    await createLosses(beneficiaries, fieldWorker._id);

    console.log('\nDatabase seeding completed successfully! (INDIA - ODISHA)\n');
    console.log('Test Accounts:');
    console.log('   Admin:        admin@test.com / admin123');
    console.log('   Field Worker: field@test.com / field123');
    console.log('   NGO Manager:  ngo@test.com / ngo123');
    console.log('   Donor:        donor@test.com / donor123');
    console.log('\nMap will now show real locations in coastal Odisha\n');

    process.exit(0);
  } catch (error) {
    console.error('\nSeeding error:', error);
    process.exit(1);
  }
};

seedDatabase();