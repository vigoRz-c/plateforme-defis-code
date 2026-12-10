const OPEN_PATHS = ['/api/health', '/api/auth/login', '/api/auth/logout', '/api/auth/me', '/api/status', '/api/legal'];

function appLock(settings) {
  return async (req, res, next) => {
    if (!req.path.startsWith('/api/') || OPEN_PATHS.includes(req.path)) return next();
    if (req.user?.role === 'admin') return next();
    if (await settings.isLocked()) return res.status(503).json({ error: 'app_locked' });
    next();
  };
}

module.exports = { appLock };
