const test = require('node:test');
const assert = require('node:assert/strict');
const { computeScore, basePoints, timeFactor, levelColor, userLevel } = require('../src/services/scoring');
const { nextStreak, certificateEarned } = require('../src/services/progress');

const easy = { difficulty: 'easy', is_boss: false, time_limit_sec: null, hint_penalty: 30 };

test('les points de base dépendent de la difficulté et du boss', () => {
  assert.equal(basePoints(easy), 10);
  assert.equal(basePoints({ difficulty: 'medium' }), 20);
  assert.equal(basePoints({ difficulty: 'hard', is_boss: true }), 80);
});

test('un échec rapporte zéro point', () => {
  assert.equal(computeScore(easy, { success: false }), 0);
});

test('un indice retire le pourcentage prévu', () => {
  assert.equal(computeScore(easy, { success: true, usedHint: true }), 7);
});

test('plus on répond vite à un défi chronométré, plus on gagne de points', () => {
  const timed = { ...easy, difficulty: 'hard', time_limit_sec: 100 };
  const fast = computeScore(timed, { success: true, durationMs: 10_000 });
  const slow = computeScore(timed, { success: true, durationMs: 90_000 });
  assert.ok(fast > slow);
  assert.equal(timeFactor(timed, 200_000), 0);
});

test('une exécution lente réduit le score', () => {
  assert.equal(computeScore(easy, { success: true, execMs: 10 }), 10);
  assert.equal(computeScore(easy, { success: true, execMs: 900 }), 8);
});

test('les couleurs suivent les niveaux vert, orange, rouge', () => {
  assert.deepEqual(['easy', 'medium', 'hard'].map(levelColor), ['green', 'orange', 'red']);
});

test('le niveau utilisateur augmente avec les points', () => {
  assert.equal(userLevel(0), 1);
  assert.ok(userLevel(1000) > userLevel(100));
});

test('la série de jours continue ou repart à 1', () => {
  assert.equal(nextStreak('2026-12-09', 4, '2026-12-10'), 5);
  assert.equal(nextStreak('2026-12-10', 4, '2026-12-10'), 4);
  assert.equal(nextStreak('2026-12-01', 4, '2026-12-10'), 1);
  assert.equal(nextStreak(null, 0, '2026-12-10'), 1);
});

test('le certificat exige tous les boss et 70 % des défis', () => {
  assert.equal(certificateEarned({ total: 10, solved: 7, bosses: 1, bossesSolved: 1 }), true);
  assert.equal(certificateEarned({ total: 10, solved: 9, bosses: 2, bossesSolved: 1 }), false);
  assert.equal(certificateEarned({ total: 10, solved: 6, bosses: 1, bossesSolved: 1 }), false);
});
