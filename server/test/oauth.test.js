const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const session = require("express-session");
const cookieParser = require("cookie-parser");
const { createOAuthRouter } = require("../src/auth/oauth");
const { establishSession } = require("../src/auth/session");

test("OAuth HTTP flow and account boundaries", async t => {
  Object.assign(process.env, {
    NODE_ENV: "production", SESSION_SECRET: "isolated-test-session-secret",
    APP_BASE_URL: "https://partychaos.test", GOOGLE_CLIENT_ID: "test-google",
    GOOGLE_CLIENT_SECRET: "test-google-secret", DISCORD_CLIENT_ID: "test-discord",
    DISCORD_CLIENT_SECRET: "test-discord-secret"
  });
  delete process.env.GOOGLE_REDIRECT_URI;
  delete process.env.DISCORD_REDIRECT_URI;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;

  let users = [], profile, providerStatus, externalCalls, mfaEnabled = false;
  function reset() {
    users = [];
    profile = { id: "123456789012345678", email: "player@example.test", verified_email: true, verified: true, name: "Player", username: "player" };
    providerStatus = 200;
    externalCalls = 0;
    mfaEnabled = false;
  }
  reset();
  const prisma = { user: {
    findUnique: async ({ where }) => users.find(user => Object.entries(where).every(([k, v]) => user[k] === v)) || null,
    findFirst: async () => null,
    create: async ({ data }) => { const user = { id: `user-${users.length + 1}`, ...data }; users.push(user); return user; },
    update: async ({ where, data }) => { const user = users.find(u => u.id === where.id); Object.assign(user, data); return user; }
  }, userSecurity: { findUnique: async () => mfaEnabled ? { totpEnabled: true, version: 1 } : null } };
  const app = express();
  app.set("trust proxy", 1);
  app.use(cookieParser());
  app.use(session({ secret: process.env.SESSION_SECRET, name: "sid", resave: false, saveUninitialized: false, cookie: { secure: true, httpOnly: true, sameSite: "none" } }));
  app.use("/api", createOAuthRouter(prisma));
  app.get("/session", (req, res) => res.json({ id: req.sessionID, userId: req.session.userId || null }));
  app.get("/before-login", (req, res) => { req.session.marker = true; req.session.save(() => res.end()); });
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const actualFetch = global.fetch;
  global.fetch = async (url, options) => {
    if (String(url).startsWith(origin)) return actualFetch(url, options);
    externalCalls++;
    const body = String(url).includes("/token") ? { access_token: "test-access-token" } : profile;
    return new Response(JSON.stringify(body), { status: providerStatus, headers: { "Content-Type": "application/json" } });
  };
  const request = (path, cookie = "") => actualFetch(origin + path, { redirect: "manual", headers: { "X-Forwarded-Proto": "https", Cookie: cookie } });
  const cookies = response => response.headers.getSetCookie().map(value => value.split(";")[0]).join("; ");
  async function begin(provider) {
    const response = await request(`/api/auth/${provider}`);
    assert.equal(response.status, 302);
    const url = new URL(response.headers.get("location"));
    return { response, state: url.searchParams.get("state"), cookie: cookies(response), url };
  }
  async function callback(provider, flow, extraCookie = "") {
    return request(`/api/auth/${provider}/callback?code=test-code&state=${flow.state}`, [flow.cookie, extraCookie].filter(Boolean).join("; "));
  }
  function expectError(response, error) {
    assert.equal(response.headers.get("location"), `https://partychaos.test/login?error=${error}`);
  }

  try {
    await t.test("configuration requires a secret and never exposes it", async () => {
      delete process.env.DISCORD_CLIENT_SECRET;
      const config = await request("/api/auth/config");
      assert.deepEqual(await config.json(), { providers: { google: true, discord: false }, emailDelivery: false });
      assert.equal(config.headers.get("cache-control"), "no-store");
      expectError(await request("/api/auth/discord"), "oauth_not_configured");
      process.env.DISCORD_CLIENT_SECRET = "test-discord-secret";
    });
    await t.test("state is browser-bound, provider-bound, expiring and Secure", async () => {
      reset();
      const flow = await begin("google");
      assert.match(flow.state, /^[a-f0-9]{64}$/);
      const cookie = flow.response.headers.getSetCookie()[0];
      assert.match(cookie, /^__Host-partychaos-oauth-google=/);
      for (const attribute of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"]) assert.ok(cookie.includes(attribute));
      assert.ok(!cookie.includes("sid=")); // No anonymous database session is needed.
      assert.equal(flow.url.searchParams.get("redirect_uri"), "https://partychaos.test/api/auth/google/callback");
      for (const path of [
        "/api/auth/google/callback?code=test-code",
        "/api/auth/google/callback?code=test-code&state=wrong",
        `/api/auth/discord/callback?code=test-code&state=${flow.state}`,
        `/api/auth/google/callback?code=test-code&state=${"я".repeat(64)}`,
        `/api/auth/google/callback?code=test-code&state=${flow.state}&state=duplicate`
      ]) expectError(await request(path, flow.cookie), "oauth_state_invalid");
      expectError(await request(`/api/auth/google/callback?code=test-code&state=${flow.state}`), "oauth_state_invalid");
      const now = Date.now;
      try { Date.now = () => now() + 11 * 60 * 1000; expectError(await callback("google", flow), "oauth_state_invalid"); }
      finally { Date.now = now; }
      assert.equal(externalCalls, 0);
    });
    for (const provider of ["google", "discord"]) {
      await t.test(`${provider}: MFA also protects OAuth and cannot create an authenticated session early`, async () => {
        reset(); mfaEnabled = true;
        const flow = await begin(provider), response = await callback(provider, flow);
        assert.equal(response.headers.get('location'), 'https://partychaos.test/login?mfa=1');
        const resultCookies=response.headers.getSetCookie();
        assert.ok(resultCookies.some(value=>value.startsWith('pc-mfa=')));
        assert.ok(!resultCookies.some(value=>value.startsWith('sid=')));
        assert.equal((await (await request('/session',cookies(response))).json()).userId,null);
      });
      await t.test(`${provider}: verified login, persisted session and state-cookie cleanup`, async () => {
        reset();
        const before = await request("/before-login");
        const oldCookie = cookies(before);
        const flow = await begin(provider);
        const result = await callback(provider, flow, oldCookie);
        assert.equal(result.headers.get("location"), "https://partychaos.test");
        assert.equal(users.length, 1);
        assert.ok(users[0].emailVerifiedAt);
        const newCookie = result.headers.getSetCookie().find(value => value.startsWith("sid="));
        assert.ok(newCookie && !oldCookie.startsWith(newCookie.split(";")[0]));
        assert.ok(result.headers.getSetCookie().some(value => value.startsWith(`__Host-partychaos-oauth-${provider}=;`)));
        const me = await request("/session", newCookie.split(";")[0]);
        assert.equal((await me.json()).userId, users[0].id);
      });
      await t.test(`${provider}: unverified email cannot take over an existing account`, async () => {
        reset();
        users.push({ id: "existing-user", email: profile.email });
        profile.verified_email = profile.verified = false;
        expectError(await callback(provider, await begin(provider)), "oauth_email_unverified");
        assert.equal(users.length, 1);
        assert.equal(users[0][`${provider}Id`], undefined);
      });
      await t.test(`${provider}: verified email linking confirms email and preserves existing provider identity`, async () => {
        reset();
        users.push({ id: "existing-user", email: profile.email, avatarUrl: "existing-avatar" });
        assert.equal((await callback(provider, await begin(provider))).headers.get("location"), "https://partychaos.test");
        assert.equal(users.length, 1);
        assert.equal(users[0][`${provider}Id`], profile.id);
        assert.ok(users[0].emailVerifiedAt);
        assert.equal(users[0].avatarUrl, "existing-avatar");
        profile.id = "987654321098765432";
        expectError(await callback(provider, await begin(provider)), "oauth_account_conflict");
        assert.equal(users[0][`${provider}Id`], "123456789012345678");
      });
    }
    await t.test("upstream HTTP failures never create a session", async () => {
      reset(); providerStatus = 401;
      expectError(await callback("google", await begin("google")), "oauth_token_failed");
      assert.equal(users.length, 0);
    });
  } finally {
    global.fetch = actualFetch;
    await new Promise(resolve => server.close(resolve));
  }
});

test("session persistence errors are propagated before success", async () => {
  const error = new Error("store unavailable");
  const req = { session: { regenerate: callback => callback(error) } };
  await assert.rejects(establishSession(req, "user-1"), error);
  req.session = { regenerate: callback => callback(), save: callback => callback(error) };
  await assert.rejects(establishSession(req, "user-1"), error);
});
