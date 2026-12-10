import { api } from './api.js';
import { t, name, locale } from './i18n.js';
import { html, raw, esc, mount, toast, errorText, levelBadge, formData, date } from './ui.js';

function guard(ctx) {
  if (!ctx.user) { location.hash = '#/login'; return false; }
  return true;
}

function errorBox(id) {
  return raw(`<div id="${id}" class="alert alert-danger d-none" role="alert"></div>`);
}

function showError(id, err) {
  const box = document.getElementById(id);
  box.textContent = errorText(err);
  box.classList.remove('d-none');
  box.focus?.();
}

export function home(ctx) {
  mount(html`
    <section class="hero text-center">
      <h1 class="display-5 fw-bold">${t('home.title')}</h1>
      <p class="lead col-lg-8 mx-auto">${t('home.lead')}</p>
      <a class="btn btn-primary btn-lg" href="${ctx.user ? '#/themes' : '#/register'}">${t('home.start')}</a>
      <p class="mt-3 text-body-secondary">${t('home.path')}</p>
    </section>
    <div class="row g-3">
      ${['home.f1', 'home.f2', 'home.f3', 'home.f4'].map((k) => raw(`<div class="col-md-6 col-lg-3"><div class="card h-100"><div class="card-body">${esc(t(k))}</div></div></div>`))}
    </div>`);
}

export function login(ctx) {
  mount(html`
    <div class="row justify-content-center"><div class="col-md-6 col-lg-5">
      <h1 class="h3 mb-3">${t('nav.login')}</h1>
      ${errorBox('login-error')}
      <form id="login-form" novalidate>
        <div class="mb-3"><label class="form-label" for="email">${t('auth.email')}</label>
          <input class="form-control" type="email" id="email" name="email" autocomplete="email" required></div>
        <div class="mb-3"><label class="form-label" for="password">${t('auth.password')}</label>
          <input class="form-control" type="password" id="password" name="password" autocomplete="current-password" required></div>
        <button class="btn btn-primary w-100" type="submit">${t('auth.login')}</button>
      </form>
      <p class="mt-3"><a href="#/forgot">${t('auth.forgot')}</a></p>
      <p>${t('auth.noAccount')} <a href="#/register">${t('nav.register')}</a></p>
    </div></div>`);
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/auth/login', { method: 'POST', body: formData(e.target) });
      await ctx.refreshUser();
      location.hash = '#/dashboard';
    } catch (err) { showError('login-error', err); }
  });
}

export function register(ctx) {
  mount(html`
    <div class="row justify-content-center"><div class="col-md-6 col-lg-5">
      <h1 class="h3 mb-3">${t('nav.register')}</h1>
      ${errorBox('register-error')}
      <form id="register-form" novalidate>
        <div class="mb-3"><label class="form-label" for="email">${t('auth.email')}</label>
          <input class="form-control" type="email" id="email" name="email" autocomplete="email" required></div>
        <div class="mb-3"><label class="form-label" for="username">${t('auth.username')}</label>
          <input class="form-control" id="username" name="username" autocomplete="username" minlength="3" maxlength="30" required></div>
        <div class="mb-3"><label class="form-label" for="password">${t('auth.password')}</label>
          <input class="form-control" type="password" id="password" name="password" autocomplete="new-password" minlength="10" required aria-describedby="pw-help">
          <div id="pw-help" class="form-text">${t('auth.passwordHelp')}</div></div>
        <div class="form-check mb-3"><input class="form-check-input" type="checkbox" id="terms" name="acceptTerms" required>
          <label class="form-check-label" for="terms">${t('auth.acceptTerms')} (<a href="#/legal/cgu">${t('legal.cgu')}</a>, <a href="#/legal/privacy">${t('legal.privacy')}</a>)</label></div>
        <button class="btn btn-primary w-100" type="submit">${t('auth.register')}</button>
      </form>
    </div></div>`);
  document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = formData(e.target);
    body.acceptTerms = e.target.terms.checked;
    body.locale = locale();
    try {
      await api('/auth/register', { method: 'POST', body });
      await ctx.refreshUser();
      location.hash = '#/themes';
    } catch (err) { showError('register-error', err); }
  });
}

