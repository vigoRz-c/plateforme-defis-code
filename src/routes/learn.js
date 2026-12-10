const express = require('express');
const v = require('../validate');
const { requireAuth } = require('../middleware/auth');
const { computeScore, levelColor } = require('../services/scoring');
const { afterSuccess } = require('../services/progress');

const DIFFICULTIES = ['easy', 'medium', 'hard'];

function lang(req) {
  const asked = req.get('x-lang');
  if (asked === 'fr' || asked === 'en') return asked;
  return req.user?.locale === 'en' ? 'en' : 'fr';
}

function localize(c, l) {
  if (l !== 'en') return c;
  return { ...c, title: c.title_en || c.title, statement: c.statement_en || c.statement, hint: c.hint_en || c.hint };
}

function publicSpec(c) {
  if (c.kind === 'qcm') return { options: c.spec.options, multiple: c.spec.answers.length > 1 };
  if (c.kind === 'sql') return { setup: c.spec.setup };
  return { tests: c.spec.tests.filter((t) => !t.hidden).map(({ fn, args, expected, name }) => ({ fn, args, expected, name })) };
}

function publicChallenge(c, extra = {}) {
  return {
    id: c.id, subtheme_id: c.subtheme_id, title: c.title, statement: c.statement, kind: c.kind,
    difficulty: c.difficulty, color: levelColor(c.difficulty), is_boss: c.is_boss,
    time_limit_sec: c.time_limit_sec, has_hint: !!c.hint, hint_penalty: c.hint_penalty,
    starter_code: c.starter_code, spec: publicSpec(c), ...extra,
  };
}

function hideResults(result) {
  return {
    ok: result.ok, error: result.error, execMs: result.execMs, logs: result.logs, preview: result.preview,
    results: (result.results || []).map((r) => (r.hidden ? { name: 'test caché', passed: r.passed, hidden: true } : r)),
  };
}

