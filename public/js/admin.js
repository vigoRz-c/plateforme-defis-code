import { api } from './api.js';
import { t } from './i18n.js';
import { html, raw, esc, mount, toast, errorText, date } from './ui.js';

const TABS = [
  ['monitoring', 'Monitoring'], ['users', 'Utilisateurs'], ['challenges', 'Défis'], ['stats', 'Statistiques'],
  ['reports', 'Signalements'], ['certificates', 'Certificats'], ['audit', 'Journal'], ['translations', 'Langues'],
];

const SPEC_EXAMPLES = {
  code: { tests: [{ fn: 'somme', args: [1, 2], expected: 3 }, { fn: 'somme', args: [5, 5], expected: 10, hidden: true }] },
  qcm: { options: ['Réponse A', 'Réponse B', 'Réponse C'], answers: [1] },
  sql: { setup: 'CREATE TABLE t (id INT, nom TEXT); INSERT INTO t VALUES (1, \'a\');', expected_query: 'SELECT nom FROM t' },
};

function table(headers, rows) {
  return raw(html`<div class="table-responsive"><table class="table table-sm table-striped align-middle">
    <thead><tr>${headers.map((h) => raw(`<th scope="col">${esc(h)}</th>`))}</tr></thead>
    <tbody>${rows.map((r) => raw(`<tr>${r.map((c) => `<td>${c && c.__html !== undefined ? c.__html : esc(c)}</td>`).join('')}</tr>`))}</tbody></table></div>`);
}

async function monitoring(zone) {
  const m = await api('/admin/monitoring');
  const { locked } = await api('/admin/lock');
  zone.innerHTML = html`
    <div class="form-check form-switch mb-3">
      <input class="form-check-input" type="checkbox" role="switch" id="lock" ${locked ? raw('checked') : ''}>
      <label class="form-check-label" for="lock">Verrouiller l'application (maintenance)</label></div>
    ${table(['Indicateur', 'Valeur'], [
      ['Uptime', `${Math.floor(m.uptime_s / 3600)} h ${Math.floor((m.uptime_s % 3600) / 60)} min`],
      ['Node', m.node],
      ['Mémoire RSS / heap utilisée', `${m.memory_mb.rss} Mo / ${m.memory_mb.heap_used} Mo`],
      ['Requêtes / erreurs 5xx / lentes', `${m.requests.total} / ${m.requests.errors} / ${m.requests.slow}`],
      ['Exécutions : actives / en file / total', `${m.runner.active} / ${m.runner.queued} / ${m.runner.executed}`],
      ['Cache des résultats', `${m.runner.cache.size}/${m.runner.cache.max} (${m.runner.cache.hits} hits, ${m.runner.cache.misses} miss)`],
      ['Utilisateurs / tentatives / signalements ouverts', `${m.db.users} / ${m.db.attempts} / ${m.db.open_reports}`],
    ])}`;
  zone.querySelector('#lock').addEventListener('change', async (e) => {
    await api('/admin/lock', { method: 'PUT', body: { locked: e.target.checked } });
    toast(e.target.checked ? 'Application verrouillée' : 'Application déverrouillée');
  });
}

async function users(zone, ctx) {
  const list = await api('/admin/users');
  zone.innerHTML = table(['#', 'Pseudo', 'E-mail', 'Rôle', 'Inscrit le', ''], list.map((u) => [
    u.id, u.username, u.email,
    u.id === ctx.user.id ? u.role : raw(html`<select class="form-select form-select-sm" data-role="${u.id}" aria-label="Rôle de ${u.username}">
      <option value="user" ${u.role === 'user' ? raw('selected') : ''}>user</option><option value="admin" ${u.role === 'admin' ? raw('selected') : ''}>admin</option></select>`),
    date(u.created_at),
    u.id === ctx.user.id ? '' : raw(html`<button class="btn btn-sm btn-outline-danger" data-del="${u.id}">Supprimer</button>`),
  ])).__html;
  zone.querySelectorAll('[data-role]').forEach((s) => s.addEventListener('change', async () => {
    await api(`/admin/users/${s.dataset.role}/role`, { method: 'PUT', body: { role: s.value } });
    toast('Rôle modifié');
  }));
  zone.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!window.confirm('Supprimer définitivement cet utilisateur ?')) return;
    await api(`/admin/users/${b.dataset.del}`, { method: 'DELETE' });
    users(zone, ctx);
  }));
}

