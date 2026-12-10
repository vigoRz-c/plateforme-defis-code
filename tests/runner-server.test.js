const test = require('node:test');
const assert = require('node:assert/strict');
const { createRunner } = require('../src/services/runner');
const { createRunnerServer } = require('../src/runner-server');

test('exécuteur isolé distant', async (t) => {
  const local = createRunner({ timeoutMs: 500, memoryMb: 64, concurrency: 2, cacheSize: 0 });
  const server = createRunnerServer({ token: 'jeton-de-test', runner: local });
  await new Promise((resolve) => server.listen(0, resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  t.after(() => server.close());

  const remote = createRunner({ timeoutMs: 500, memoryMb: 64, concurrency: 2, cacheSize: 10, remoteUrl: url, remoteToken: 'jeton-de-test' });
  const challenge = { id: 1, kind: 'code', spec: { tests: [{ fn: 'f', args: [2], expected: 4 }] } };

  await t.test("l'application délègue la correction au conteneur runner", async () => {
    assert.equal((await remote.evaluate(challenge, 'function f(x) { return x * 2; }')).ok, true);
    assert.equal((await remote.evaluate(challenge, 'function f(x) { while (true) {} }')).ok, false);
    assert.equal(remote.stats().mode, 'remote');
    assert.equal(local.stats().executed, 2);
  });

  await t.test('le runner refuse un appel sans le bon jeton', async () => {
    const res = await fetch(`${url}/run`, { method: 'POST', headers: { 'X-Runner-Token': 'faux' }, body: '{}' });
    assert.equal(res.status, 401);
    const bad = createRunner({ timeoutMs: 500, memoryMb: 64, concurrency: 1, cacheSize: 0, remoteUrl: url, remoteToken: 'mauvais' });
    assert.equal((await bad.evaluate({ ...challenge, id: 2 }, 'function f(x) { return x * 2; }')).error, 'runner_unavailable');
  });

  await t.test('un runner injoignable donne une erreur claire sans planter', async () => {
    const down = createRunner({ timeoutMs: 100, memoryMb: 64, concurrency: 1, cacheSize: 10, remoteUrl: 'http://127.0.0.1:1', remoteToken: 'x' });
    assert.equal((await down.evaluate(challenge, 'function f(x) { return x * 2; }')).error, 'runner_unavailable');
  });

  await t.test('le QCM reste corrigé par l’application', async () => {
    const qcm = { id: 3, kind: 'qcm', spec: { options: ['a', 'b'], answers: [1] } };
    assert.equal((await remote.evaluate(qcm, [1])).ok, true);
  });
});
