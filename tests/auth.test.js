const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, register, request } = require('./helpers');

test('authentification', async (t) => {
  const { app, db, resets } = await setup();

  await t.test("l'inscription crée un compte et un cookie httpOnly", async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'Bob@Test.local', username: 'bob', password: 'motdepasse123', acceptTerms: true });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.email, 'bob@test.local');
    assert.equal(res.body.user.role, 'user');
    assert.match(res.headers['set-cookie'][0], /HttpOnly/);
    assert.match(res.headers['set-cookie'][0], /SameSite=Strict/);
  });

  await t.test('le mot de passe est haché avec bcrypt', async () => {
    const { rows: [u] } = await db.query("SELECT password_hash FROM users WHERE username = 'bob'");
    assert.notEqual(u.password_hash, 'motdepasse123');
    assert.match(u.password_hash, /^\$2[aby]\$/);
  });

  await t.test('les doublons, mots de passe faibles et CGU non acceptées sont refusés', async () => {
    const base = { email: 'x@test.local', username: 'xavier', password: 'motdepasse123', acceptTerms: true };
    assert.equal((await request(app).post('/api/auth/register').send({ ...base, email: 'bob@test.local' })).status, 409);
    assert.equal((await request(app).post('/api/auth/register').send({ ...base, password: 'court' })).body.error, 'invalid_password');
    assert.equal((await request(app).post('/api/auth/register').send({ ...base, password: 'aaaaaaaaaaaa' })).body.error, 'weak_password');
    assert.equal((await request(app).post('/api/auth/register').send({ ...base, acceptTerms: false })).body.error, 'terms_required');
    assert.equal((await request(app).post('/api/auth/register').send({ ...base, username: "x' OR 1=1--" })).body.error, 'invalid_username');
  });

  await t.test('la connexion échoue avec un mauvais mot de passe ou une injection SQL', async () => {
    assert.equal((await request(app).post('/api/auth/login').send({ email: 'bob@test.local', password: 'mauvais12345' })).status, 401);
    assert.equal((await request(app).post('/api/auth/login').send({ email: "' OR '1'='1", password: "' OR '1'='1" })).status, 401);
    assert.equal((await request(app).post('/api/auth/login').send({ email: { $ne: null }, password: 'x' })).status, 401);
  });

  await t.test('connexion, profil et déconnexion', async () => {
    const agent = request.agent(app);
    assert.equal((await agent.post('/api/auth/login').send({ email: 'BOB@test.local', password: 'motdepasse123' })).status, 200);
    assert.equal((await agent.get('/api/auth/me')).body.user.username, 'bob');
    assert.equal((await agent.put('/api/auth/me').send({ username: 'bobby', locale: 'en' })).body.user.locale, 'en');
    assert.equal((await agent.post('/api/auth/logout')).status, 204);
    assert.equal((await agent.get('/api/auth/me')).body.user, null);
  });

  await t.test('un jeton falsifié est ignoré', async () => {
    const res = await request(app).get('/api/me/dashboard').set('Cookie', 'token=eyJhbGciOiJub25lIn0.eyJzdWIiOjF9.');
    assert.equal(res.status, 401);
  });

  await t.test('changer de mot de passe demande l’ancien', async () => {
    const agent = await register(app, 'carla');
    assert.equal((await agent.put('/api/auth/me').send({ currentPassword: 'faux', newPassword: 'nouveaupass123' })).status, 401);
    assert.equal((await agent.put('/api/auth/me').send({ currentPassword: 'motdepasse123', newPassword: 'nouveaupass123' })).status, 200);
    assert.equal((await request(app).post('/api/auth/login').send({ email: 'carla@test.local', password: 'nouveaupass123' })).status, 200);
  });

  await t.test('récupération du mot de passe par lien à usage unique', async () => {
    assert.equal((await request(app).post('/api/auth/forgot').send({ email: 'inconnu@test.local' })).status, 200);
    assert.equal(resets.length, 0);
    await request(app).post('/api/auth/forgot').send({ email: 'carla@test.local' });
    assert.equal(resets.length, 1);
    const { token } = resets[0];
    assert.equal((await request(app).post('/api/auth/reset').send({ token, password: 'encoreunpass123' })).status, 200);
    assert.equal((await request(app).post('/api/auth/reset').send({ token, password: 'encoreunpass123' })).body.error, 'invalid_token');
    assert.equal((await request(app).post('/api/auth/login').send({ email: 'carla@test.local', password: 'encoreunpass123' })).status, 200);
  });

  await t.test('les connexions et échecs sont journalisés', async () => {
    const { rows } = await db.query("SELECT action FROM audit_log WHERE action IN ('login', 'login_failed', 'register', 'password_reset')");
    const actions = new Set(rows.map((r) => r.action));
    for (const a of ['login', 'login_failed', 'register', 'password_reset']) assert.ok(actions.has(a), a);
  });
});

test('la limitation de débit bloque le bourrage d’identifiants', async () => {
  const { app } = await setup({ rateLimits: { windowMs: 60000, max: 1000, authMax: 3 } });
  const codes = [];
  for (let i = 0; i < 5; i++) codes.push((await request(app).post('/api/auth/login').send({ email: 'a@b.fr', password: 'x' })).status);
  assert.deepEqual(codes, [401, 401, 401, 429, 429]);
});

test('les en-têtes de sécurité sont présents', async () => {
  const { app } = await setup();
  const res = await request(app).get('/');
  assert.match(res.headers['content-security-policy'], /default-src 'self'/);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['x-powered-by'], undefined);
});
