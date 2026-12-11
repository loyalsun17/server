require('dotenv').config();

function required(name) {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const defaultPort = Number(process.env.PORT) || 4000;

const env = {
  host: process.env.HOST || '0.0.0.0',
  port: defaultPort,
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  publicApiUrl: (
    process.env.PUBLIC_API_URL || `http://localhost:${defaultPort}/api`
  ).replace(/\/$/, ''),
  jwt: {
    secret:
      process.env.JWT_SECRET ||
      (process.env.NODE_ENV === 'production'
        ? required('JWT_SECRET')
        : 'dev-jwt-secret-change-me'),
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    twoFactorExpiresIn: process.env.JWT_2FA_EXPIRES_IN || '5m',
  },
  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN || '',
    botUsername: (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, ''),
  },
  postgres: {
    connectionString: process.env.DATABASE_URL || null,
    host: process.env.PGHOST || '127.0.0.1',
    port: Number(process.env.PGPORT) || 5432,
    user: process.env.PGUSER || 'postgres',
    password:
      process.env.PGPASSWORD !== undefined && process.env.PGPASSWORD !== ''
        ? process.env.PGPASSWORD
        : undefined,
    database: process.env.PGDATABASE || 'botserver',
    autoCreateDatabase: process.env.PG_AUTO_CREATE_DATABASE !== 'false',
  },
};

module.exports = { env, required };