export function forgot() {
  mount(html`
    <div class="row justify-content-center"><div class="col-md-6 col-lg-5">
      <h1 class="h3 mb-3">${t('auth.forgot')}</h1>
      <div id="forgot-done" class="alert alert-success d-none" role="status">${t('auth.forgotDone')}</div>
      <form id="forgot-form">
        <div class="mb-3"><label class="form-label" for="email">${t('auth.email')}</label>
          <input class="form-control" type="email" id="email" name="email" required></div>
        <button class="btn btn-primary w-100" type="submit">${t('auth.forgotSend')}</button>
      </form>
    </div></div>`);
  document.getElementById('forgot-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    await api('/auth/forgot', { method: 'POST', body: formData(e.target) }).catch(() => {});
    document.getElementById('forgot-done').classList.remove('d-none');
  });
}

export function reset(ctx, params) {
  mount(html`
    <div class="row justify-content-center"><div class="col-md-6 col-lg-5">
      <h1 class="h3 mb-3">${t('auth.reset')}</h1>
      ${errorBox('reset-error')}
      <div id="reset-done" class="alert alert-success d-none" role="status">${t('auth.resetDone')} <a href="#/login">${t('nav.login')}</a></div>
      <form id="reset-form">
        <div class="mb-3"><label class="form-label" for="password">${t('auth.reset')}</label>
          <input class="form-control" type="password" id="password" name="password" autocomplete="new-password" minlength="10" required>
          <div class="form-text">${t('auth.passwordHelp')}</div></div>
        <button class="btn btn-primary w-100" type="submit">${t('profile.save')}</button>
      </form>
    </div></div>`);
  document.getElementById('reset-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/auth/reset', { method: 'POST', body: { token: params.get('token') || '', password: e.target.password.value } });
      document.getElementById('reset-done').classList.remove('d-none');
      e.target.classList.add('d-none');
    } catch (err) { showError('reset-error', err); }
  });
}

export async function themes() {
  const list = await api('/themes');
  mount(html`
    <h1 class="h3 mb-3">${t('themes.title')}</h1>
    <div class="row g-3">
      ${list.map((th) => raw(html`
        <div class="col-md-6"><div class="card h-100"><div class="card-body">
          <h2 class="h5 card-title">${name(th)}</h2>
          <div class="list-group list-group-flush">
            ${th.subthemes.map((s) => raw(html`<a class="list-group-item list-group-item-action d-flex justify-content-between" href="#/subtheme/${s.id}">
              <span>${name(s)}</span><span class="badge text-bg-secondary">${s.challenges} ${t('themes.challenges')}</span></a>`))}
          </div>
        </div></div></div>`))}
    </div>`);
}

export async function subtheme(ctx, params, id) {
  const s = await api(`/subthemes/${id}`);
  const lesson = locale() === 'en' && s.lesson_en ? s.lesson_en : s.lesson_fr;
  mount(html`
    <nav aria-label="breadcrumb"><ol class="breadcrumb"><li class="breadcrumb-item"><a href="#/themes">${t('nav.themes')}</a></li>
      <li class="breadcrumb-item">${locale() === 'en' ? s.theme_name_en : s.theme_name_fr}</li>
      <li class="breadcrumb-item active" aria-current="page">${name(s)}</li></ol></nav>
    <h1 class="h3">${name(s)}</h1>
    <section class="mb-4"><h2 class="h5">${t('sub.lesson')}</h2><p>${lesson}</p>
      ${s.example_code ? raw(html`<h3 class="h6">${t('sub.example')}</h3><pre class="code"><code>${s.example_code}</code></pre>`) : ''}</section>
    <section><h2 class="h5">${t('sub.challenges')}</h2>
      <div class="list-group">
        ${s.challenges.map((c) => raw(html`<a class="list-group-item list-group-item-action border-level-${c.color} d-flex justify-content-between align-items-center" href="#/challenge/${c.id}">
          <span>${c.title} ${c.time_limit_sec ? raw(`<span class="badge text-bg-info ms-1">${esc(t('ch.timed'))}</span>`) : ''}</span>
          <span>${levelBadge(c)} ${c.solved ? raw(`<span class="badge text-bg-success">✓ ${esc(t('sub.solved'))}</span>`) : ''}</span></a>`))}
      </div></section>`);
}

