const express = require('express');
const { requireAuth, clearAuthCookie } = require('../middleware/auth');
const { userPoints, leaderboard } = require('../services/points');
const { userLevel, levelColor } = require('../services/scoring');
const { themeCompletion } = require('../services/progress');
const { audit } = require('../services/audit');
const { lang, localize } = require('./learn');

module.exports = function meRoutes({ db }) {
  const r = express.Router();

  r.get('/leaderboard', async (req, res) => {
    res.json(await leaderboard(db, 50));
  });

  r.get('/me/dashboard', requireAuth, async (req, res) => {
    const userId = req.user.id;
    const points = await userPoints(db, userId);
    const { rows: themes } = await db.query('SELECT id, slug, name_fr, name_en FROM themes ORDER BY position, id');
    const progress = [];
    for (const t of themes) progress.push({ ...t, ...(await themeCompletion(db, userId, t.id)) });
    const { rows: badges } = await db.query(
      `SELECT b.code, b.name_fr, b.name_en, ub.awarded_at FROM user_badges ub JOIN badges b ON b.id = ub.badge_id
       WHERE ub.user_id = $1 ORDER BY ub.awarded_at`, [userId],
    );
    const { rows: certificates } = await db.query(
      `SELECT c.code, c.issued_at, t.name_fr, t.name_en FROM certificates c JOIN themes t ON t.id = c.theme_id
       WHERE c.user_id = $1 ORDER BY c.issued_at`, [userId],
    );
    const { rows: recent } = await db.query(
      `SELECT a.id, a.success, a.score, a.created_at, c.id AS challenge_id, c.title, c.title_en, c.difficulty
       FROM attempts a JOIN challenges c ON c.id = a.challenge_id
       WHERE a.user_id = $1 ORDER BY a.id DESC LIMIT 10`, [userId],
    );
    const { rows: inProgress } = await db.query(
      `SELECT DISTINCT s.id, s.name_fr, s.name_en FROM attempts a
       JOIN challenges c ON c.id = a.challenge_id JOIN subthemes s ON s.id = c.subtheme_id
       WHERE a.user_id = $1 LIMIT 10`, [userId],
    );
    const { rows: favorites } = await db.query(
      `SELECT c.id, c.title, c.title_en, c.difficulty FROM favorites f JOIN challenges c ON c.id = f.challenge_id WHERE f.user_id = $1`, [userId],
    );
    const board = await leaderboard(db, 1000);
    const rank = board.find((x) => x.id === userId)?.rank ?? null;
    res.json({
      user: { username: req.user.username, streak: req.user.streak },
      points, level: userLevel(points), rank, progress, badges, certificates,
      recent: recent.map((a) => ({ ...localize(a, lang(req)), color: levelColor(a.difficulty) })),
      inProgress, favorites: favorites.map((c) => localize(c, lang(req))),
    });
  });

  r.get('/me/export', requireAuth, async (req, res) => {
    const id = req.user.id;
    const q = async (sql) => (await db.query(sql, [id])).rows;
    const data = {
      exported_at: new Date().toISOString(),
      account: (await q('SELECT id, email, username, role, locale, streak, last_active_date, created_at FROM users WHERE id = $1'))[0],
      attempts: await q('SELECT challenge_id, success, score, duration_ms, used_hint, submission, created_at FROM attempts WHERE user_id = $1'),
      badges: await q('SELECT b.code, ub.awarded_at FROM user_badges ub JOIN badges b ON b.id = ub.badge_id WHERE ub.user_id = $1'),
      certificates: await q('SELECT theme_id, code, issued_at FROM certificates WHERE user_id = $1'),
      favorites: await q('SELECT challenge_id FROM favorites WHERE user_id = $1'),
      reports: await q('SELECT challenge_id, category, message, status, created_at FROM reports WHERE user_id = $1'),
    };
    res.setHeader('Content-Disposition', 'attachment; filename="mes-donnees.json"');
    res.json(data);
  });

  r.delete('/me', requireAuth, async (req, res) => {
    await audit(db, req, 'account_deleted', { userId: req.user.id });
    await db.query('DELETE FROM users WHERE id = $1', [req.user.id]);
    clearAuthCookie(res);
    res.status(204).end();
  });

  r.get('/certificates/:code', async (req, res) => {
    const { rows: [cert] } = await db.query(
      `SELECT c.code, c.issued_at, u.username, t.name_fr, t.name_en FROM certificates c
       JOIN users u ON u.id = c.user_id JOIN themes t ON t.id = c.theme_id WHERE c.code = $1`,
      [String(req.params.code).toUpperCase().slice(0, 32)],
    );
    if (!cert) return res.status(404).json({ error: 'not_found' });
    res.json(cert);
  });

  return r;
};
