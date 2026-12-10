import { t } from './i18n.js';

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function html(strings, ...values) {
  return strings.reduce((out, str, i) => {
    const v = values[i - 1];
    const safe = v && v.__html !== undefined ? v.__html : Array.isArray(v) ? v.map((x) => (x && x.__html !== undefined ? x.__html : esc(x))).join('') : esc(v);
    return out + safe + str;
  });
}

export function raw(markup) { return { __html: markup }; }

export function mount(markup) {
  const main = document.getElementById('main');
  main.innerHTML = markup.__html ?? markup;
  main.querySelectorAll('[data-width]').forEach((el) => { el.style.width = `${el.dataset.width}%`; });
  return main;
}

export function toast(message, variant = 'success') {
  const zone = document.getElementById('toast-zone');
  const el = document.createElement('div');
  el.className = `toast align-items-center text-bg-${variant} border-0 show`;
  el.setAttribute('role', variant === 'danger' ? 'alert' : 'status');
  el.innerHTML = `<div class="d-flex"><div class="toast-body">${esc(message)}</div><button type="button" class="btn-close btn-close-white me-2 m-auto" aria-label="Fermer"></button></div>`;
  el.querySelector('button').addEventListener('click', () => el.remove());
  zone.appendChild(el);
  setTimeout(() => el.remove(), 6000);
}

export function errorText(err) {
  const key = `error.${err.code || 'generic'}`;
  const text = t(key);
  return text === key ? t('error.generic') : text;
}

export function levelBadge(c) {
  const label = t(`ch.${c.difficulty}`);
  return raw(`<span class="badge badge-level-${esc(c.color)}">${esc(label)}</span>${c.is_boss ? ` <span class="badge text-bg-dark">${esc(t('ch.boss'))}</span>` : ''}`);
}

export function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

export function date(value) {
  return value ? new Date(value).toLocaleDateString(document.documentElement.lang) : '';
}
