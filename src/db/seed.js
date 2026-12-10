const bcrypt = require('bcryptjs');
const config = require('../config');
const { themes } = require('./seed-data');
const { challengesEn } = require('./seed-translations');

async function seed(db, { adminEmail, adminPassword } = {}) {
  const { rows } = await db.query('SELECT COUNT(*) AS n FROM themes');
  if (Number(rows[0].n) === 0) {
    for (const [ti, t] of themes.entries()) {
      const { rows: [theme] } = await db.query(
        'INSERT INTO themes (slug, name_fr, name_en, position) VALUES ($1, $2, $3, $4) RETURNING id',
        [t.slug, t.name_fr, t.name_en, ti],
      );
      for (const [si, s] of t.subthemes.entries()) {
        const { rows: [sub] } = await db.query(
          `INSERT INTO subthemes (theme_id, slug, name_fr, name_en, lesson_fr, lesson_en, example_code, position)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
          [theme.id, s.slug, s.name_fr, s.name_en, s.lesson_fr, s.lesson_en, s.example_code, si],
        );
        for (const c of s.challenges) {
          await db.query(
            `INSERT INTO challenges (subtheme_id, title, statement, kind, difficulty, is_boss, time_limit_sec, hint, starter_code, spec)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [sub.id, c.title, c.statement, c.kind, c.difficulty, !!c.is_boss, c.time_limit_sec ?? null, c.hint ?? null, c.starter_code ?? '', JSON.stringify(c.spec)],
          );
        }
      }
    }
  }
  for (const [titleFr, en] of Object.entries(challengesEn)) {
    await db.query(
      'UPDATE challenges SET title_en = $2, statement_en = $3, hint_en = $4 WHERE title = $1 AND title_en IS NULL',
      [titleFr, en.title, en.statement, en.hint ?? null],
    );
  }
  if (adminEmail && adminPassword) {
    const { rows: existing } = await db.query('SELECT id FROM users WHERE email = $1', [adminEmail]);
    if (!existing.length) {
      const hash = await bcrypt.hash(adminPassword, config.bcryptRounds);
      await db.query(
        "INSERT INTO users (email, username, password_hash, role) VALUES ($1, 'admin', $2, 'admin')", [adminEmail, hash],
      );
    }
  }
}

module.exports = { seed };

if (require.main === module) {
  const { createPool } = require('./pool');
  const { migrate } = require('./migrate');
  const pool = createPool();
  migrate(pool)
    .then(() => seed(pool, { adminEmail: process.env.ADMIN_EMAIL, adminPassword: process.env.ADMIN_PASSWORD }))
    .then(() => console.log('Données initiales chargées'))
    .catch((err) => { console.error(err); process.exitCode = 1; })
    .finally(() => pool.end());
}
