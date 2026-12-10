const nodemailer = require('nodemailer');

function maskEmail(email) {
  return email.replace(/^(.).*@/, '$1***@');
}

function resetMessage(appUrl, token) {
  const link = `${appUrl.replace(/\/$/, '')}/#/reset?token=${token}`;
  return {
    subject: 'Réinitialisation de votre mot de passe CodeDéfis',
    text: `Bonjour,\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable 1 heure) :\n${link}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message.\n\nL'équipe CodeDéfis`,
    html: `<p>Bonjour,</p><p>Pour choisir un nouveau mot de passe, cliquez sur ce lien (valable 1 heure) :</p><p><a href="${link}">Réinitialiser mon mot de passe</a></p><p>Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p><p>L'équipe CodeDéfis</p>`,
  };
}

function createMailer({ env = process.env, logger = console, transport } = {}) {
  const appUrl = env.APP_URL || 'http://localhost:3000';
  const from = env.MAIL_FROM || 'CodeDéfis <no-reply@codedefis.local>';
  const transporter = transport || (env.SMTP_HOST
    ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: Number(env.SMTP_PORT || 587),
      secure: env.SMTP_SECURE === 'true',
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
    })
    : null);

  return {
    async sendReset(email, token) {
      const message = resetMessage(appUrl, token);
      if (!transporter) {
        logger.info(`[mail] SMTP non configuré : lien pour ${maskEmail(email)} : ${appUrl}/#/reset?token=${token}`);
        return;
      }
      try {
        await transporter.sendMail({ from, to: email, ...message });
        logger.info(`[mail] Lien de réinitialisation envoyé à ${maskEmail(email)}`);
      } catch (err) {
        logger.error(`[mail] Échec d'envoi à ${maskEmail(email)} : ${err.message}`);
      }
    },
  };
}

module.exports = { createMailer, resetMessage };
