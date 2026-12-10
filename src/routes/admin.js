const express = require('express');
const v = require('../validate');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../services/audit');

const KINDS = ['code', 'qcm', 'sql'];
const DIFFICULTIES = ['easy', 'medium', 'hard'];

function validateSpec(kind, spec) {
  if (!spec || typeof spec !== 'object') throw new v.HttpError(400, 'invalid_spec');
  if (kind === 'code') {
    if (!Array.isArray(spec.tests) || !spec.tests.length) throw new v.HttpError(400, 'invalid_spec');
    for (const t of spec.tests) {
      if (typeof t.fn !== 'string' || !/^[A-Za-z_$][\w$]*$/.test(t.fn) || !Array.isArray(t.args ?? [])) {
        throw new v.HttpError(400, 'invalid_spec');
      }
    }
  } else if (kind === 'qcm') {
    if (!Array.isArray(spec.options) || spec.options.length < 2 || !Array.isArray(spec.answers) || !spec.answers.length) {
      throw new v.HttpError(400, 'invalid_spec');
    }
  } else if (kind === 'sql') {
    if (typeof spec.setup !== 'string' || typeof spec.expected_query !== 'string') throw new v.HttpError(400, 'invalid_spec');
  }
  return spec;
}

function challengeInput(body) {
  const kind = v.oneOf(body.kind, KINDS, 'kind');
  return {
    subtheme_id: v.id(body.subtheme_id),
    title: v.str(body.title, { min: 3, max: 200, field: 'title' }),
    statement: v.str(body.statement, { min: 3, max: 10000, field: 'statement' }),
    title_en: body.title_en ? v.str(body.title_en, { max: 200, field: 'title_en' }) : null,
    statement_en: body.statement_en ? v.str(body.statement_en, { max: 10000, field: 'statement_en' }) : null,
    hint_en: body.hint_en ? v.str(body.hint_en, { max: 2000, field: 'hint_en' }) : null,
    kind,
    difficulty: v.oneOf(body.difficulty, DIFFICULTIES, 'difficulty'),
    is_boss: !!body.is_boss,
    time_limit_sec: body.time_limit_sec ? Math.max(10, Math.min(7200, Number(body.time_limit_sec) | 0)) : null,
    hint: body.hint ? v.str(body.hint, { max: 2000, field: 'hint' }) : null,
    hint_penalty: Math.max(0, Math.min(100, Number(body.hint_penalty ?? 30) | 0)),
    starter_code: body.starter_code ? v.str(body.starter_code, { max: 10000, field: 'starter_code' }) : '',
    spec: validateSpec(kind, body.spec),
    published: body.published !== false,
  };
}

