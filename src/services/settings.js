const TTL_MS = 1000;

function createSettings(db) {
  let cache = null;
  let loadedAt = 0;

  async function all() {
    if (cache && Date.now() - loadedAt < TTL_MS) return cache;
    const { rows } = await db.query('SELECT key, value FROM settings');
    cache = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    loadedAt = Date.now();
    return cache;
  }

  async function set(key, value) {
    const { rowCount } = await db.query('UPDATE settings SET value = $2 WHERE key = $1', [key, String(value)]);
    if (rowCount === 0) await db.query('INSERT INTO settings (key, value) VALUES ($1, $2)', [key, String(value)]);
    cache = null;
  }

  return { all, set, isLocked: async () => (await all()).app_locked === 'true' };
}

module.exports = { createSettings };
