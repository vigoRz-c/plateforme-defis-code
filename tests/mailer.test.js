const test = require('node:test');
const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');
const { createMailer } = require('../src/services/mailer');

const silent = { info() {}, error() {} };

test("l'e-mail de réinitialisation contient le lien vers le site", async () => {
  const transport = nodemailer.createTransport({ jsonTransport: true });
  const sent = [];
  const original = transport.sendMail.bind(transport);
  transport.sendMail = async (msg) => { const info = await original(msg); sent.push(JSON.parse(info.message)); return info; };
  const mailer = createMailer({ env: { APP_URL: 'https://defis.exemple.fr/' }, transport, logger: silent });
  await mailer.sendReset('eleve@exemple.fr', 'abc123');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to[0].address, 'eleve@exemple.fr');
  assert.match(sent[0].text, /https:\/\/defis\.exemple\.fr\/#\/reset\?token=abc123/);
});

test("sans SMTP, le lien est écrit dans les logs avec l'adresse masquée", async () => {
  const lines = [];
  const mailer = createMailer({ env: {}, logger: { info: (l) => lines.push(l), error() {} } });
  await mailer.sendReset('eleve@exemple.fr', 'tok');
  assert.match(lines[0], /e\*\*\*@exemple\.fr/);
  assert.doesNotMatch(lines[0], /eleve@/);
});

test("un échec SMTP n'empêche pas la réponse", async () => {
  const transport = { sendMail: async () => { throw new Error('connexion refusée'); } };
  const errors = [];
  const mailer = createMailer({ env: {}, transport, logger: { info() {}, error: (l) => errors.push(l) } });
  await mailer.sendReset('a@b.fr', 'x');
  assert.equal(errors.length, 1);
});
