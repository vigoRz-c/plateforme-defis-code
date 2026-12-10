function checkQcm({ code, spec }) {
  const chosen = Array.isArray(code) ? code.map(Number) : [Number(code)];
  const answers = spec.answers.map(Number);
  const passed = chosen.length === answers.length && [...chosen].sort().every((v, i) => v === [...answers].sort()[i]);
  return { ok: passed, execMs: 0, results: [{ name: 'réponse', passed }] };
}

module.exports = { checkQcm };
