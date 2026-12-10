const BASE_POINTS = { easy: 10, medium: 20, hard: 40 };
const BOSS_MULTIPLIER = 2;

function basePoints(challenge) {
  const base = BASE_POINTS[challenge.difficulty] ?? BASE_POINTS.easy;
  return challenge.is_boss ? base * BOSS_MULTIPLIER : base;
}

function timeFactor(challenge, durationMs) {
  if (!challenge.time_limit_sec || durationMs == null) return 1;
  const limitMs = challenge.time_limit_sec * 1000;
  if (durationMs > limitMs) return 0;
  return 1 - 0.5 * (durationMs / limitMs);
}

function execFactor(execMs) {
  if (execMs == null) return 1;
  if (execMs <= 50) return 1;
  if (execMs <= 500) return 0.9;
  return 0.8;
}

function computeScore(challenge, { success, durationMs, execMs, usedHint }) {
  if (!success) return 0;
  let score = basePoints(challenge) * timeFactor(challenge, durationMs) * execFactor(execMs);
  if (usedHint) score *= 1 - (challenge.hint_penalty ?? 30) / 100;
  return Math.max(0, Math.round(score));
}

function levelColor(difficulty) {
  return { easy: 'green', medium: 'orange', hard: 'red' }[difficulty] ?? 'green';
}

function userLevel(points) {
  return Math.floor(Math.sqrt(points / 10)) + 1;
}

module.exports = { BASE_POINTS, basePoints, timeFactor, execFactor, computeScore, levelColor, userLevel };
