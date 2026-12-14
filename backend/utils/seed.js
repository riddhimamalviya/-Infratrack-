const { connectDB, disconnectDB } = require('../config/db');
const { seedDemoData } = require('../services/seedService');

const runSeed = async () => {
  try {
    await connectDB();
    const force = process.argv.includes('--force');
    const result = await seedDemoData({ force });
    console.log('[Seed]', JSON.stringify(result, null, 2));
    await disconnectDB();
    process.exit(0);
  } catch (err) {
    console.error('[Seed] Failed:', err);
    process.exit(1);
  }
};

runSeed();
