// Replace the pre-login session and persist it before returning success.
async function establishSession(req, userId) {
  await new Promise((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
  req.session.userId = userId;
  req.session.authenticatedAt = Date.now();
  await new Promise((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
}

module.exports = { establishSession };
