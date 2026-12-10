const jwt = require('jsonwebtoken');
const config = require('../config');

const COOKIE = 'token';

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtTtl });
}

function setAuthCookie(res, token) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.env === 'production',
    maxAge: 7 * 24 * 3600 * 1000,
  });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'strict', secure: config.env === 'production' });
}

function loadUser(db) {
  return async (req, _res, next) => {
    const token = req.cookies?.[COOKIE];
    req.user = null;
    if (!token) return next();
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const { rows } = await db.query(
        'SELECT id, email, username, role, locale, streak, last_active_date, created_at FROM users WHERE id = $1',
        [payload.sub],
      );
      req.user = rows[0] || null;
    } catch {
      req.user = null;
    }
    next();
  };
}

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'auth_required' });
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'auth_required' });
    if (req.user.role !== role) return res.status(403).json({ error: 'forbidden' });
    next();
  };
}

module.exports = { signToken, setAuthCookie, clearAuthCookie, loadUser, requireAuth, requireRole };
