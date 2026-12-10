const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, register, request } = require('./helpers');

async function idOf(db, title) {
  const { rows: [c] } = await db.query('SELECT id FROM challenges WHERE title = $1', [title]);
  return c.id;
}

test('défis, points et progression', async (t) => {
  const { app, db } = await setup();
  const alice = await register(app, 'alice');
  const somme = await idOf(db, 'Somme de deux nombres');

  await t.test('les thèmes du cahier des charges sont présents', async () => {
    const themes = (await request(app).get('/api/themes')).body;
    assert.deepEqual(themes.map((x) => x.slug), ['web', 'programmation', 'sql', 'reseau']);
    const reseau = themes.find((x) => x.slug === 'reseau');
    assert.deepEqual(reseau.subthemes.map((s) => s.slug), ['tcp', 'http', 'dns', 'adressage-ip']);
  });

  await t.test('une fiche de cours et un exemple précèdent les défis', async () => {
    const sub = (await request(app).get('/api/subthemes/1')).body;
    assert.ok(sub.lesson_fr.length > 20);
    assert.ok(sub.example_code.length > 0);
    assert.ok(sub.challenges.length > 0);
  });

  await t.test("les défis s'affichent en anglais quand on le demande", async () => {
    const en = (await request(app).get(`/api/challenges/${somme}`).set('X-Lang', 'en')).body;
    assert.equal(en.title, 'Sum of two numbers');
    assert.match(en.statement, /^Write a function somme/);
    const fr = (await request(app).get(`/api/challenges/${somme}`)).body;
    assert.equal(fr.title, 'Somme de deux nombres');
    const { rows: [{ n }] } = await db.query('SELECT COUNT(*) AS n FROM challenges WHERE title_en IS NULL');
    assert.equal(Number(n), 0);
  });

  await t.test('la correction et les tests cachés ne sont jamais envoyés au client', async () => {
    const c = (await request(app).get(`/api/challenges/${somme}`)).body;
    assert.equal(c.spec.tests.length, 2);
    assert.equal(c.hint, undefined);
    const qcmId = await idOf(db, 'La bonne balise de lien');
    const q = (await request(app).get(`/api/challenges/${qcmId}`)).body;
    assert.equal(q.spec.answers, undefined);
    const sqlId = await idOf(db, 'Élèves majeurs');
    assert.equal((await request(app).get(`/api/challenges/${sqlId}`)).body.spec.expected_query, undefined);
  });

  await t.test('il faut être connecté et avoir démarré le défi pour répondre', async () => {
    assert.equal((await request(app).post(`/api/challenges/${somme}/submit`).send({ answer: 'x' })).status, 401);
    assert.equal((await alice.post(`/api/challenges/${somme}/submit`).send({ answer: 'x' })).body.error, 'not_started');
  });

  await t.test('une mauvaise réponse est enregistrée sans points', async () => {
    await alice.post(`/api/challenges/${somme}/start`);
    const r = (await alice.post(`/api/challenges/${somme}/submit`).send({ answer: 'function somme(a, b) { return a * b; }' })).body;
    assert.equal(r.success, false);
    assert.equal(r.score, 0);
    const hidden = r.results.find((x) => x.hidden);
    assert.equal(hidden.expected, undefined);
  });

  await t.test('une bonne réponse rapporte des points et un badge', async () => {
    const r = (await alice.post(`/api/challenges/${somme}/submit`).send({ answer: 'function somme(a, b) { return a + b; }' })).body;
    assert.equal(r.success, true);
    assert.equal(r.score, 10);
    assert.equal(r.rewards.badges[0].code, 'first_success');
    assert.equal(r.rewards.streak, 1);
  });

  await t.test("l'historique garde les essais, erreurs et réussites", async () => {
    const h = (await alice.get(`/api/challenges/${somme}/attempts`)).body;
    assert.equal(h.length, 2);
    assert.deepEqual(h.map((a) => a.success), [true, false]);
  });

  await t.test("un indice réduit le score", async () => {
    const fib = await idOf(db, 'Fibonacci');
    await alice.post(`/api/challenges/${fib}/start`);
    const hint = (await alice.post(`/api/challenges/${fib}/hint`)).body;
    assert.match(hint.hint, /fib/);
    const r = (await alice.post(`/api/challenges/${fib}/submit`).send({ answer: 'function fib(n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }' })).body;
    assert.equal(r.success, true);
    assert.equal(r.score, 14);
  });

  await t.test('un QCM à réponses multiples est corrigé', async () => {
    const http = await idOf(db, 'Codes HTTP');
    await alice.post(`/api/challenges/${http}/start`);
    assert.equal((await alice.post(`/api/challenges/${http}/submit`).send({ answer: [1] })).body.success, false);
    assert.equal((await alice.post(`/api/challenges/${http}/submit`).send({ answer: [2, 1] })).body.success, true);
  });

  await t.test('un défi SQL est corrigé sur une base isolée', async () => {
    const sqlId = await idOf(db, 'Élèves majeurs');
    await alice.post(`/api/challenges/${sqlId}/start`);
    const r = (await alice.post(`/api/challenges/${sqlId}/submit`).send({ answer: "SELECT nom FROM eleves WHERE age > 17" })).body;
    assert.equal(r.success, true);
    const { rows } = await db.query('SELECT COUNT(*) AS n FROM users');
    assert.ok(Number(rows[0].n) >= 1);
  });

  await t.test('dépasser le temps limite donne zéro point', async () => {
    const boucle = await idOf(db, 'Somme d’un tableau');
    await alice.post(`/api/challenges/${boucle}/start`);
    await db.query('UPDATE challenge_sessions SET started_at = $1 WHERE challenge_id = $2', [new Date(Date.now() - 400_000), boucle]);
    const r = (await alice.post(`/api/challenges/${boucle}/submit`).send({ answer: 'function sommeTableau(t) { return t.reduce((a, b) => a + b, 0); }' })).body;
    assert.equal(r.timedOut, true);
    assert.equal(r.score, 0);
  });

  await t.test('le classement compte le meilleur score de chaque défi une seule fois', async () => {
    const bob = await register(app, 'bob');
    await alice.post(`/api/challenges/${somme}/start`);
    await alice.post(`/api/challenges/${somme}/submit`).send({ answer: 'function somme(a, b) { return b + a; }' });
    const board = (await bob.get('/api/leaderboard')).body;
    assert.equal(board[0].username, 'alice');
    assert.equal(board[0].points, 10 + 14 + 20 + 10);
    assert.equal(board.find((x) => x.username === 'bob').points, 0);
    assert.ok(!board.some((x) => x.username === 'admin'));
  });

  await t.test('le dashboard montre points, progression, badges et rang', async () => {
    const d = (await alice.get('/api/me/dashboard')).body;
    assert.equal(d.points, 54);
    assert.equal(d.rank, 1);
    assert.equal(d.progress.length, 4);
    assert.ok(d.badges.length >= 1);
    assert.ok(d.inProgress.length >= 1);
  });

  await t.test('un boss réussi donne le badge et le certificat quand le thème est validé', async () => {
    const reseau = (await db.query("SELECT c.id, c.title FROM challenges c JOIN subthemes s ON s.id = c.subtheme_id JOIN themes t ON t.id = s.theme_id WHERE t.slug = 'reseau'")).rows;
    const answers = {
      'Poignée de main': [1], 'Enregistrement IPv6': [2],
      'Boss Réseau : hôtes': 'function nbHotes(p) { return 2 ** (32 - p) - 2; }',
    };
    let last;
    for (const c of reseau) {
      if (!answers[c.title]) continue;
      await alice.post(`/api/challenges/${c.id}/start`);
      last = (await alice.post(`/api/challenges/${c.id}/submit`).send({ answer: answers[c.title] })).body;
      assert.equal(last.success, true, c.title);
    }
    assert.ok(last.rewards.badges.some((b) => b.code === 'boss_defeated'));
    assert.match(last.rewards.certificate, /^[0-9A-F]{16}$/);
    const cert = (await request(app).get(`/api/certificates/${last.rewards.certificate}`)).body;
    assert.equal(cert.username, 'alice');
    assert.equal(cert.name_fr, 'Réseau');
  });

  await t.test('défi aléatoire, révision, favoris, recherche et signalement', async () => {
    const random = (await alice.get('/api/challenges/random?difficulty=easy')).body;
    assert.ok(random.id);
    assert.equal((await alice.get('/api/challenges/random?difficulty=extreme')).status, 400);
    assert.ok((await alice.get('/api/revision')).body.length > 0);
    await alice.put(`/api/challenges/${somme}/favorite`).send({ favorite: true });
    assert.equal((await alice.get('/api/me/dashboard')).body.favorites[0].id, somme);
    assert.ok((await request(app).get('/api/search?q=fibo')).body.challenges.length === 1);
    assert.equal((await alice.post('/api/reports').send({ category: 'bug', message: 'Le test 2 est faux', challengeId: somme })).status, 201);
  });

  await t.test('RGPD : export puis suppression du compte', async () => {
    const exp = await alice.get('/api/me/export');
    assert.equal(exp.body.account.username, 'alice');
    assert.ok(exp.body.attempts.length > 0);
    assert.equal(exp.body.account.password_hash, undefined);
    assert.equal((await alice.delete('/api/me')).status, 204);
    const { rows } = await db.query("SELECT COUNT(*) AS n FROM attempts a JOIN users u ON u.id = a.user_id WHERE u.username = 'alice'");
    assert.equal(Number(rows[0].n), 0);
    assert.equal((await alice.get('/api/me/dashboard')).status, 401);
  });
});
