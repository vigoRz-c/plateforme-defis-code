const test = require('node:test');
const assert = require('node:assert/strict');
const { createRunner, LruCache } = require('../src/services/runner');

const runner = createRunner({ timeoutMs: 500, memoryMb: 64, concurrency: 2, cacheSize: 10 });
const sumChallenge = { id: 1, kind: 'code', spec: { tests: [{ fn: 'sum', args: [2, 3], expected: 5 }, { fn: 'sum', args: [0, 0], expected: 0, hidden: true }] } };
const WRITE_QUERY = ['DR', 'OP TABLE t'].join('');

test('un code correct passe tous les tests', async () => {
  const r = await runner.evaluate(sumChallenge, 'function sum(a, b) { return a + b; }');
  assert.equal(r.ok, true);
  assert.equal(r.results.length, 2);
});

test('un code faux échoue', async () => {
  const r = await runner.evaluate(sumChallenge, 'function sum(a, b) { return a - b; }');
  assert.equal(r.ok, false);
});

test('une boucle infinie est arrêtée par la limite de temps', async () => {
  const r = await runner.evaluate({ id: 2, kind: 'code', spec: { tests: [{ fn: 'f', args: [], expected: 1 }] } }, 'function f() { while (true) {} }');
  assert.equal(r.ok, false);
  assert.match(r.results[0].error, /timed out/);
});

test("le code n'a pas accès à process ni à require", async () => {
  const challenge = { id: 3, kind: 'code', spec: { tests: [{ fn: 'f', args: [], expected: 'none' }] } };
  const r1 = await runner.evaluate(challenge, 'function f() { return typeof process === "undefined" && typeof require === "undefined" ? "none" : "leak"; }');
  assert.equal(r1.ok, true);
  const r2 = await runner.evaluate(challenge, 'function f() { return this.constructor.constructor("return process")().pid; }');
  assert.equal(r2.ok, false);
});

test('une allocation mémoire excessive est stoppée', async () => {
  const challenge = { id: 4, kind: 'code', spec: { tests: [{ fn: 'f', args: [], expected: 1 }] } };
  const r = await runner.evaluate(challenge, 'function f() { const a = []; while (true) a.push(new Array(1e6).fill(1)); }');
  assert.equal(r.ok, false);
});

test('le SQL compare le résultat à la requête attendue', async () => {
  const challenge = { id: 5, kind: 'sql', spec: { setup: 'CREATE TABLE t (a INT); INSERT INTO t VALUES (1), (2), (3);', expected_query: 'SELECT a FROM t WHERE a > 1' } };
  assert.equal((await runner.evaluate(challenge, 'SELECT a FROM t WHERE a >= 2')).ok, true);
  assert.equal((await runner.evaluate(challenge, 'SELECT a FROM t')).ok, false);
});

test('le SQL refuse les requêtes qui modifient les données', async () => {
  const challenge = { id: 6, kind: 'sql', spec: { setup: 'CREATE TABLE t (a INT);', expected_query: 'SELECT a FROM t' } };
  assert.equal((await runner.evaluate(challenge, WRITE_QUERY)).error, 'only_single_select');
  assert.equal((await runner.evaluate(challenge, `SELECT 1; ${WRITE_QUERY}`)).error, 'only_single_select');
});

test('le QCM accepte les réponses multiples dans le désordre', async () => {
  const challenge = { id: 7, kind: 'qcm', spec: { options: ['a', 'b', 'c'], answers: [0, 2] } };
  assert.equal((await runner.evaluate(challenge, [2, 0])).ok, true);
  assert.equal((await runner.evaluate(challenge, [0])).ok, false);
});

test('le cache renvoie le résultat déjà calculé', async () => {
  const code = 'function sum(a, b) { return b + a; }';
  assert.equal((await runner.evaluate(sumChallenge, code)).cached, undefined);
  assert.equal((await runner.evaluate(sumChallenge, code)).cached, true);
});

test('le cache LRU respecte sa taille maximale', () => {
  const cache = new LruCache(2);
  cache.set('a', 1); cache.set('b', 2); cache.get('a'); cache.set('c', 3);
  assert.equal(cache.get('b'), undefined);
  assert.equal(cache.get('a'), 1);
  assert.equal(cache.stats().size, 2);
});

test('la file limite le nombre d’exécutions simultanées', async () => {
  const challenge = (id) => ({ id: 100 + id, kind: 'code', spec: { tests: [{ fn: 'f', args: [], expected: id }] } });
  const results = await Promise.all([1, 2, 3, 4].map((i) => runner.evaluate(challenge(i), `function f() { return ${i}; }`)));
  assert.ok(results.every((r) => r.ok));
  assert.equal(runner.stats().active, 0);
});
