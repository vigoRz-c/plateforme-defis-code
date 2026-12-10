import { api } from './api.js';
import { loadLocale, locale, t, translateStatic } from './i18n.js';
import { esc, mount, errorText } from './ui.js';
import * as views from './views.js';
import { admin } from './admin.js';
import { legal } from './legal.js';

const routes = [
  [/^\/$/, views.home],
  [/^\/login$/, views.login],
  [/^\/register$/, views.register],
  [/^\/forgot$/, views.forgot],
  [/^\/reset$/, views.reset],
  [/^\/themes$/, views.themes],
  [/^\/subtheme\/(\d+)$/, views.subtheme],
  [/^\/challenge\/(\d+)$/, views.challenge],
  [/^\/dashboard$/, views.dashboard],
  [/^\/leaderboard$/, views.leaderboard],
  [/^\/profile$/, views.profile],
  [/^\/revision$/, views.revision],
  [/^\/random$/, views.random],
  [/^\/search$/, views.search],
  [/^\/admin$/, admin],
  [/^\/legal\/(\w+)$/, legal],
];

let leaveHandlers = [];

const ctx = {
  user: null,
  async refreshUser() {
    const { user } = await api('/auth/me').catch(() => ({ user: null }));
    ctx.user = user;
    renderNav();
  },
  onLeave(fn) { leaveHandlers.push(fn); },
};

function navItem(href, key, extra = '') {
  const active = location.hash.split('?')[0] === href;
  return `<li class="nav-item"><a class="nav-link ${active ? 'active' : ''} ${extra}" ${active ? 'aria-current="page"' : ''} href="${href}">${esc(t(key))}</a></li>`;
}

function renderNav() {
  const main = [navItem('#/themes', 'nav.themes'), navItem('#/leaderboard', 'nav.leaderboard')];
  if (ctx.user) main.push(navItem('#/dashboard', 'nav.dashboard'), navItem('#/random', 'nav.random'));
  if (ctx.user?.role === 'admin') main.push(navItem('#/admin', 'nav.admin'));
  document.getElementById('nav-main').innerHTML = main.join('');
  document.getElementById('nav-user').innerHTML = ctx.user
    ? `${navItem('#/profile', 'nav.profile')}<li class="nav-item"><button class="btn btn-link nav-link" id="logout">${esc(t('nav.logout'))}</button></li>`
    : navItem('#/login', 'nav.login') + navItem('#/register', 'nav.register');
  document.getElementById('logout')?.addEventListener('click', async () => {
    await api('/auth/logout', { method: 'POST' });
    await ctx.refreshUser();
    location.hash = '#/';
  });
}

async function route() {
  leaveHandlers.forEach((fn) => fn());
  leaveHandlers = [];
  const [path, query] = (location.hash.slice(1) || '/').split('?');
  const params = new URLSearchParams(query);
  renderNav();
  const main = document.getElementById('main');
  for (const [pattern, view] of routes) {
    const match = path.match(pattern);
    if (!match) continue;
    try {
      await view(ctx, params, ...match.slice(1));
    } catch (err) {
      if (err.code === 'app_locked') views.locked();
      else if (err.code === 'auth_required') location.hash = '#/login';
      else mount(`<div class="alert alert-danger" role="alert">${esc(errorText(err))}</div>`);
    }
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    return;
  }
  views.notFound();
}

function setupChrome() {
  const savedTheme = localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.bsTheme = savedTheme;
  document.getElementById('toggle-theme').addEventListener('click', () => {
    const next = document.documentElement.dataset.bsTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.bsTheme = next;
    localStorage.setItem('theme', next);
  });
  document.getElementById('toggle-lang').addEventListener('click', async () => {
    const next = locale() === 'fr' ? 'en' : 'fr';
    await loadLocale(next);
    if (ctx.user) api('/auth/me', { method: 'PUT', body: { locale: next } }).catch(() => {});
    route();
  });
  document.getElementById('search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = document.getElementById('search-input').value.trim();
    if (q) location.hash = `#/search?q=${encodeURIComponent(q)}`;
  });
  const banner = document.getElementById('offline-banner');
  const updateOnline = () => banner.classList.toggle('d-none', navigator.onLine);
  addEventListener('online', updateOnline);
  addEventListener('offline', updateOnline);
  updateOnline();
  addEventListener('app-locked', () => { if (ctx.user?.role !== 'admin') views.locked(); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}

async function start() {
  setupChrome();
  await ctx.refreshUser();
  await loadLocale(ctx.user?.locale || localStorage.getItem('locale') || (navigator.language.startsWith('en') ? 'en' : 'fr'));
  translateStatic();
  addEventListener('hashchange', route);
  route();
}

start();
