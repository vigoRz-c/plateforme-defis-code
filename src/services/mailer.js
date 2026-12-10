function createMailer(logger = console) {
  return {
    async sendReset(email, token) {
      logger.info(`[mail] Lien de réinitialisation pour ${email.replace(/(.).+@/, '$1***@')} : /#/reset?token=${token}`);
    },
  };
}

module.exports = { createMailer };