async function challenges(zone) {
  const [list, themes] = await Promise.all([api('/admin/challenges'), api('/themes')]);
  const subOptions = themes.flatMap((th) => th.subthemes.map((s) => `<option value="${s.id}">${esc(th.name_fr)} › ${esc(s.name_fr)}</option>`)).join('');
  zone.innerHTML = html`
    <h2 class="h5">Créer un défi</h2>
    <form id="challenge-form" class="row g-2 mb-4">
      <div class="col-md-6"><label class="form-label" for="c-sub">Sous-thème</label><select class="form-select" id="c-sub" name="subtheme_id">${raw(subOptions)}</select></div>
      <div class="col-md-6"><label class="form-label" for="c-title">Titre</label><input class="form-control" id="c-title" name="title" required></div>
      <div class="col-12"><label class="form-label" for="c-statement">Énoncé</label><textarea class="form-control" id="c-statement" name="statement" required></textarea></div>
      <div class="col-md-3"><label class="form-label" for="c-kind">Type</label><select class="form-select" id="c-kind" name="kind"><option value="code">Code JS</option><option value="qcm">QCM</option><option value="sql">SQL</option></select></div>
      <div class="col-md-3"><label class="form-label" for="c-diff">Difficulté</label><select class="form-select" id="c-diff" name="difficulty"><option value="easy">Facile</option><option value="medium">Moyen</option><option value="hard">Difficile</option></select></div>
      <div class="col-md-3"><label class="form-label" for="c-time">Limite (s)</label><input class="form-control" type="number" id="c-time" name="time_limit_sec" min="10"></div>
      <div class="col-md-3 d-flex align-items-end"><div class="form-check"><input class="form-check-input" type="checkbox" id="c-boss" name="is_boss"><label class="form-check-label" for="c-boss">Boss</label></div></div>
      <div class="col-md-8"><label class="form-label" for="c-hint">Indice</label><input class="form-control" id="c-hint" name="hint"></div>
      <div class="col-md-4"><label class="form-label" for="c-penalty">Pénalité indice (%)</label><input class="form-control" type="number" id="c-penalty" name="hint_penalty" value="30" min="0" max="100"></div>
      <div class="col-12"><label class="form-label" for="c-starter">Code de départ</label><textarea class="form-control code-editor" id="c-starter" name="starter_code"></textarea></div>
      <div class="col-12"><label class="form-label" for="c-spec">Correction (JSON)</label><textarea class="form-control code-editor" id="c-spec" name="spec">${JSON.stringify(SPEC_EXAMPLES.code, null, 2)}</textarea></div>
      <div class="col-12"><button class="btn btn-primary" type="submit">Créer</button></div>
    </form>
    <h2 class="h5">Défis existants</h2>
    ${table(['#', 'Titre', 'Type', 'Difficulté', 'Boss', 'Publié', ''], list.map((c) => [
      c.id, c.title, c.kind, c.difficulty, c.is_boss ? 'oui' : '', c.published ? 'oui' : 'non',
      raw(html`<button class="btn btn-sm btn-outline-danger" data-del="${c.id}">Supprimer</button>`),
    ]))}`;
  const form = zone.querySelector('#challenge-form');
  form.kind.addEventListener('change', () => { form.spec.value = JSON.stringify(SPEC_EXAMPLES[form.kind.value], null, 2); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    let spec;
    try { spec = JSON.parse(form.spec.value); } catch { toast('JSON de correction invalide', 'danger'); return; }
    const body = {
      subtheme_id: Number(form.subtheme_id.value), title: form.title.value, statement: form.statement.value,
      kind: form.kind.value, difficulty: form.difficulty.value, is_boss: form.is_boss.checked,
      time_limit_sec: form.time_limit_sec.value ? Number(form.time_limit_sec.value) : null,
      hint: form.hint.value || null, hint_penalty: Number(form.hint_penalty.value), starter_code: form.starter_code.value, spec,
    };
    try {
      await api('/admin/challenges', { method: 'POST', body });
      toast('Défi créé');
      challenges(zone);
    } catch (err) { toast(errorText(err), 'danger'); }
  });
  zone.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!window.confirm('Supprimer ce défi et ses tentatives ?')) return;
    await api(`/admin/challenges/${b.dataset.del}`, { method: 'DELETE' });
    challenges(zone);
  }));
}

