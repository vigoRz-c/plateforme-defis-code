const crypto = require('node:crypto');

function today() {
  return new Date().toISOString().slice(0, 10);
}

function toDateString(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function nextStreak(lastActive, current, now = today()) {
  const last = toDateString(lastActive);
  if (last === now) return current;
  const yesterday = new Date(Date.parse(now) - 86400000).toISOString().slice(0, 10);
  return last === yesterday ? current + 1 : 1;
}

async function award(db, userId, code) {
  const { rows: [badge] } = await db.query('SELECT id, code, name_fr, name_en FROM badges WHERE code = $1', [code]);
  if (!badge) return null;
  const { rows: owned } = await db.query('SELECT 1 FROM user_badges WHERE user_id = $1 AND badge_id = $2', [userId, badge.id]);
  if (owned.length) return null;
  await db.query('INSERT INTO user_badges (user_id, badge_id) VALUES ($1, $2)', [userId, badge.id]);
  return { code: badge.code, name_fr: badge.name_fr, name_en: badge.name_en };
}

async function themeCompletion(db, userId, themeId) {
  const { rows } = await db.query(
    `SELECT c.id, c.is_boss, COUNT(a.id) AS wins
     FROM challenges c
     JOIN subthemes s ON s.id = c.subtheme_id
     LEFT JOIN attempts a ON a.challenge_id = c.id AND a.user_id = $1 AND a.success = true
     WHERE s.theme_id = $2 AND c.published = true
     GROUP BY c.id, c.is_boss`,
    [userId, themeId],
  );
  const total = rows.length;
  const solved = rows.filter((r) => Number(r.wins) > 0).length;
  const bosses = rows.filter((r) => r.is_boss);
  const bossesSolved = bosses.filter((r) => Number(r.wins) > 0).length;
  return { total, solved, bosses: bosses.length, bossesSolved };
}

function certificateEarned({ total, solved, bosses, bossesSolved }) {
  return total > 0 && bosses > 0 && bossesSolved === bosses && solved / total >= 0.7;
}

async function afterSuccess(db, user, challenge) {
  const newBadges = [];
  const streak = nextStreak(user.last_active_date, user.streak);
  await db.query('UPDATE users SET streak = $2, last_active_date = $3 WHERE id = $1', [user.id, streak, today()]);

  const { rows: [{ count }] } = await db.query(
    'SELECT COUNT(DISTINCT challenge_id) AS count FROM attempts WHERE user_id = $1 AND success = true',
    [user.id],
  );
  const solved = Number(count);
  if (solved >= 1) newBadges.push(await award(db, user.id, 'first_success'));
  if (solved >= 10) newBadges.push(await award(db, user.id, 'ten_successes'));
  if (challenge.is_boss) newBadges.push(await award(db, user.id, 'boss_defeated'));
  if (streak >= 7) newBadges.push(await award(db, user.id, 'streak_7'));

  let certificate = null;
  const { rows: [sub] } = await db.query('SELECT theme_id FROM subthemes WHERE id = $1', [challenge.subtheme_id]);
  const { rows: existing } = await db.query(
    'SELECT id FROM certificates WHERE user_id = $1 AND theme_id = $2', [user.id, sub.theme_id],
  );
  if (!existing.length && certificateEarned(await themeCompletion(db, user.id, sub.theme_id))) {
    const code = crypto.randomBytes(8).toString('hex').toUpperCase();
    await db.query('INSERT INTO certificates (user_id, theme_id, code) VALUES ($1, $2, $3)', [user.id, sub.theme_id, code]);
    certificate = code;
    newBadges.push(await award(db, user.id, 'first_certificate'));
  }
  return { streak, badges: newBadges.filter(Boolean), certificate };
}

module.exports = { nextStreak, afterSuccess, themeCompletion, certificateEarned, today };
