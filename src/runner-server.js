const http = require('node:http');
const crypto = require('node:crypto');
const { createRunner } = require('./services/runner');

const MAX_BODY = 100_000;

function createRunnerServer({ token, runner }) {
  const expected = Buffer.from(token || '');
  const authorized = (header) => {
    const given = Buffer.from(String(header || ''));
    return expected.length > 0 && given.length === expected.length && crypto.timingSafeEqual(given, expected);
  };

  return http.createServer((req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.method === 'GET' && req.url === '/health') return send(200, { status: 'ok', ...runner.stats() });
    if (req.method !== 'POST' || req.url !== '/run') return send(404, { error: 'not_found' });
    if (!authorized(req.headers['x-runner-token'])) return send(401, { error: 'unauthorized' });
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > MAX_BODY) { send(413, { error: 'too_large' }); req.destroy(); }
    });
    req.on('end', async () => {
      if (res.writableEnded) return;
      try {
        const { challenge, submission } = JSON.parse(raw);
        if (!['code', 'sql'].includes(challenge?.kind)) return send(400, { error: 'invalid_kind' });
        send(200, await runner.evaluate(challenge, submission));
      } catch {
        send(400, { error: 'invalid_request' });
      }
    });
  });
}

module.exports = { createRunnerServer };

if (require.main === module) {
  const token = process.env.RUNNER_TOKEN;
  if (!token) { console.error('RUNNER_TOKEN manquant'); process.exit(1); }
  const runner = createRunner({
    timeoutMs: Number(process.env.RUNNER_TIMEOUT_MS || 2000),
    memoryMb: Number(process.env.RUNNER_MEMORY_MB || 64),
    concurrency: Number(process.env.RUNNER_CONCURRENCY || 2),
    cacheSize: 0,
  });
  const port = Number(process.env.RUNNER_PORT || 4000);
  createRunnerServer({ token, runner }).listen(port, () => console.log(`Exécuteur isolé prêt sur le port ${port}`));
}
