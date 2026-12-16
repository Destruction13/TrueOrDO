function getOAuthConfig(provider) {
  const prefix = provider.toUpperCase();
  const baseUrl = (process.env.APP_BASE_URL || "http://localhost:5173").replace(/\/$/, "");
  const clientId = process.env[`${prefix}_CLIENT_ID`];
  const clientSecret = process.env[`${prefix}_CLIENT_SECRET`];
  const redirectUri = process.env[`${prefix}_REDIRECT_URI`] || `${baseUrl}/api/auth/${provider}/callback`;
  return { clientId, clientSecret, redirectUri, enabled: Boolean(clientId && clientSecret) };
}

function isEmailConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

module.exports = { getOAuthConfig, isEmailConfigured };