module.exports = function adminRoutes({ db, settings, runner, metrics }) {
  const r = express.Router();
  r.use(requireRole('admin'));

  r.get('/users', async (req, res) => {
    const { rows } = await db.query('SELECT id, email, username, role, locale, streak, created_at FROM users ORDER BY id');
    res.json(rows);
  });

  r.put('/users/:id/role', async (req, res) => {
    const id = v.id(req.params.id);
    const role = v.oneOf(req.body.role, ['user', 'admin'], 'role');
    if (id === req.user.id) throw new v.HttpError(400, 'cannot_change_own_role');
    await db.query('UPDATE users SET role = $2 WHERE id = $1', [id, role]);
    await audit(db, req, 'user_role_changed', { target: id, role });
    res.json({ ok: true });
  });

  r.delete('/users/:id', async (req, res) => {
    const id = v.id(req.params.id);
    if (id === req.user.id) throw new v.HttpError(400, 'cannot_delete_self');
    await db.query('DELETE FROM users WHERE id = $1', [id]);
    await audit(db, req, 'user_deleted', { target: id });
    res.status(204).end();
  });

  r.get('/challenges', async (req, res) => {
    const { rows } = await db.query('SELECT * FROM challenges ORDER BY id');
    res.json(rows);
  });

  r.post('/challenges', async (req, res) => {
    const c = challengeInput(req.body);
    const { rows: [created] } = await db.query(
      `INSERT INTO challenges (subtheme_id, title, statement, kind, difficulty, is_boss, time_limit_sec, hint, hint_penalty, starter_code, spec, published, title_en, statement_en, hint_en)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING id`,
      [c.subtheme_id, c.title, c.statement, c.kind, c.difficulty, c.is_boss, c.time_limit_sec, c.hint, c.hint_penalty, c.starter_code, JSON.stringify(c.spec), c.published, c.title_en, c.statement_en, c.hint_en],
    );
    await audit(db, req, 'challenge_created', { id: created.id, title: c.title });
    res.status(201).json(created);
  });

  r.put('/challenges/:id', async (req, res) => {
    const id = v.id(req.params.id);
    const c = challengeInput(req.body);
    await db.query(
      `UPDATE challenges SET subtheme_id = $2, title = $3, statement = $4, kind = $5, difficulty = $6, is_boss = $7,
       time_limit_sec = $8, hint = $9, hint_penalty = $10, starter_code = $11, spec = $12, published = $13,
       title_en = $14, statement_en = $15, hint_en = $16 WHERE id = $1`,
      [id, c.subtheme_id, c.title, c.statement, c.kind, c.difficulty, c.is_boss, c.time_limit_sec, c.hint, c.hint_penalty, c.starter_code, JSON.stringify(c.spec), c.published, c.title_en, c.statement_en, c.hint_en],
    );
    await audit(db, req, 'challenge_updated', { id });
    res.json({ ok: true });
  });

  r.delete('/challenges/:id', async (req, res) => {
    const id = v.id(req.params.id);
    await db.query('DELETE FROM challenges WHERE id = $1', [id]);
    await audit(db, req, 'challenge_deleted', { id });
    res.status(204).end();
  });

  function themeInput(body) {
    return {
      slug: v.str(body.slug, { min: 2, max: 50, field: 'slug' }),
      name_fr: v.str(body.name_fr, { min: 2, max: 100, field: 'name' }),
      name_en: v.str(body.name_en, { min: 2, max: 100, field: 'name' }),
      position: Number(body.position) | 0,
    };
  }

  function subthemeInput(body) {
    return {
      ...themeInput(body),
      theme_id: v.id(body.theme_id),
      lesson_fr: v.str(String(body.lesson_fr ?? ''), { max: 20000, field: 'lesson' }),
      lesson_en: v.str(String(body.lesson_en ?? ''), { max: 20000, field: 'lesson' }),
      example_code: v.str(String(body.example_code ?? ''), { max: 20000, field: 'example' }),
    };
  }

  r.get('/themes', async (req, res) => {
    const { rows: themes } = await db.query('SELECT * FROM themes ORDER BY position, id');
    const { rows: subs } = await db.query('SELECT * FROM subthemes ORDER BY position, id');
    res.json(themes.map((t) => ({ ...t, subthemes: subs.filter((s) => s.theme_id === t.id) })));
  });

  r.post('/themes', async (req, res) => {
    const t = themeInput(req.body);
    const { rows: [created] } = await db.query(
      'INSERT INTO themes (slug, name_fr, name_en, position) VALUES ($1, $2, $3, $4) RETURNING id',
      [t.slug, t.name_fr, t.name_en, t.position],
    );
    await audit(db, req, 'theme_created', { id: created.id, slug: t.slug });
    res.status(201).json(created);
  });

  r.put('/themes/:id', async (req, res) => {
    const id = v.id(req.params.id);
    const t = themeInput(req.body);
    await db.query('UPDATE themes SET slug = $2, name_fr = $3, name_en = $4, position = $5 WHERE id = $1',
      [id, t.slug, t.name_fr, t.name_en, t.position]);
    await audit(db, req, 'theme_updated', { id });
    res.json({ ok: true });
  });

  r.delete('/themes/:id', async (req, res) => {
    const id = v.id(req.params.id);
    await db.query('DELETE FROM themes WHERE id = $1', [id]);
    await audit(db, req, 'theme_deleted', { id });
    res.status(204).end();
  });

  r.post('/subthemes', async (req, res) => {
    const s = subthemeInput(req.body);
    const { rows: [created] } = await db.query(
      `INSERT INTO subthemes (theme_id, slug, name_fr, name_en, lesson_fr, lesson_en, example_code, position)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [s.theme_id, s.slug, s.name_fr, s.name_en, s.lesson_fr, s.lesson_en, s.example_code, s.position],
    );
    await audit(db, req, 'subtheme_created', { id: created.id });
    res.status(201).json(created);
  });

  r.put('/subthemes/:id', async (req, res) => {
    const id = v.id(req.params.id);
    const s = subthemeInput(req.body);
    await db.query(
      `UPDATE subthemes SET theme_id = $2, slug = $3, name_fr = $4, name_en = $5, lesson_fr = $6, lesson_en = $7,
       example_code = $8, position = $9 WHERE id = $1`,
      [id, s.theme_id, s.slug, s.name_fr, s.name_en, s.lesson_fr, s.lesson_en, s.example_code, s.position],
    );
    await audit(db, req, 'subtheme_updated', { id });
    res.json({ ok: true });
  });

  r.delete('/subthemes/:id', async (req, res) => {
    const id = v.id(req.params.id);
    await db.query('DELETE FROM subthemes WHERE id = $1', [id]);
    await audit(db, req, 'subtheme_deleted', { id });
    res.status(204).end();
  });

  r.get('/stats/challenges', async (req, res) => {
    const { rows } = await db.query(
      `SELECT c.id, c.title, c.difficulty,
              COUNT(a.id) AS attempts,
              SUM(CASE WHEN a.success THEN 1 ELSE 0 END) AS successes,
              COUNT(DISTINCT a.user_id) AS users,
              AVG(a.duration_ms) AS avg_duration_ms
       FROM challenges c LEFT JOIN attempts a ON a.challenge_id = c.id
       GROUP BY c.id, c.title, c.difficulty ORDER BY c.id`,
    );
    res.json(rows.map((x) => {
      const attempts = Number(x.attempts);
      const rate = attempts ? Number(x.successes) / attempts : null;
      return {
        id: x.id, title: x.title, difficulty: x.difficulty, attempts, successes: Number(x.successes || 0),
        users: Number(x.users), avg_duration_ms: x.avg_duration_ms ? Math.round(Number(x.avg_duration_ms)) : null,
        success_rate: rate,
        verdict: rate === null || attempts < 5 ? 'not_enough_data' : rate < 0.2 ? 'too_hard' : rate > 0.9 ? 'too_easy' : 'ok',
      };
    }));
  });

  r.get('/reports', async (req, res) => {
    const { rows } = await db.query(
      `SELECT r.*, u.username, c.title AS challenge_title FROM reports r
       LEFT JOIN users u ON u.id = r.user_id LEFT JOIN challenges c ON c.id = r.challenge_id ORDER BY r.id DESC`,
    );
    res.json(rows);
  });

  r.put('/reports/:id', async (req, res) => {
    const status = v.oneOf(req.body.status, ['open', 'in_progress', 'closed'], 'status');
    await db.query('UPDATE reports SET status = $2 WHERE id = $1', [v.id(req.params.id), status]);
    await audit(db, req, 'report_updated', { id: Number(req.params.id), status });
    res.json({ ok: true });
  });

  r.get('/certificates', async (req, res) => {
    const { rows } = await db.query(
      `SELECT c.code, c.issued_at, u.username, t.name_fr AS theme FROM certificates c
       JOIN users u ON u.id = c.user_id JOIN themes t ON t.id = c.theme_id ORDER BY c.issued_at DESC`,
    );
    res.json(rows);
  });

  r.get('/audit', async (req, res) => {
    const { rows } = await db.query(
      `SELECT l.id, l.action, l.details, l.ip, l.created_at, u.username FROM audit_log l
       LEFT JOIN users u ON u.id = l.user_id ORDER BY l.id DESC LIMIT 200`,
    );
    res.json(rows);
  });

  r.get('/lock', async (req, res) => {
    res.json({ locked: await settings.isLocked() });
  });

  r.put('/lock', async (req, res) => {
    const locked = !!req.body.locked;
    await settings.set('app_locked', locked);
    await audit(db, req, locked ? 'app_locked' : 'app_unlocked');
    res.json({ locked });
  });

  r.get('/translations/:locale', async (req, res) => {
    const locale = v.oneOf(req.params.locale, v.LOCALES, 'locale');
    const { rows } = await db.query('SELECT key, value FROM translations WHERE locale = $1 ORDER BY key', [locale]);
    res.json(rows);
  });

  r.put('/translations/:locale', async (req, res) => {
    const locale = v.oneOf(req.params.locale, v.LOCALES, 'locale');
    const key = v.str(req.body.key, { min: 1, max: 100, field: 'key' });
    const value = v.str(req.body.value, { max: 2000, field: 'value' });
    await db.query('DELETE FROM translations WHERE locale = $1 AND key = $2', [locale, key]);
    await db.query('INSERT INTO translations (locale, key, value) VALUES ($1, $2, $3)', [locale, key, value]);
    await audit(db, req, 'translation_updated', { locale, key });
    res.json({ ok: true });
  });

  r.get('/monitoring', async (req, res) => {
    const mem = process.memoryUsage();
    const mb = (n) => Math.round((n / 1024 / 1024) * 10) / 10;
    const { rows: [counts] } = await db.query(
      `SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM attempts) AS attempts,
              (SELECT COUNT(*) FROM reports WHERE status = 'open') AS open_reports`,
    );
    res.json({
      uptime_s: Math.round(process.uptime()),
      node: process.version,
      memory_mb: { rss: mb(mem.rss), heap_used: mb(mem.heapUsed), heap_total: mb(mem.heapTotal), external: mb(mem.external) },
      requests: metrics.snapshot(),
      runner: runner.stats(),
      db: { users: Number(counts.users), attempts: Number(counts.attempts), open_reports: Number(counts.open_reports) },
      locked: await settings.isLocked(),
    });
  });

  return r;
};
