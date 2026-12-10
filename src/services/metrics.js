function createMetrics() {
  const state = { total: 0, errors: 0, byStatus: {}, slow: 0, startedAt: Date.now() };
  function middleware(req, res, next) {
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      state.total++;
      state.byStatus[res.statusCode] = (state.byStatus[res.statusCode] || 0) + 1;
      if (res.statusCode >= 500) state.errors++;
      if (ms > 1000) state.slow++;
    });
    next();
  }
  return { middleware, snapshot: () => ({ ...state, byStatus: { ...state.byStatus } }) };
}

module.exports = { createMetrics };
