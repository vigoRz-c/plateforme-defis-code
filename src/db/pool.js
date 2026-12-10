const { Pool } = require('pg');
const config = require('../config');

function createPool(connectionString = config.databaseUrl) {
  return new Pool({ connectionString, max: Number(process.env.DB_POOL_MAX || 10) });
}

module.exports = { createPool };
