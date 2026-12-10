const { newDb } = require('pg-mem');
const request = require('supertest');
const { migrate } = require('../src/db/migrate');
const { seed } = require('../src/db/seed');
const { createApp } = require('../src/app');
const { createRunner } = require('../src/services/runner');

process.env.BCRYPT_ROUNDS = '4';

const silentLogger = { info() {}, error() {}, log() {} };

async function setup({ rateLimits } = {}) {
  const mem = newDb({ autoCreateForeignKeyIndices: true });
  const { Pool } = mem.adapters.createPg();
  const db = new Pool();
  await migrate(db);
  await seed(db, { adminEmail: 'admin@test.local', adminPassword: 'adminpass123' });
  const resets = [];
  const mailer = { sendReset: async (email, token) => { resets.push({ email, token }); } };
  const app = createApp({
    db,
    mailer,
    logger: silentLogger,
    runner: createRunner({ timeoutMs: 1000, memoryMb: 64, concurrency: 2, cacheSize: 50 }),
    rateLimits: rateLimits || { windowMs: 60000, max: 10000, authMax: 10000 },
  });
  return { app, db, resets };
}

async function register(app, name = 'alice') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    email: `${name}@test.local`, username: name, password: 'motdepasse123', acceptTerms: true,
  });
  if (res.status !== 201) throw new Error(`register ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

async function loginAdmin(app) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email: 'admin@test.local', password: 'adminpass123' });
  if (res.status !== 200) throw new Error(`admin login ${res.status}`);
  return agent;
}

module.exports = { setup, register, loginAdmin, request };
