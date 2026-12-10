const BUCKETS = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];

function createMetrics() {
  const state = { total: 0, errors: 0, byStatus: {}, slow: 0, startedAt: Date.now() };
  const histogram = { buckets: BUCKETS.map(() => 0), sum: 0, count: 0 };

  function middleware(req, res, next) {
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      state.total++;
      state.byStatus[res.statusCode] = (state.byStatus[res.statusCode] || 0) + 1;
      if (res.statusCode >= 500) state.errors++;
      if (ms > 1000) state.slow++;
      const seconds = ms / 1000;
      BUCKETS.forEach((b, i) => { if (seconds <= b) histogram.buckets[i]++; });
      histogram.sum += seconds;
      histogram.count++;
    });
    next();
  }

  function prometheus(extra) {
    const lines = [];
    const metric = (name, type, help, samples) => {
      lines.push(`# HELP ${name} ${help}`, `# TYPE ${name} ${type}`);
      for (const [labels, value] of samples) lines.push(`${name}${labels} ${value}`);
    };
    const mem = process.memoryUsage();
    metric('defis_http_requests_total', 'counter', 'Requêtes HTTP par code de statut',
      Object.entries(state.byStatus).map(([code, n]) => [`{status="${code}"}`, n]));
    metric('defis_http_request_duration_seconds', 'histogram', 'Durée des requêtes HTTP', [
      ...BUCKETS.map((b, i) => [`_bucket{le="${b}"}`, histogram.buckets[i]]),
      ['_bucket{le="+Inf"}', histogram.count], ['_sum', histogram.sum], ['_count', histogram.count],
    ]);
    metric('defis_process_memory_bytes', 'gauge', 'Mémoire du processus Node.js', [
      ['{type="rss"}', mem.rss], ['{type="heap_used"}', mem.heapUsed], ['{type="heap_total"}', mem.heapTotal],
    ]);
    metric('defis_process_uptime_seconds', 'gauge', 'Durée de fonctionnement', [['', Math.round(process.uptime())]]);
    metric('defis_runner_queue', 'gauge', 'Corrections en attente et en cours', [
      ['{state="queued"}', extra.runner.queued], ['{state="active"}', extra.runner.active],
    ]);
    metric('defis_runner_executions_total', 'counter', 'Corrections exécutées', [['', extra.runner.executed]]);
    metric('defis_runner_cache_total', 'counter', 'Accès au cache des résultats', [
      ['{result="hit"}', extra.runner.cache.hits], ['{result="miss"}', extra.runner.cache.misses],
    ]);
    metric('defis_users', 'gauge', 'Comptes utilisateurs', [['', extra.users]]);
    metric('defis_attempts_total', 'counter', 'Tentatives enregistrées', [['', extra.attempts]]);
    metric('defis_app_locked', 'gauge', "1 si l'application est verrouillée", [['', extra.locked ? 1 : 0]]);
    return `${lines.join('\n')}\n`;
  }

  return { middleware, prometheus, snapshot: () => ({ ...state, byStatus: { ...state.byStatus } }) };
}

module.exports = { createMetrics };
