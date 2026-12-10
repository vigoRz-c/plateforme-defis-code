let dict = {};
let current = 'fr';

export function locale() { return current; }

export async function loadLocale(lang) {
  current = lang === 'en' ? 'en' : 'fr';
  try {
    const res = await fetch(`/api/i18n/${current}`);
    dict = await res.json();
  } catch {
    dict = await (await fetch(`/locales/${current}.json`)).json();
  }
  document.documentElement.lang = current;
  localStorage.setItem('locale', current);
  translateStatic();
}

export function t(key, vars = {}) {
  const text = dict[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

export function name(obj) {
  return current === 'en' ? (obj.name_en ?? obj.name_fr) : obj.name_fr;
}

export function translateStatic(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
}
