const { spawn } = require('node:child_process');
const path = require('node:path');

const CHILD = path.join(__dirname, 'js-child.js');
const MAX_OUTPUT = 200_000;

function runJs({ code, tests }, { timeoutMs, memoryMb }) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [`--max-old-space-size=${memoryMb}`, '--disallow-code-generation-from-strings', CHILD], {
      env: {},
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let out = '';
    let killed = false;
    const timer = setTimeout(() => { killed = true; child.kill('SIGKILL'); }, timeoutMs * (tests.length + 1) + 1000);
    child.stdout.on('data', (d) => {
      out += d;
      if (out.length > MAX_OUTPUT) { killed = true; child.kill('SIGKILL'); }
    });
    child.stderr.on('data', () => {});
    child.on('close', (exitCode) => {
      clearTimeout(timer);
      if (killed) return resolve({ ok: false, error: 'limit_exceeded', results: [] });
      try {
        resolve(JSON.parse(out));
      } catch {
        resolve({ ok: false, error: exitCode ? `exit_${exitCode}` : 'invalid_output', results: [] });
      }
    });
    child.stdin.end(JSON.stringify({ code, tests, timeoutMs }));
  });
}

module.exports = { runJs };
