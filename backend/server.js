const app = require('./app');
const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { seedDemoData } = require('./services/seedService');

let server;

const startServer = async () => {
  try {
    await connectDB();

    if (env.autoSeedEmptyDb) {
      const seedResult = await seedDemoData({ force: false });
      if (!seedResult.skipped) {
        console.log('[Seed] Populated initial demo data:', seedResult.counts);
      }
    }

    server = app.listen(env.port, () => {
      console.log(
        `[Server] InfraTrack Backend running on http://localhost:${env.port} (${env.nodeEnv})`
      );
    });
  } catch (err) {
    console.error('[Server] Startup error:', err);
    process.exit(1);
  }
};

const shutdown = async (signal) => {
  console.log(`[Server] Received ${signal}. Shutting down gracefully...`);
  if (server) {
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  } else {
    await disconnectDB();
    process.exit(0);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();