module.exports = function learnRoutes({ db, runner }) {
  const r = express.Router();

  async function getChallenge(id) {
    const { rows: [c] } = await db.query('SELECT * FROM challenges WHERE id = $1 AND published = true', [v.id(id)]);
    if (!c) throw new v.HttpError(404, 'not_found');
    return c;
  }

  r.get('/themes', async (req, res) => {
    const { rows: themes } = await db.query('SELECT * FROM themes ORDER BY position, id');
    const { rows: subs } = await db.query(
      `SELECT s.id, s.theme_id, s.slug, s.name_fr, s.name_en, s.position, COUNT(c.id) AS challenges
       FROM subthemes s LEFT JOIN challenges c ON c.subtheme_id = s.id AND c.published = true
       GROUP BY s.id, s.theme_id, s.slug, s.name_fr, s.name_en, s.position
       ORDER BY s.position, s.id`,
    );
    res.json(themes.map((t) => ({
      ...t,
      subthemes: subs.filter((s) => s.theme_id === t.id).map((s) => ({ ...s, challenges: Number(s.challenges) })),
    })));
  });

  r.get('/subthemes/:id', async (req, res) => {
    const { rows: [sub] } = await db.query(
      `SELECT s.*, t.slug AS theme_slug, t.name_fr AS theme_name_fr, t.name_en AS theme_name_en
       FROM subthemes s JOIN themes t ON t.id = s.theme_id WHERE s.id = $1`, [v.id(req.params.id)],
    );
    if (!sub) throw new v.HttpError(404, 'not_found');
    const { rows: challenges } = await db.query(
      'SELECT * FROM challenges WHERE subtheme_id = $1 AND published = true ORDER BY is_boss, id', [sub.id],
    );
    let solved = new Set();
    if (req.user) {
      const { rows } = await db.query(
        'SELECT DISTINCT challenge_id FROM attempts WHERE user_id = $1 AND success = true', [req.user.id],
      );
      solved = new Set(rows.map((x) => x.challenge_id));
    }
    res.json({
      ...sub,
      challenges: challenges.map((x) => localize(x, lang(req))).map((c) => ({
        id: c.id, title: c.title, kind: c.kind, difficulty: c.difficulty, color: levelColor(c.difficulty),
        is_boss: c.is_boss, time_limit_sec: c.time_limit_sec, solved: solved.has(c.id),
      })),
    });
  });

  r.get('/challenges/random', requireAuth, async (req, res) => {
    const difficulty = req.query.difficulty ? v.oneOf(req.query.difficulty, DIFFICULTIES, 'difficulty') : null;
    const { rows } = await db.query(
      `SELECT id FROM challenges WHERE published = true AND is_boss = false AND ($1::text IS NULL OR difficulty = $1)
       AND id NOT IN (SELECT challenge_id FROM attempts WHERE user_id = $2 AND success = true)`,
      [difficulty, req.user.id],
    );
    if (!rows.length) throw new v.HttpError(404, 'no_challenge_left');
    res.json({ id: rows[Math.floor(Math.random() * rows.length)].id });
  });

  r.get('/revision', requireAuth, async (req, res) => {
    const { rows } = await db.query(
      `SELECT c.id, c.title, c.title_en, c.kind, c.difficulty, MAX(a.created_at) AS last_success
       FROM attempts a JOIN challenges c ON c.id = a.challenge_id
       WHERE a.user_id = $1 AND a.success = true AND c.published = true
       GROUP BY c.id, c.title, c.title_en, c.kind, c.difficulty
       ORDER BY last_success ASC LIMIT 5`, [req.user.id],
    );
    res.json(rows.map((c) => ({ ...localize(c, lang(req)), color: levelColor(c.difficulty) })));
  });

  r.get('/search', async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 100).toLowerCase();
    if (q.length < 2) return res.json({ subthemes: [], challenges: [] });
    const like = `%${q}%`;
    const { rows: subthemes } = await db.query(
      'SELECT id, name_fr, name_en FROM subthemes WHERE LOWER(name_fr) LIKE $1 OR LOWER(name_en) LIKE $1 OR LOWER(lesson_fr) LIKE $1 LIMIT 10', [like],
    );
    const { rows: challenges } = await db.query(
      `SELECT id, title, title_en, difficulty FROM challenges WHERE published = true
       AND (LOWER(title) LIKE $1 OR LOWER(statement) LIKE $1 OR LOWER(COALESCE(title_en, '')) LIKE $1 OR LOWER(COALESCE(statement_en, '')) LIKE $1) LIMIT 10`, [like],
    );
    res.json({ subthemes, challenges: challenges.map((c) => localize(c, lang(req))) });
  });

  r.get('/challenges/:id', async (req, res) => {
    const c = await getChallenge(req.params.id);
    const l = lang(req);
    let favorite = false;
    if (req.user) {
      const { rows } = await db.query('SELECT 1 FROM favorites WHERE user_id = $1 AND challenge_id = $2', [req.user.id, c.id]);
      favorite = rows.length > 0;
    }
    res.json(publicChallenge(localize(c, l), { favorite }));
  });

  r.post('/challenges/:id/start', requireAuth, async (req, res) => {
    const c = await getChallenge(req.params.id);
    const { rows: [session] } = await db.query(
      'INSERT INTO challenge_sessions (user_id, challenge_id) VALUES ($1, $2) RETURNING id, started_at', [req.user.id, c.id],
    );
    res.status(201).json(session);
  });

  async function currentSession(userId, challengeId) {
    const { rows: [s] } = await db.query(
      'SELECT * FROM challenge_sessions WHERE user_id = $1 AND challenge_id = $2 ORDER BY id DESC LIMIT 1', [userId, challengeId],
    );
    return s;
  }

  r.post('/challenges/:id/hint', requireAuth, async (req, res) => {
    const c = await getChallenge(req.params.id);
    if (!c.hint) throw new v.HttpError(404, 'no_hint');
    const session = await currentSession(req.user.id, c.id);
    if (!session) throw new v.HttpError(409, 'not_started');
    await db.query('UPDATE challenge_sessions SET used_hint = true WHERE id = $1', [session.id]);
    res.json({ hint: localize(c, lang(req)).hint, penalty: c.hint_penalty });
  });

  r.post('/challenges/:id/submit', requireAuth, async (req, res) => {
    const c = await getChallenge(req.params.id);
    const submission = req.body.answer;
    if (c.kind === 'qcm') {
      if (!(Array.isArray(submission) ? submission : [submission]).every((x) => Number.isInteger(Number(x)))) {
        throw new v.HttpError(400, 'invalid_answer');
      }
    } else {
      v.str(submission, { min: 1, max: 20000, field: 'answer' });
    }
    const session = await currentSession(req.user.id, c.id);
    if (!session) throw new v.HttpError(409, 'not_started');
    const durationMs = Date.now() - new Date(session.started_at).getTime();
    const result = await runner.evaluate(c, submission);
    const timedOut = c.time_limit_sec && durationMs > c.time_limit_sec * 1000;
    const success = !!result.ok && !timedOut;
    const score = computeScore(c, { success, durationMs, execMs: result.execMs, usedHint: session.used_hint });
    const feedback = hideResults(result);
    await db.query(
      `INSERT INTO attempts (user_id, challenge_id, success, score, duration_ms, exec_ms, used_hint, submission, feedback)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [req.user.id, c.id, success, score, durationMs, Math.round(result.execMs || 0), session.used_hint,
        typeof submission === 'string' ? submission : JSON.stringify(submission), JSON.stringify(feedback)],
    );
    const rewards = success ? await afterSuccess(db, req.user, c) : { badges: [], certificate: null };
    res.json({ success, score, timedOut: !!timedOut, durationMs, ...feedback, rewards });
  });

  r.get('/challenges/:id/attempts', requireAuth, async (req, res) => {
    const { rows } = await db.query(
      `SELECT id, success, score, duration_ms, exec_ms, used_hint, submission, feedback, created_at
       FROM attempts WHERE user_id = $1 AND challenge_id = $2 ORDER BY id DESC LIMIT 20`,
      [req.user.id, v.id(req.params.id)],
    );
    res.json(rows);
  });

  r.put('/challenges/:id/favorite', requireAuth, async (req, res) => {
    const c = await getChallenge(req.params.id);
    const { rows } = await db.query('SELECT 1 FROM favorites WHERE user_id = $1 AND challenge_id = $2', [req.user.id, c.id]);
    if (req.body.favorite && !rows.length) {
      await db.query('INSERT INTO favorites (user_id, challenge_id) VALUES ($1, $2)', [req.user.id, c.id]);
    } else if (!req.body.favorite && rows.length) {
      await db.query('DELETE FROM favorites WHERE user_id = $1 AND challenge_id = $2', [req.user.id, c.id]);
    }
    res.json({ favorite: !!req.body.favorite });
  });

  r.post('/reports', requireAuth, async (req, res) => {
    const category = v.oneOf(req.body.category, ['bug', 'error', 'inappropriate'], 'category');
    const message = v.str(req.body.message, { min: 5, max: 2000, field: 'message' });
    const challengeId = req.body.challengeId ? v.id(req.body.challengeId) : null;
    await db.query(
      'INSERT INTO reports (user_id, challenge_id, category, message) VALUES ($1, $2, $3, $4)',
      [req.user.id, challengeId, category, message],
    );
    res.status(201).json({ ok: true });
  });

  return r;
};

module.exports.publicChallenge = publicChallenge;
module.exports.lang = lang;
module.exports.localize = localize;
