const express = require('express');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const config = require('../config');
const v = require('../validate');
const { signToken, setAuthCookie, clearAuthCookie, requireAuth } = require('../middleware/auth');
const { audit } = require('../services/audit');

const DUMMY_HASH = bcrypt.hashSync('dummy-password-0', 4);

function publicUser(u) {
  return { id: u.id, email: u.email, username: u.username, role: u.role, locale: u.locale, streak: u.streak };
}

module.exports = function authRoutes({ db, mailer }) {
  const r = express.Router();

  r.post('/register', async (req, res) => {
    const email = v.email(req.body.email);
    const username = v.username(req.body.username);
    const password = v.password(req.body.password);
    if (req.body.acceptTerms !== true) throw new v.HttpError(400, 'terms_required');
    const locale = v.LOCALES.includes(req.body.locale) ? req.body.locale : 'fr';
    const { rows: taken } = await db.query('SELECT 1 FROM users WHERE email = $1 OR username = $2', [email, username]);
    if (taken.length) throw new v.HttpError(409, 'account_exists');
    const hash = await bcrypt.hash(password, config.bcryptRounds);
    const { rows: [user] } = await db.query(
      `INSERT INTO users (email, username, password_hash, locale) VALUES ($1, $2, $3, $4)
       RETURNING id, email, username, role, locale, streak`,
      [email, username, hash, locale],
    );
    req.user = user;
    await audit(db, req, 'register');
    setAuthCookie(res, signToken(user));
    res.status(201).json({ user: publicUser(user) });
  });

  r.post('/login', async (req, res) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const { rows: [user] } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !ok) {
      await audit(db, req, 'login_failed', { email });
      throw new v.HttpError(401, 'invalid_credentials');
    }
    req.user = user;
    await audit(db, req, 'login');
    setAuthCookie(res, signToken(user));
    res.json({ user: publicUser(user) });
  });

  r.post('/logout', (req, res) => {
    clearAuthCookie(res);
    res.status(204).end();
  });

  r.get('/me', (req, res) => {
    res.json({ user: req.user ? publicUser(req.user) : null });
  });

  r.put('/me', requireAuth, async (req, res) => {
    const { username, locale, currentPassword, newPassword } = req.body;
    if (username !== undefined) {
      const name = v.username(username);
      const { rows } = await db.query('SELECT 1 FROM users WHERE username = $1 AND id <> $2', [name, req.user.id]);
      if (rows.length) throw new v.HttpError(409, 'username_taken');
      await db.query('UPDATE users SET username = $2 WHERE id = $1', [req.user.id, name]);
    }
    if (locale !== undefined) {
      await db.query('UPDATE users SET locale = $2 WHERE id = $1', [req.user.id, v.oneOf(locale, v.LOCALES, 'locale')]);
    }
    if (newPassword !== undefined) {
      const { rows: [u] } = await db.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
      if (!(await bcrypt.compare(String(currentPassword || ''), u.password_hash))) throw new v.HttpError(401, 'invalid_credentials');
      const hash = await bcrypt.hash(v.password(newPassword), config.bcryptRounds);
      await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [req.user.id, hash]);
      await audit(db, req, 'password_changed');
    }
    const { rows: [user] } = await db.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    res.json({ user: publicUser(user) });
  });

  r.post('/forgot', async (req, res) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const { rows: [user] } = await db.query('SELECT id, email FROM users WHERE email = $1', [email]);
    if (user) {
      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      await db.query(
        'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
        [user.id, tokenHash, new Date(Date.now() + 3600 * 1000)],
      );
      await mailer.sendReset(user.email, token);
      await audit(db, req, 'password_reset_requested', { userId: user.id });
    }
    res.json({ ok: true });
  });

  r.post('/reset', async (req, res) => {
    const token = v.str(req.body.token, { min: 10, max: 200, field: 'token' });
    const password = v.password(req.body.password);
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const { rows: [reset] } = await db.query(
      'SELECT id, user_id, expires_at FROM password_resets WHERE token_hash = $1 AND used = false', [tokenHash],
    );
    if (!reset || new Date(reset.expires_at) < new Date()) throw new v.HttpError(400, 'invalid_token');
    const hash = await bcrypt.hash(password, config.bcryptRounds);
    await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [reset.user_id, hash]);
    await db.query('UPDATE password_resets SET used = true WHERE id = $1', [reset.id]);
    await audit(db, req, 'password_reset', { userId: reset.user_id });
    res.json({ ok: true });
  });

  return r;
};

module.exports.publicUser = publicUser;
