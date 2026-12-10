const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const v = require('../validate');

const LOCALES_DIR = path.join(__dirname, '..', '..', 'public', 'locales');

module.exports = function i18nRoutes({ db }) {
  const r = express.Router();
  r.get('/:locale', async (req, res) => {
    const locale = v.oneOf(req.params.locale, v.LOCALES, 'locale');
    const base = JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, `${locale}.json`), 'utf8'));
    const { rows } = await db.query('SELECT key, value FROM translations WHERE locale = $1', [locale]);
    for (const row of rows) base[row.key] = row.value;
    res.json(base);
  });
  return r;
};
