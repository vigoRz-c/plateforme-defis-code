const { newDb } = require('pg-mem');

const READ_ONLY = /^\s*(select|with)\b/i;

function normalize(rows, ordered) {
  const lines = rows.map((row) => JSON.stringify(Object.values(row)));
  return ordered ? lines : lines.sort();
}

function runQuery(setup, query) {
  const db = newDb({ autoCreateForeignKeyIndices: true });
  db.public.none(setup);
  const started = process.hrtime.bigint();
  const rows = db.public.many(query);
  return { rows, execMs: Number(process.hrtime.bigint() - started) / 1e6 };
}

function runSql({ code, spec }) {
  if (!READ_ONLY.test(code) || code.replace(/;\s*$/, '').includes(';')) {
    return { ok: false, error: 'only_single_select', results: [] };
  }
  try {
    const { rows: actual, execMs } = runQuery(spec.setup, code);
    const { rows: expected } = runQuery(spec.setup, spec.expected_query);
    const passed = JSON.stringify(normalize(actual, spec.ordered)) === JSON.stringify(normalize(expected, spec.ordered));
    return {
      ok: passed,
      execMs,
      results: [{ name: 'résultat', passed, expected: `${expected.length} ligne(s)`, actual: `${actual.length} ligne(s)` }],
      preview: actual.slice(0, 20),
    };
  } catch (err) {
    return { ok: false, error: String(err.message || err).split('\n')[0], results: [] };
  }
}

module.exports = { runSql };
