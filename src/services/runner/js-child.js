const vm = require('node:vm');

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', () => {
  const { code, tests, timeoutMs } = JSON.parse(input);
  const logs = [];
  const sandbox = Object.create(null);
  sandbox.console = { log: (...a) => { if (logs.length < 50) logs.push(a.map(String).join(' ').slice(0, 500)); } };
  const context = vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
  const results = [];
  const started = process.hrtime.bigint();
  try {
    vm.runInContext(code, context, { timeout: timeoutMs, filename: 'solution.js' });
  } catch (err) {
    process.stdout.write(JSON.stringify({ ok: false, error: String(err && err.message || err), logs, results }));
    return;
  }
  for (const test of tests) {
    const call = `JSON.stringify(${test.fn}(...JSON.parse(${JSON.stringify(JSON.stringify(test.args ?? []))})))`;
    try {
      const actual = vm.runInContext(call, context, { timeout: timeoutMs });
      const expected = JSON.stringify(test.expected);
      results.push({ name: test.name || `${test.fn}(${JSON.stringify(test.args ?? []).slice(1, -1)})`, passed: actual === expected, expected, actual: actual ?? 'undefined', hidden: !!test.hidden });
    } catch (err) {
      results.push({ name: test.name || test.fn, passed: false, error: String(err && err.message || err), hidden: !!test.hidden });
    }
  }
  const execMs = Number(process.hrtime.bigint() - started) / 1e6;
  process.stdout.write(JSON.stringify({ ok: results.every((r) => r.passed), results, logs, execMs }));
});
