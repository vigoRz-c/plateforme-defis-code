async function audit(db, req, action, details = {}) {
  await db.query(
    'INSERT INTO audit_log (user_id, action, details, ip) VALUES ($1, $2, $3, $4)',
    [req.user?.id ?? details.userId ?? null, action, JSON.stringify(details), req.ip],
  );
}

module.exports = { audit };
