process.env.NODE_ENV = process.env.NODE_ENV || 'development';
const { newDb } = require('pg-mem');
const config = require('./config');
const { migrate } = require('./db/migrate');
const { seed } = require('./db/seed');
const { createApp } = require('./app');

async function main() {
  const mem = newDb({ autoCreateForeignKeyIndices: true });
  const { Pool } = mem.adapters.createPg();
  const db = new Pool();
  await migrate(db);
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@demo.local';
  const adminPassword = process.env.ADMIN_PASSWORD || 'admindemo123';
  await seed(db, { adminEmail, adminPassword });
  createApp({ db }).listen(config.port, () => {
    console.log(`Démo en mémoire sur http://localhost:${config.port} (données perdues à l'arrêt)`);
    console.log(`Compte admin de démo : ${adminEmail}`);
  });
}

main().catch((err) => { console.error(err); process.exit(1); });
