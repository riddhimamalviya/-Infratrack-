const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const parseOrigins = (raw) =>
  String(raw || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const nodeEnv = process.env.NODE_ENV || 'development';
const DEV_VITE_PORTS = [5173, 5174, 5175, 5176, 5177];
const DEFAULT_DEV_ORIGINS =
  nodeEnv === 'production'
    ? []
    : DEV_VITE_PORTS.flatMap((port) => [
        `http://localhost:${port}`,
        `http://127.0.0.1:${port}`,
      ]);

const jwtSecret =
  process.env.JWT_SECRET ||
  (nodeEnv === 'production' ? '' : 'infratrack_fallback_secret_dev_only');

if (nodeEnv === 'production' && !jwtSecret) {
  throw new Error('[Config] JWT_SECRET environment variable is required in production.');
}

const env = {
  nodeEnv,
  port: parseInt(process.env.PORT || '5000', 10),
  clientUrl: (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, ''),
  clientUrls: Array.from(
    new Set([
      ...parseOrigins(process.env.CLIENT_URL),
      ...parseOrigins(process.env.CLIENT_URLS),
      ...DEFAULT_DEV_ORIGINS,
    ])
  ),
  mongoUri: process.env.MONGO_URI || '',
  useInMemoryFallback: process.env.USE_IN_MEMORY_FALLBACK === 'true',
  autoSeedEmptyDb: process.env.AUTO_SEED_EMPTY_DB !== 'false',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    folder: process.env.CLOUDINARY_FOLDER || 'infratrack/evidence',
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  },
  mlService: {
    url: (process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, ''),
    apiKey: process.env.ML_SERVICE_API_KEY || '',
    timeoutMs: parseInt(process.env.ML_SERVICE_TIMEOUT_MS || '25000', 10),
    fallbackEnabled: process.env.ML_FALLBACK_ENABLED !== 'false',
  },
};

module.exports = env;
