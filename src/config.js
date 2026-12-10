const env = process.env.NODE_ENV || 'development';

function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined && env === 'production') {
    throw new Error(`Variable d'environnement manquante : ${name}`);
  }
  return value;
}

const config = {
  env,
  port: Number(process.env.PORT || 3000),
  databaseUrl: required('DATABASE_URL', 'postgres://app:app@localhost:5432/defis'),
  jwtSecret: required('JWT_SECRET', env === 'production' ? undefined : 'dev-secret-a-changer'),
  jwtTtl: process.env.JWT_TTL || '7d',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 12),
  runner: {
    timeoutMs: Number(process.env.RUNNER_TIMEOUT_MS || 2000),
    memoryMb: Number(process.env.RUNNER_MEMORY_MB || 64),
    concurrency: Number(process.env.RUNNER_CONCURRENCY || 2),
    cacheSize: Number(process.env.RUNNER_CACHE_SIZE || 500),
    remoteUrl: process.env.RUNNER_URL || null,
    remoteToken: process.env.RUNNER_TOKEN || null,
  },
  legal: {
    publisher: process.env.LEGAL_PUBLISHER || '',
    director: process.env.LEGAL_DIRECTOR || '',
    contact: process.env.LEGAL_CONTACT || '',
    hostName: process.env.LEGAL_HOST_NAME || '',
    hostAddress: process.env.LEGAL_HOST_ADDRESS || '',
    hostPhone: process.env.LEGAL_HOST_PHONE || '',
  },
  rateLimit: {
    windowMs: 15 * 60 * 1000,
    max: Number(process.env.RATE_LIMIT_MAX || 300),
    authMax: Number(process.env.RATE_LIMIT_AUTH_MAX || 20),
  },
};

module.exports = config;