async function stats(zone) {
  const list = await api('/admin/stats/challenges');
  const verdict = { too_hard: '🔴 trop difficile', too_easy: '🟢 trop facile', ok: '✅ équilibré', not_enough_data: '… pas assez de données' };
  zone.innerHTML = table(['#', 'Défi', 'Difficulté', 'Tentatives', 'Réussites', 'Taux', 'Durée moy.', 'Avis'], list.map((s) => [
    s.id, s.title, s.difficulty, s.attempts, s.successes,
    s.success_rate === null ? '—' : `${Math.round(s.success_rate * 100)} %`,
    s.avg_duration_ms ? `${Math.round(s.avg_duration_ms / 1000)} s` : '—', verdict[s.verdict],
  ])).__html;
}

async function reports(zone) {
  const list = await api('/admin/reports');
  zone.innerHTML = table(['#', 'Date', 'Auteur', 'Défi', 'Catégorie', 'Message', 'Statut'], list.map((r) => [
    r.id, date(r.created_at), r.username || '—', r.challenge_title || '—', r.category, r.message,
    raw(html`<select class="form-select form-select-sm" data-report="${r.id}" aria-label="Statut">
      ${['open', 'in_progress', 'closed'].map((s) => raw(`<option value="${s}" ${r.status === s ? 'selected' : ''}>${s}</option>`))}</select>`),
  ])).__html;
  zone.querySelectorAll('[data-report]').forEach((s) => s.addEventListener('change', async () => {
    await api(`/admin/reports/${s.dataset.report}`, { method: 'PUT', body: { status: s.value } });
    toast('Statut mis à jour');
  }));
}

async function certificates(zone) {
  const list = await api('/admin/certificates');
  zone.innerHTML = table(['Code', 'Élève', 'Thème', 'Obtenu le'], list.map((c) => [c.code, c.username, c.theme, date(c.issued_at)])).__html;
}

async function audit(zone) {
  const list = await api('/admin/audit');
  zone.innerHTML = table(['Date', 'Utilisateur', 'Action', 'Détails', 'IP'], list.map((l) => [
    new Date(l.created_at).toLocaleString(), l.username || '—', l.action, JSON.stringify(l.details), l.ip || '',
  ])).__html;
}

async function translations(zone) {
  const render = async (locale) => {
    const [base, overrides] = await Promise.all([fetch(`/locales/${locale}.json`).then((r) => r.json()), api(`/admin/translations/${locale}`)]);
    const over = Object.fromEntries(overrides.map((o) => [o.key, o.value]));
    zone.querySelector('#tr-table').innerHTML = table(['Clé', 'Valeur'], Object.keys(base).map((k) => [
      raw(`<code>${esc(k)}</code>`),
      raw(html`<input class="form-control form-control-sm" data-key="${k}" value="${over[k] ?? base[k]}" aria-label="${k}">`),
    ])).__html;
    zone.querySelectorAll('[data-key]').forEach((input) => input.addEventListener('change', async () => {
      await api(`/admin/translations/${locale}`, { method: 'PUT', body: { key: input.dataset.key, value: input.value } });
      toast('Traduction enregistrée');
    }));
  };
  zone.innerHTML = `<label class="form-label" for="tr-locale">Langue</label>
    <select class="form-select mb-3 w-auto" id="tr-locale"><option value="fr">Français</option><option value="en">English</option></select><div id="tr-table"></div>`;
  zone.querySelector('#tr-locale').addEventListener('change', (e) => render(e.target.value));
  render('fr');
}

const RENDER = { monitoring, users, challenges, stats, reports, certificates, audit, translations };

export async function admin(ctx, params) {
  if (ctx.user?.role !== 'admin') { location.hash = '#/'; return; }
  const tab = RENDER[params.get('tab')] ? params.get('tab') : 'monitoring';
  mount(html`<h1 class="h3 mb-3">${t('nav.admin')}</h1>
    <ul class="nav nav-tabs mb-3">${TABS.map(([id, label]) => raw(html`<li class="nav-item"><a class="nav-link ${id === tab ? 'active' : ''}" ${id === tab ? raw('aria-current="page"') : ''} href="#/admin?tab=${id}">${label}</a></li>`))}</ul>
    <div id="admin-zone"></div>`);
  await RENDER[tab](document.getElementById('admin-zone'), ctx);
}