function challengeInput(c) {
  if (c.kind === 'qcm') {
    const type = c.spec.multiple ? 'checkbox' : 'radio';
    return raw(html`<fieldset class="mb-3"><legend class="h6">${c.statement}</legend>
      ${c.spec.options.map((opt, i) => raw(html`<div class="form-check"><input class="form-check-input" type="${type}" name="answer" id="opt-${i}" value="${i}">
        <label class="form-check-label" for="opt-${i}">${opt}</label></div>`))}</fieldset>`);
  }
  return raw(html`<label class="form-label" for="answer">${c.kind === 'sql' ? 'SQL' : 'JavaScript'}</label>
    <textarea class="form-control code-editor" id="answer" name="answer" rows="12" spellcheck="false" autocapitalize="off">${c.starter_code}</textarea>`);
}

function resultsTable(results) {
  if (!results?.length) return '';
  return raw(html`<table class="table table-sm mt-2"><caption>${t('ch.tests')}</caption>
    <thead><tr><th scope="col">Test</th><th scope="col">Attendu</th><th scope="col">Obtenu</th><th scope="col">OK</th></tr></thead>
    <tbody>${results.map((r) => raw(html`<tr><td>${r.name}</td><td><code>${r.hidden ? '—' : r.expected ?? ''}</code></td>
      <td><code>${r.hidden ? '—' : r.actual ?? r.error ?? ''}</code></td><td>${r.passed ? '✅' : '❌'}</td></tr>`))}</tbody></table>`);
}

async function renderHistory(id) {
  const zone = document.getElementById('history');
  const rows = await api(`/challenges/${id}/attempts`);
  zone.innerHTML = rows.length ? html`<ul class="list-group">${rows.map((a) => raw(html`<li class="list-group-item d-flex justify-content-between">
    <span>${a.success ? '✅' : '❌'} ${new Date(a.created_at).toLocaleString(locale())}</span><span>${a.score} pts${a.used_hint ? ' · indice' : ''}</span></li>`))}</ul>`
    : esc(t('dash.none'));
}

