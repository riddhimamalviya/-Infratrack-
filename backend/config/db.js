const mongoose = require('mongoose');
const env = require('./env');

let memoryServer = null;
let dbMode = 'disconnected';

const connectDB = async () => {
  mongoose.set('strictQuery', true);

  if (!env.mongoUri) {
    throw new Error('[DB] MONGO_URI is missing. Configure MONGO_URI in backend/.env.');
  }

  try {
    const conn = await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    dbMode = 'mongodb';
    console.log(
      `[DB] Connected to permanent MongoDB (${conn.connection.host}:${conn.connection.port}/${conn.connection.name})`
    );
    return conn;
  } catch (primaryError) {
    console.error(
      `[DB] Permanent MongoDB connection failed for MONGO_URI (${primaryError.message}). Ensure the MongoDB Windows service is running and MONGO_URI in backend/.env is valid.`
    );
    throw primaryError;
  }
};

const disconnectDB = async () => {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  dbMode = 'disconnected';
};

const getDbStatus = () => {
  const readyStateMap = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return {
    state: readyStateMap[mongoose.connection.readyState] || 'unknown',
    mode: dbMode,
    database: mongoose.connection.name || null,
    host: mongoose.connection.host || null,
  };
};

module.exports = { connectDB, disconnectDB, getDbStatus };
