const express = require('express');
const path = require('node:path');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');
const config = require('./config');
const { loadUser } = require('./middleware/auth');
const { appLock } = require('./middleware/lock');
const { createSettings } = require('./services/settings');
const { createRunner } = require('./services/runner');
const { createMetrics } = require('./services/metrics');
const { createMailer } = require('./services/mailer');

function createApp({ db, runner = createRunner(config.runner), mailer = createMailer(), logger = console, rateLimits = config.rateLimit } = {}) {
  const app = express();
  const settings = createSettings(db);
  const metrics = createMetrics();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(metrics.middleware);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'"], imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"] },
    },
  }));
  app.use('/api', rateLimit({ windowMs: rateLimits.windowMs, limit: rateLimits.max, standardHeaders: 'draft-8', legacyHeaders: false }));
  app.use(['/api/auth/login', '/api/auth/register', '/api/auth/forgot', '/api/auth/reset'],
    rateLimit({ windowMs: rateLimits.windowMs, limit: rateLimits.authMax, standardHeaders: 'draft-8', legacyHeaders: false }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(loadUser(db));
  app.use(appLock(settings));

  app.get('/api/health', async (req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'db_unavailable' });
    }
  });
  app.get('/api/status', async (req, res) => res.json({ locked: await settings.isLocked() }));
  app.get('/api/legal', (req, res) => res.json(config.legal));
  app.get('/metrics', async (req, res) => {
    const { rows: [counts] } = await db.query(
      'SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM attempts) AS attempts',
    );
    res.type('text/plain; version=0.0.4').send(metrics.prometheus({
      runner: runner.stats(), users: Number(counts.users), attempts: Number(counts.attempts), locked: await settings.isLocked(),
    }));
  });

  app.use('/api/auth', require('./routes/auth')({ db, mailer }));
  app.use('/api/i18n', require('./routes/i18n')({ db }));
  app.use('/api/admin', require('./routes/admin')({ db, settings, runner, metrics }));
  app.use('/api', require('./routes/learn')({ db, runner }));
  app.use('/api', require('./routes/me')({ db }));

  app.use('/api', (req, res) => res.status(404).json({ error: 'not_found' }));

  app.use('/vendor/bootstrap', express.static(path.join(__dirname, '..', 'node_modules', 'bootstrap', 'dist'), { maxAge: '30d' }));
  app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: config.env === 'production' ? '1h' : 0 }));

  app.use((err, req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid_json' });
    if (err.status && err.code) return res.status(err.status).json({ error: err.code });
    logger.error(`[error] ${req.method} ${req.path}`, err);
    res.status(500).json({ error: 'server_error' });
  });

  return app;
}

module.exports = { createApp };
