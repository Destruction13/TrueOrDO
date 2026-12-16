const crypto = require("node:crypto");

const MAX_AGE = 10 * 60 * 1000;
function cookieOptions() {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" };
}
function cookieName(provider) {
  return `${process.env.NODE_ENV === "production" ? "__Host-" : ""}partychaos-oauth-${provider}`;
}
function signature(provider, value) {
  return crypto.createHmac("sha256", process.env.SESSION_SECRET || "dev-secret-change-in-production")
    .update(`${provider}:${value}`).digest("hex");
}
function equal(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

// An HttpOnly host cookie binds the callback to the browser that started login.
// It does not require saving an anonymous session in the user-only session table.
function beginOAuth(provider, res) {
  const state = crypto.randomBytes(32).toString("hex");
  const value = `${state}.${Date.now()}`;
  res.cookie(cookieName(provider), `${value}.${signature(provider, value)}`, { ...cookieOptions(), maxAge: MAX_AGE });
  return state;
}
function consumeOAuth(provider, req, res) {
  const cookie = req.cookies?.[cookieName(provider)];
  res.clearCookie(cookieName(provider), cookieOptions());
  if (typeof cookie !== "string") return false;
  const [state, issuedAt, mac, extra] = cookie.split(".");
  if (extra || !/^[a-f0-9]{64}$/.test(state || "") || !/^\d+$/.test(issuedAt || "")) return false;
  const age = Date.now() - Number(issuedAt);
  return age >= 0 && age <= MAX_AGE && equal(mac, signature(provider, `${state}.${issuedAt}`)) &&
    equal(req.query.state, state);
}

module.exports = { beginOAuth, consumeOAuth };