export async function challenge(ctx, params, id) {
  const c = await api(`/challenges/${id}`);
  let timer = null;
  ctx.onLeave(() => clearInterval(timer));
  mount(html`
    <a href="#/subtheme/${c.subtheme_id}" class="d-inline-block mb-2">← ${t('sub.lesson')}</a>
    <div class="d-flex flex-wrap justify-content-between align-items-start gap-2">
      <h1 class="h3">${c.title}</h1>
      <div>${levelBadge(c)} ${c.time_limit_sec ? raw(`<span class="badge text-bg-info">${esc(t('ch.timed'))} · ${Math.round(c.time_limit_sec / 60)} min</span>`) : ''}</div>
    </div>
    ${c.kind !== 'qcm' ? raw(html`<p class="lead">${c.statement}</p>`) : ''}
    ${c.kind === 'code' && c.spec.tests.length ? raw(html`<h2 class="h6">${t('ch.tests')}</h2><ul>${c.spec.tests.map((tt) => raw(html`<li><code>${tt.fn}(${JSON.stringify(tt.args).slice(1, -1)})</code> → <code>${JSON.stringify(tt.expected)}</code></li>`))}</ul>`) : ''}
    ${c.kind === 'sql' ? raw(html`<h2 class="h6">${t('ch.schema')}</h2><pre class="code"><code>${c.spec.setup.replace(/;\s*/g, ';\n')}</code></pre>`) : ''}
    <div id="play" class="${ctx.user ? '' : 'd-none'}">
      <button class="btn btn-primary" id="start">${t('ch.start')}</button>
      <form id="answer-form" class="d-none mt-3">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <span id="timer" class="timer fw-bold" aria-live="off"></span>
          ${c.has_hint ? raw(html`<button type="button" class="btn btn-sm btn-outline-warning" id="hint-btn" title="${t('ch.hintCost', { n: c.hint_penalty })}">${t('ch.hint')}</button>`) : ''}
        </div>
        <div id="hint" class="alert alert-warning d-none" role="status"></div>
        ${challengeInput(c)}
        <button class="btn btn-success mt-2" type="submit">${t('ch.submit')}</button>
      </form>
      <div id="result" class="mt-3" aria-live="polite"></div>
    </div>
    ${ctx.user ? '' : raw(html`<div class="alert alert-info">${t('ch.loginRequired')} <a href="#/login">${t('nav.login')}</a></div>`)}
    ${ctx.user ? raw(html`
      <div class="d-flex gap-2 mt-4">
        <button class="btn btn-sm btn-outline-secondary" id="fav-btn" aria-pressed="${c.favorite}">${c.favorite ? t('ch.unfavorite') : t('ch.favorite')}</button>
        <button class="btn btn-sm btn-outline-danger" data-bs-toggle="collapse" data-bs-target="#report" aria-expanded="false" aria-controls="report">${t('ch.report')}</button>
      </div>
      <form id="report" class="collapse mt-2">
        <select class="form-select mb-2" name="category" aria-label="Catégorie"><option value="bug">Bug</option><option value="error">Erreur dans l'énoncé</option><option value="inappropriate">Contenu inadapté</option></select>
        <textarea class="form-control mb-2" name="message" minlength="5" required aria-label="Message"></textarea>
        <button class="btn btn-sm btn-danger" type="submit">${t('ch.report')}</button>
      </form>
      <h2 class="h5 mt-4">${t('ch.history')}</h2><div id="history"></div>`) : ''}`);

  if (!ctx.user) return;
  renderHistory(c.id);
  const form = document.getElementById('answer-form');

  document.getElementById('start').addEventListener('click', async (e) => {
    await api(`/challenges/${c.id}/start`, { method: 'POST' });
    e.target.classList.add('d-none');
    form.classList.remove('d-none');
    form.querySelector('textarea, input')?.focus();
    if (c.time_limit_sec) {
      const end = Date.now() + c.time_limit_sec * 1000;
      const el = document.getElementById('timer');
      const tick = () => {
        const left = Math.max(0, Math.round((end - Date.now()) / 1000));
        el.textContent = `${t('ch.timeLeft')} : ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        el.classList.toggle('text-danger', left < 60);
        if (!left) clearInterval(timer);
      };
      tick();
      timer = setInterval(tick, 1000);
    }
  });

  document.getElementById('hint-btn')?.addEventListener('click', async (e) => {
    const { hint } = await api(`/challenges/${c.id}/hint`, { method: 'POST' });
    const box = document.getElementById('hint');
    box.textContent = hint;
    box.classList.remove('d-none');
    e.target.disabled = true;
  });

  form.querySelector('textarea')?.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey) {
      e.preventDefault();
      const ta = e.target;
      const { selectionStart: s, selectionEnd: end } = ta;
      ta.value = `${ta.value.slice(0, s)}  ${ta.value.slice(end)}`;
      ta.selectionStart = ta.selectionEnd = s + 2;
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const answer = c.kind === 'qcm'
      ? [...form.querySelectorAll('input[name=answer]:checked')].map((x) => Number(x.value))
      : form.answer.value;
    const zone = document.getElementById('result');
    try {
      const r = await api(`/challenges/${c.id}/submit`, { method: 'POST', body: { answer } });
      const msg = r.timedOut ? t('ch.timeout') : r.success ? t('ch.success', { n: r.score }) : t('ch.failure');
      zone.innerHTML = html`<div class="alert ${r.success && !r.timedOut ? 'alert-success' : 'alert-warning'}" role="status">${msg}
        ${r.error ? raw(html`<br><code>${errorText({ code: r.error }) === t('error.generic') ? r.error : errorText({ code: r.error })}</code>`) : ''}</div>
        ${resultsTable(r.results)}
        ${r.logs?.length ? raw(html`<pre class="code">${r.logs.join('\n')}</pre>`) : ''}`;
      if (r.success) {
        clearInterval(timer);
        for (const b of r.rewards.badges) toast(t('ch.newBadge', { n: name(b) }));
        if (r.rewards.certificate) toast(t('ch.newCertificate', { n: r.rewards.certificate }));
      }
      renderHistory(c.id);
    } catch (err) {
      zone.innerHTML = html`<div class="alert alert-danger" role="alert">${errorText(err)}</div>`;
    }
  });

  document.getElementById('fav-btn').addEventListener('click', async (e) => {
    const next = e.target.getAttribute('aria-pressed') !== 'true';
    await api(`/challenges/${c.id}/favorite`, { method: 'PUT', body: { favorite: next } });
    e.target.setAttribute('aria-pressed', String(next));
    e.target.textContent = next ? t('ch.unfavorite') : t('ch.favorite');
  });

  document.getElementById('report').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/reports', { method: 'POST', body: { ...formData(e.target), challengeId: c.id } });
      toast(t('ch.reportSent'));
      e.target.reset();
    } catch (err) { toast(errorText(err), 'danger'); }
  });
}

function stat(label, value) {
  return raw(html`<div class="col-6 col-md-3"><div class="card text-center h-100"><div class="card-body">
    <div class="stat-value">${value ?? '—'}</div><div class="text-body-secondary">${label}</div></div></div></div>`);
}

export async function dashboard(ctx) {
  if (!guard(ctx)) return;
  const d = await api('/me/dashboard');
  const list = (items, render) => (items.length ? raw(`<ul class="list-group">${items.map(render).join('')}</ul>`) : raw(`<p class="text-body-secondary">${esc(t('dash.none'))}</p>`));
  mount(html`
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h1 class="h3 mb-0">${t('nav.dashboard')}</h1>
      <div class="d-flex gap-2"><a class="btn btn-outline-primary btn-sm" href="#/random">${t('nav.random')}</a>
        <a class="btn btn-outline-primary btn-sm" href="#/revision">${t('nav.revision')}</a>
        <button class="btn btn-outline-secondary btn-sm" id="share">${t('dash.share')}</button></div>
    </div>
    <div class="row g-3 mb-4">${stat(t('dash.points'), d.points)}${stat(t('dash.level'), d.level)}${stat(t('dash.rank'), d.rank)}${stat(t('dash.streak'), d.user.streak)}</div>
    <div class="row g-4">
      <section class="col-lg-6"><h2 class="h5">${t('dash.progress')}</h2>
        ${d.progress.map((p) => {
          const pct = p.total ? Math.round((p.solved / p.total) * 100) : 0;
          return raw(html`<div class="mb-2"><div class="d-flex justify-content-between"><span>${name(p)}</span><span>${p.solved}/${p.total} · ${t('ch.boss')} ${p.bossesSolved}/${p.bosses}</span></div>
            <div class="progress" role="progressbar" aria-label="${name(p)}" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><div class="progress-bar" data-width="${pct}">${pct} %</div></div></div>`);
        })}
        <h2 class="h5 mt-4">${t('dash.inProgress')}</h2>
        ${list(d.inProgress, (s) => html`<li class="list-group-item"><a href="#/subtheme/${s.id}">${name(s)}</a></li>`)}
        <h2 class="h5 mt-4">${t('dash.favorites')}</h2>
        ${list(d.favorites, (c) => html`<li class="list-group-item"><a href="#/challenge/${c.id}">${c.title}</a></li>`)}
      </section>
      <section class="col-lg-6">
        <h2 class="h5">${t('dash.badges')}</h2>
        ${list(d.badges, (b) => html`<li class="list-group-item">🏅 ${name(b)} <small class="text-body-secondary">${date(b.awarded_at)}</small></li>`)}
        <h2 class="h5 mt-4">${t('dash.certificates')}</h2>
        ${list(d.certificates, (c) => html`<li class="list-group-item">🎓 ${name(c)} · <code>${c.code}</code> <small class="text-body-secondary">${date(c.issued_at)}</small></li>`)}
        <h2 class="h5 mt-4">${t('dash.recent')}</h2>
        ${list(d.recent, (a) => html`<li class="list-group-item d-flex justify-content-between"><a href="#/challenge/${a.challenge_id}">${a.success ? '✅' : '❌'} ${a.title}</a><span>${a.score} pts</span></li>`)}
      </section>
    </div>`);
  document.getElementById('share').addEventListener('click', async () => {
    const text = `${d.user.username} : ${d.points} points, niveau ${d.level}, ${d.badges.length} badge(s), ${d.certificates.length} certificat(s) sur CodeDéfis`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast(t('dash.shared')); }
    } catch { /* partage annulé */ }
  });
}

export async function leaderboard(ctx) {
  const rows = await api('/leaderboard');
  mount(html`<h1 class="h3 mb-3">${t('lb.title')}</h1>
    <table class="table table-striped"><thead><tr><th scope="col">${t('lb.rank')}</th><th scope="col">${t('lb.user')}</th><th scope="col">${t('lb.points')}</th></tr></thead>
    <tbody>${rows.map((r) => raw(html`<tr class="${ctx.user?.id === r.id ? 'table-primary' : ''}"><td>${r.rank}</td><td>${r.username}</td><td>${r.points}</td></tr>`))}</tbody></table>`);
}

export async function profile(ctx) {
  if (!guard(ctx)) return;
  const u = ctx.user;
  mount(html`
    <h1 class="h3 mb-3">${t('profile.title')}</h1>
    ${errorBox('profile-error')}
    <form id="profile-form" class="col-lg-6">
      <div class="mb-3"><label class="form-label" for="email">${t('auth.email')}</label><input class="form-control" id="email" value="${u.email}" disabled></div>
      <div class="mb-3"><label class="form-label" for="username">${t('auth.username')}</label><input class="form-control" id="username" name="username" value="${u.username}"></div>
      <div class="mb-3"><label class="form-label" for="currentPassword">${t('profile.currentPassword')}</label><input class="form-control" type="password" id="currentPassword" name="currentPassword" autocomplete="current-password"></div>
      <div class="mb-3"><label class="form-label" for="newPassword">${t('profile.newPassword')}</label><input class="form-control" type="password" id="newPassword" name="newPassword" autocomplete="new-password"></div>
      <button class="btn btn-primary" type="submit">${t('profile.save')}</button>
    </form>
    <section class="mt-5"><h2 class="h5">${t('profile.privacy')}</h2>
      <a class="btn btn-outline-secondary" href="/api/me/export" download>${t('profile.export')}</a>
      <button class="btn btn-outline-danger ms-2" id="delete-account">${t('profile.delete')}</button></section>`);
  document.getElementById('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = { username: e.target.username.value };
    if (e.target.newPassword.value) Object.assign(body, { currentPassword: e.target.currentPassword.value, newPassword: e.target.newPassword.value });
    try {
      await api('/auth/me', { method: 'PUT', body });
      await ctx.refreshUser();
      toast(t('profile.saved'));
    } catch (err) { showError('profile-error', err); }
  });
  document.getElementById('delete-account').addEventListener('click', async () => {
    if (!window.confirm(t('profile.deleteConfirm'))) return;
    await api('/me', { method: 'DELETE' });
    await ctx.refreshUser();
    location.hash = '#/';
  });
}

export async function revision(ctx) {
  if (!guard(ctx)) return;
  const rows = await api('/revision');
  mount(html`<h1 class="h3">${t('revision.title')}</h1><p>${t('revision.lead')}</p>
    ${rows.length ? raw(html`<div class="list-group">${rows.map((c) => raw(html`<a class="list-group-item list-group-item-action border-level-${c.color}" href="#/challenge/${c.id}">${c.title}</a>`))}</div>`)
      : raw(`<p class="text-body-secondary">${esc(t('dash.none'))}</p>`)}`);
}

export async function random(ctx, params) {
  if (!guard(ctx)) return;
  try {
    const { id } = await api(`/challenges/random${params.get('difficulty') ? `?difficulty=${encodeURIComponent(params.get('difficulty'))}` : ''}`);
    location.replace(`#/challenge/${id}`);
  } catch (err) {
    mount(html`<div class="alert alert-info">${errorText(err)}</div>`);
  }
}

export async function search(ctx, params) {
  const q = params.get('q') || '';
  const r = await api(`/search?q=${encodeURIComponent(q)}`);
  mount(html`<h1 class="h3">${t('search.results')} : « ${q} »</h1>
    <div class="list-group">
      ${r.subthemes.map((s) => raw(html`<a class="list-group-item list-group-item-action" href="#/subtheme/${s.id}">📘 ${name(s)}</a>`))}
      ${r.challenges.map((c) => raw(html`<a class="list-group-item list-group-item-action" href="#/challenge/${c.id}">🧩 ${c.title}</a>`))}
    </div>
    ${!r.subthemes.length && !r.challenges.length ? raw(`<p class="text-body-secondary">${esc(t('dash.none'))}</p>`) : ''}`);
}

export function locked() {
  mount(html`<div class="text-center py-5"><h1 class="h3">${t('locked.title')}</h1><p>${t('locked.text')}</p></div>`);
}

export function notFound() {
  mount(html`<div class="text-center py-5"><h1 class="h3">404</h1><p>${t('error.not_found')}</p><a href="#/">${t('nav.home')}</a></div>`);
}
