const BEST_SCORES = `SELECT user_id, challenge_id, MAX(score) AS best FROM attempts GROUP BY user_id, challenge_id`;

async function userPoints(db, userId) {
  const { rows: [row] } = await db.query(
    `SELECT COALESCE(SUM(b.best), 0) AS points FROM (${BEST_SCORES}) b WHERE b.user_id = $1`, [userId],
  );
  return Number(row.points);
}

async function leaderboard(db, limit = 50) {
  const { rows } = await db.query(
    `SELECT u.id, u.username, COALESCE(SUM(b.best), 0) AS points
     FROM users u LEFT JOIN (${BEST_SCORES}) b ON b.user_id = u.id
     WHERE u.role = 'user'
     GROUP BY u.id, u.username
     ORDER BY points DESC, u.username ASC
     LIMIT $1`, [limit],
  );
  return rows.map((r, i) => ({ rank: i + 1, id: r.id, username: r.username, points: Number(r.points) }));
}

module.exports = { userPoints, leaderboard };
