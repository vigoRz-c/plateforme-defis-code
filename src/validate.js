const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const USERNAME = /^[a-zA-Z0-9_.-]{3,30}$/;

class HttpError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

function str(value, { min = 0, max = 10000, field }) {
  if (typeof value !== 'string' || value.length < min || value.length > max) throw new HttpError(400, `invalid_${field}`);
  return value;
}

function password(value) {
  str(value, { min: 10, max: 200, field: 'password' });
  if (!/[a-z]/i.test(value) || !/\d/.test(value)) throw new HttpError(400, 'weak_password');
  return value;
}

function email(value) {
  if (typeof value !== 'string' || !EMAIL.test(value)) throw new HttpError(400, 'invalid_email');
  return value.trim().toLowerCase();
}

function username(value) {
  if (typeof value !== 'string' || !USERNAME.test(value)) throw new HttpError(400, 'invalid_username');
  return value;
}

function id(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'invalid_id');
  return n;
}

function oneOf(value, allowed, field) {
  if (!allowed.includes(value)) throw new HttpError(400, `invalid_${field}`);
  return value;
}

module.exports = { HttpError, str, password, email, username, id, oneOf, LOCALES: ['fr', 'en'] };
