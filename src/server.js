const config = require('./config');
const { createPool } = require('./db/pool');
const { migrate } = require('./db/migrate');
const { createApp } = require('./app');

async function main() {
  const db = createPool();
  await migrate(db);
  const app = createApp({ db });
  const server = app.listen(config.port, () => console.log(`Serveur prêt sur http://localhost:${config.port} (${config.env})`));
  const shutdown = () => server.close(() => db.end().then(() => process.exit(0)));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => { console.error(err); process.exit(1); });
