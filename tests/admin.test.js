const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, register, loginAdmin, request } = require('./helpers');

const newChallenge = {
  subtheme_id: 1, title: 'Carré', statement: 'Écrivez carre(n).', kind: 'code', difficulty: 'easy',
  starter_code: 'function carre(n) {}', spec: { tests: [{ fn: 'carre', args: [3], expected: 9 }] },
};

test('administration', async (t) => {
  const { app, db } = await setup();
  const user = await register(app, 'eleve');
  const admin = await loginAdmin(app);

  await t.test("un utilisateur n'a pas accès à l'administration", async () => {
    for (const path of ['/api/admin/users', '/api/admin/monitoring', '/api/admin/audit']) {
      assert.equal((await user.get(path)).status, 403, path);
      assert.equal((await request(app).get(path)).status, 401, path);
    }
    assert.equal((await user.post('/api/admin/challenges').send(newChallenge)).status, 403);
  });

  let createdId;
  await t.test("l'admin crée un défi sans toucher au code et il est jouable", async () => {
    const res = await admin.post('/api/admin/challenges').send(newChallenge);
    assert.equal(res.status, 201);
    createdId = res.body.id;
    await user.post(`/api/challenges/${createdId}/start`);
    const r = (await user.post(`/api/challenges/${createdId}/submit`).send({ answer: 'function carre(n) { return n * n; }' })).body;
    assert.equal(r.success, true);
  });

  await t.test("l'admin modifie un défi, avec sa version anglaise", async () => {
    const res = await admin.put(`/api/admin/challenges/${createdId}`).send({ ...newChallenge, title: 'Carré parfait', title_en: 'Perfect square', difficulty: 'medium' });
    assert.equal(res.status, 200);
    assert.equal((await user.get(`/api/challenges/${createdId}`)).body.difficulty, 'medium');
    assert.equal((await user.get(`/api/challenges/${createdId}`).set('X-Lang', 'en')).body.title, 'Perfect square');
  });

  await t.test("l'admin gère thèmes et sous-thèmes", async () => {
    const theme = (await admin.post('/api/admin/themes').send({ slug: 'securite', name_fr: 'Sécurité', name_en: 'Security', position: 9 })).body;
    await admin.put(`/api/admin/themes/${theme.id}`).send({ slug: 'securite', name_fr: 'Cybersécurité', name_en: 'Cybersecurity', position: 9 });
    const sub = (await admin.post('/api/admin/subthemes').send({ theme_id: theme.id, slug: 'xss', name_fr: 'XSS', name_en: 'XSS', lesson_fr: 'Échapper les sorties.' })).body;
    await admin.put(`/api/admin/subthemes/${sub.id}`).send({ theme_id: theme.id, slug: 'xss', name_fr: 'Faille XSS', name_en: 'XSS flaw', lesson_fr: 'Toujours échapper.' });
    const lesson = (await user.get(`/api/subthemes/${sub.id}`)).body;
    assert.equal(lesson.name_fr, 'Faille XSS');
    assert.equal(lesson.theme_name_fr, 'Cybersécurité');
    assert.equal((await user.put(`/api/admin/themes/${theme.id}`).send({})).status, 403);
    await admin.delete(`/api/admin/themes/${theme.id}`);
    assert.equal((await user.get(`/api/subthemes/${sub.id}`)).status, 404);
  });

  await t.test('une correction invalide est refusée', async () => {
    const bad = { ...newChallenge, spec: { tests: [{ fn: 'process.exit', args: [] }] } };
    assert.equal((await admin.post('/api/admin/challenges').send(bad)).body.error, 'invalid_spec');
    assert.equal((await admin.post('/api/admin/challenges').send({ ...newChallenge, kind: 'qcm', spec: { options: ['a'] } })).body.error, 'invalid_spec');
  });

  await t.test('les statistiques par défi sont calculées', async () => {
    const stats = (await admin.get('/api/admin/stats/challenges')).body;
    const s = stats.find((x) => x.id === createdId);
    assert.equal(s.attempts, 1);
    assert.equal(s.success_rate, 1);
    assert.equal(s.verdict, 'not_enough_data');
  });

  await t.test('gestion des rôles et des utilisateurs', async () => {
    const users = (await admin.get('/api/admin/users')).body;
    const eleve = users.find((u) => u.username === 'eleve');
    assert.equal(eleve.password_hash, undefined);
    const self = users.find((u) => u.username === 'admin');
    assert.equal((await admin.put(`/api/admin/users/${self.id}/role`).send({ role: 'user' })).body.error, 'cannot_change_own_role');
    assert.equal((await admin.put(`/api/admin/users/${eleve.id}/role`).send({ role: 'superadmin' })).status, 400);
  });

  await t.test("le verrouillage bloque l'appli sauf pour l'admin", async () => {
    await admin.put('/api/admin/lock').send({ locked: true });
    assert.equal((await user.get('/api/themes')).status, 503);
    assert.equal((await request(app).get('/api/themes')).body.error, 'app_locked');
    assert.equal((await admin.get('/api/themes')).status, 200);
    assert.equal((await request(app).get('/api/health')).status, 200);
    assert.equal((await request(app).get('/api/status')).body.locked, true);
    await admin.put('/api/admin/lock').send({ locked: false });
    assert.equal((await user.get('/api/themes')).status, 200);
  });

  await t.test('les signalements se traitent', async () => {
    await user.post('/api/reports').send({ category: 'error', message: 'Énoncé ambigu', challengeId: createdId });
    const [report] = (await admin.get('/api/admin/reports')).body;
    assert.equal(report.username, 'eleve');
    assert.equal((await admin.put(`/api/admin/reports/${report.id}`).send({ status: 'closed' })).status, 200);
  });

  await t.test('les traductions se modifient sans toucher au code', async () => {
    await admin.put('/api/admin/translations/en').send({ key: 'home.title', value: 'Learn by coding' });
    assert.equal((await request(app).get('/api/i18n/en')).body['home.title'], 'Learn by coding');
    assert.equal((await request(app).get('/api/i18n/de')).status, 400);
  });

  await t.test('le monitoring expose mémoire, requêtes, file et cache', async () => {
    const m = (await admin.get('/api/admin/monitoring')).body;
    assert.ok(m.memory_mb.heap_used > 0);
    assert.ok(m.requests.total > 0);
    assert.equal(typeof m.runner.cache.hits, 'number');
    assert.ok(m.db.users >= 2);
  });

  await t.test("les mentions légales restent lisibles même quand l'appli est verrouillée", async () => {
    await admin.put('/api/admin/lock').send({ locked: true });
    const res = await request(app).get('/api/legal');
    await admin.put('/api/admin/lock').send({ locked: false });
    assert.equal(res.status, 200);
    assert.ok('hostName' in res.body);
  });

  await t.test('les métriques Prometheus sont exposées', async () => {
    const res = await request(app).get('/metrics');
    assert.equal(res.status, 200);
    assert.match(res.text, /^defis_http_requests_total\{status="200"\} \d+$/m);
    assert.match(res.text, /^defis_http_request_duration_seconds_bucket\{le="\+Inf"\} \d+$/m);
    assert.match(res.text, /^defis_users \d+$/m);
    assert.match(res.text, /^defis_runner_executions_total \d+$/m);
  });

  await t.test('les actions importantes sont journalisées', async () => {
    await admin.delete(`/api/admin/challenges/${createdId}`);
    const actions = (await admin.get('/api/admin/audit')).body.map((l) => l.action);
    for (const a of ['challenge_created', 'challenge_updated', 'theme_created', 'theme_deleted', 'subtheme_updated', 'challenge_deleted', 'app_locked', 'app_unlocked', 'translation_updated', 'login']) {
      assert.ok(actions.includes(a), a);
    }
  });

  await t.test('les entrées invalides sont rejetées proprement', async () => {
    assert.equal((await user.get('/api/challenges/abc')).status, 400);
    assert.equal((await user.get('/api/challenges/99999')).status, 404);
    const bad = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json');
    assert.equal(bad.status, 400);
    assert.equal((await request(app).get('/api/inexistant')).status, 404);
    const { rows } = await db.query('SELECT COUNT(*) AS n FROM themes');
    assert.equal(Number(rows[0].n), 4);
  });
});
