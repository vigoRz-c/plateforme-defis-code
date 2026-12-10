const crypto = require('node:crypto');
const { runJs } = require('./js');
const { runSql } = require('./sql');
const { checkQcm } = require('./qcm');

class LruCache {
  constructor(max) { this.max = max; this.map = new Map(); this.hits = 0; this.misses = 0; }
  get(key) {
    if (!this.map.has(key)) { this.misses++; return undefined; }
    const value = this.map.get(key);
    this.map.delete(key);
    this.map.set(key, value);
    this.hits++;
    return value;
  }
  set(key, value) {
    this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
  }
  stats() { return { size: this.map.size, max: this.max, hits: this.hits, misses: this.misses }; }
}

function createRunner({ timeoutMs, memoryMb, concurrency, cacheSize }) {
  const cache = new LruCache(cacheSize);
  const queue = [];
  let active = 0;
  let executed = 0;

  function pump() {
    while (active < concurrency && queue.length) {
      const { job, resolve, reject } = queue.shift();
      active++;
      Promise.resolve()
        .then(job)
        .then(resolve, reject)
        .finally(() => { active--; executed++; pump(); });
    }
  }

  function enqueue(job) {
    return new Promise((resolve, reject) => { queue.push({ job, resolve, reject }); pump(); });
  }

  async function evaluate(challenge, submission) {
    const key = crypto.createHash('sha256')
      .update(`${challenge.id}:${challenge.kind}:${JSON.stringify(challenge.spec)}:${JSON.stringify(submission)}`)
      .digest('hex');
    const cached = cache.get(key);
    if (cached) return { ...cached, cached: true };

    let result;
    if (challenge.kind === 'qcm') {
      result = checkQcm({ code: submission, spec: challenge.spec });
    } else if (challenge.kind === 'sql') {
      result = await enqueue(() => runSql({ code: String(submission), spec: challenge.spec }));
    } else if (challenge.kind === 'code') {
      result = await enqueue(() => runJs({ code: String(submission), tests: challenge.spec.tests }, { timeoutMs, memoryMb }));
    } else {
      throw new Error(`Type de défi inconnu : ${challenge.kind}`);
    }
    cache.set(key, result);
    return result;
  }

  return { evaluate, stats: () => ({ queued: queue.length, active, executed, concurrency, cache: cache.stats() }) };
}

module.exports = { createRunner, LruCache };
