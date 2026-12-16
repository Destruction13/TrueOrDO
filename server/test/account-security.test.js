const test = require("node:test"),
  assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  { spawnSync } = require("node:child_process");
const express = require("express"),
  session = require("express-session"),
  cookieParser = require("cookie-parser");
const { PrismaClient } = require("@prisma/client");
const {
  base32,
  codeAt,
  matchStep,
  seal,
  unseal,
  beginChallenge,
} = require("../src/auth/totp");
const { registerSecurityRoutes } = require("../src/auth/security-routes");
const { registerWishlistRoutes } = require("../src/auth/cosmetic-wishlist");
const { hashPassword,hashToken,verifyPassword } = require("../src/auth/utils");
const vm = require("node:vm");
function authRouter(prisma, store, mailbox = []) {
  const securityModule = { exports: {} };
  vm.runInNewContext(
    fs.readFileSync(
      path.resolve(__dirname, "../src/auth/security-routes.js"),
      "utf8",
    ),
    {
      module: securityModule,
      exports: securityModule.exports,
      console,
      process,
      Buffer,
      URL,
      require: (name) =>
        name === "./email"
          ? { sendEmail: async (message) => mailbox.push(message) }
          : name.startsWith(".")
            ? require(path.resolve(__dirname, "../src/auth", name))
            : require(name),
    },
  );
  const module = { exports: {} };
  vm.runInNewContext(
    fs.readFileSync(path.resolve(__dirname, "../src/auth/routes.js"), "utf8"),
    {
      module,
      exports: module.exports,
      console,
      process,
      Buffer,
      __dirname: path.resolve(__dirname, "../src/auth"),
      require: (name) =>
        name === "../game/stats"
          ? { unlockAchievementByEvent: async () => {} }
          : name === "./security-routes"
            ? securityModule.exports
            : name.startsWith(".")
              ? require(path.resolve(__dirname, "../src/auth", name))
              : require(name),
    },
  );
  return module.exports.createAuthRouter(prisma, store, null);
}

test("TOTP follows RFC 6238 SHA-1 vectors and rejects expired, replayed and malformed codes", () => {
  const secret = base32(Buffer.from("12345678901234567890"));
  for (const [time, code] of [
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
  ])
    assert.equal(codeAt(secret, Math.floor(time / 30), 8), code);
  const step = 100000;
  assert.equal(matchStep(secret, codeAt(secret, step), step * 30000), step);
  assert.equal(
    matchStep(secret, codeAt(secret, step), step * 30000, step),
    null,
  );
  assert.equal(matchStep(secret, "abc123", step * 30000), null);
  assert.equal(matchStep(secret, codeAt(secret, step - 2), step * 30000), null);
});
test(
  "account security completes enrollment, verifies MFA, revokes sessions and consumes backup codes once",
  { timeout: 25000 },
  async (t) => {
    process.env.SESSION_SECRET = "isolated-security-tests-with-a-long-key";
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    assert.equal(unseal(seal("secret")), "secret");
    assert.throws(() => unseal(seal("secret").slice(0, -5) + "abcde"));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "partychaos-security-")),
      url = `file:${path.join(dir, "test.db").replaceAll("\\", "/")}`;
    fs.writeFileSync(path.join(dir, "test.db"), "");
    const setup = spawnSync(
      process.execPath,
      [
        require.resolve("prisma/build/index.js"),
        "db",
        "push",
        "--schema",
        path.resolve(__dirname, "../prisma/schema.prisma"),
        "--skip-generate",
      ],
      {
        env: { ...process.env, DATABASE_URL: url },
        encoding: "utf8",
        windowsHide: true,
      },
    );
    assert.equal(setup.status, 0, setup.stderr);
    const db = new PrismaClient({ datasources: { db: { url } } });
    t.after(() => db.$disconnect());
    const user = await db.user.create({
      data: {
        email: "security@partychaos.test",
        passwordHash: await hashPassword("Secure-test-123"),
        nickname: "Security",
      },
    });
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use(
      session({
        secret: process.env.SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
      }),
    );
    const router = express.Router();
    let revoked = 0;
    app.post("/test/login", (req, res) => {
      req.session.userId = user.id;
      req.session.authenticatedAt = Date.now();
      res.json({ ok: true });
    });
    app.get("/test/challenge", async (req, res) => {
      const security = await db.userSecurity.findUnique({
        where: { userId: user.id },
      });
      beginChallenge(res, user.id, security.version);
      res.json({ ok: true });
    });
    app.get("/test/me", (req, res) =>
      res.json({ userId: req.session.userId || null }),
    );
    const requireAuth = (req, res, next) =>
      req.session.userId ? next() : res.status(401).json({ error: "auth" });
    const mailbox = [];
    app.use(
      "/api",
      authRouter(
        db,
        {
          destroyUserSessions: async () => {
            revoked++;
          },
        },
        mailbox,
      ),
    );
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    t.after(() => new Promise((resolve) => server.close(resolve)));
    let cookie = "";
    const request = async (route, body, customCookie) => {
      const response = await fetch(
        `http://127.0.0.1:${server.address().port}${route}`,
        {
          method: body ? "POST" : "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: customCookie ?? cookie,
          },
          body: body ? JSON.stringify(body) : undefined,
        },
      );
      const set = response.headers.getSetCookie();
      if (customCookie === undefined && set.length)
        cookie = set.map((item) => item.split(";")[0]).join("; ");
      return {
        status: response.status,
        data: await response.json(),
        cookies: set,
      };
    };
    await request("/test/login", {});
    assert.equal((await request("/api/me/security")).data.totpEnabled, false);
    assert.equal(
      (await request("/api/me/security/totp/setup", { password: "wrong" }))
        .status,
      403,
    );
    const enrollment = await request("/api/me/security/totp/setup", {
      password: "Secure-test-123",
    });
    assert.match(enrollment.data.qr, /^data:image\/png/);
    assert.equal(
      (
        await request("/api/me/security/totp/enable", {
          password: "Secure-test-123",
          code: "bad",
        })
      ).status,
      400,
    );
    const step = Math.floor(Date.now() / 30000),
      code = codeAt(enrollment.data.secret, step);
    const enabled = await request("/api/me/security/totp/enable", {
      password: "Secure-test-123",
      code,
    });
    assert.equal(enabled.status, 200);
    assert.equal(enabled.data.recoveryCodes.length, 10);
    assert.equal(revoked, 1);
    const stored = await db.userSecurity.findUnique({
      where: { userId: user.id },
    });
    assert.notEqual(stored.totpSecret, enrollment.data.secret);
    assert.ok(!stored.recoveryHashes.includes(enabled.data.recoveryCodes[0]));
    const challenge = await request(
      "/api/auth/login",
      { email: user.email, password: "Secure-test-123" },
      "",
    );
    assert.equal(challenge.data.mfaRequired, true);
    assert.equal(challenge.data.user, undefined);
    const mfaCookie = challenge.cookies[0].split(";")[0];
    assert.equal(
      (await request("/test/me", undefined, mfaCookie)).data.userId,
      null,
      "password alone must not create an authenticated session",
    );
    assert.equal(
      (await request("/api/auth/mfa/complete", { code }, mfaCookie)).status,
      401,
      "already used enrollment code cannot log in",
    );
    const completed = await request(
      "/api/auth/mfa/complete",
      { code: enabled.data.recoveryCodes[0] },
      mfaCookie,
    );
    assert.equal(completed.status, 200);
    assert.equal(
      (
        await request(
          "/test/me",
          undefined,
          completed.cookies
            .find((value) => value.startsWith("connect.sid="))
            .split(";")[0],
        )
      ).data.userId,
      user.id,
    );
    assert.equal(
      (
        await request(
          "/api/auth/mfa/complete",
          { code: enabled.data.recoveryCodes[0] },
          mfaCookie,
        )
      ).status,
      401,
      "backup code works once",
    );
    assert.equal(
      (
        await request("/api/me/security/password", {
          password: "Secure-test-123",
          newPassword: "Changed-test-456",
          code: "wrong",
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await request("/api/me/security/password", {
          password: "Secure-test-123",
          newPassword: "Changed-test-456",
          code: enabled.data.recoveryCodes[1],
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await request("/api/me/security/totp/disable", {
          password: "Changed-test-456",
          code: enabled.data.recoveryCodes[2],
        })
      ).status,
      200,
    );
    assert.equal((await request("/api/me/security")).data.totpEnabled, false);
    assert.equal(revoked, 3);
    assert.equal(
      (await request("/api/me/security")).data.recoveryCodesRemaining,
      0,
    );
    assert.equal(
      (
        await request(
          "/api/auth/login",
          { email: user.email, password: "Changed-test-456" },
          "",
        )
      ).data.user.id,
      user.id,
      "password login resumes after explicit MFA disable",
    );
    assert.equal(
      (
        await request("/api/me/security/email", {
          email: "new@partychaos.test",
          password: "Changed-test-456",
        })
      ).status,
      503,
    );
    process.env.SMTP_USER = "test-only";
    process.env.SMTP_PASS = "test-only";
    assert.equal(
      (
        await request("/api/me/security/email", {
          email: "new@partychaos.test",
          password: "Changed-test-456",
        })
      ).status,
      200,
    );
    assert.equal(
      (await db.user.findUnique({ where: { id: user.id } })).email,
      user.email,
      "email is unchanged until the new mailbox is confirmed",
    );
    const emailToken = mailbox[0].text.match(/emailToken=([a-f0-9]+)/)[1];
    assert.equal(
      (await request("/api/me/security/email/confirm", { token: "wrong" }))
        .status,
      400,
    );
    assert.equal(
      (await request("/api/me/security/email/confirm", { token: emailToken }))
        .status,
      200,
    );
    assert.equal(
      (await db.user.findUnique({ where: { id: user.id } })).email,
      "new@partychaos.test",
    );
    assert.equal(
      (await request("/api/me/security/email/confirm", { token: emailToken }))
        .status,
      400,
      "email tokens are single-use",
    );
    const forbidden = await fetch(
      `http://127.0.0.1:${server.address().port}/api/me/security/password`,
      {
        method: "POST",
        headers: {
          Origin: "https://untrusted.invalid",
          "Content-Type": "application/json",
          Cookie: cookie,
        },
        body: JSON.stringify({
          password: "Changed-test-456",
          newPassword: "Not-applied-123",
        }),
      },
    );
    assert.equal(forbidden.status, 403);
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    await db.nicknameGlow.create({
      data: {
        name: "Glow",
        slug: "test-glow",
        cssValue: "0 0 3px red",
        accessType: "vip",
      },
    });
    const glow = await db.nicknameGlow.findFirst();
    const patch = async (saved) => {
      const result = await fetch(
        `http://127.0.0.1:${server.address().port}/api/me/wishlist`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Cookie: cookie },
          body: JSON.stringify({ itemType: "glow", itemId: glow.id, saved }),
        },
      );
      return result.status;
    };
    assert.equal(await patch(true), 200);
    assert.equal(
      (await request(`/api/profiles/${user.id}/wishlist`)).data.items[0].name,
      "Glow",
    );
    assert.equal(await patch(false), 200);
    assert.equal(
      (await request(`/api/profiles/${user.id}/wishlist`)).data.items.length,
      0,
    );
    const recoveryUser=await db.user.create({data:{email:'reset@partychaos.test',passwordHash:await hashPassword('Before-reset-123')}});
    const secret=base32(Buffer.alloc(20,7)),resetStep=Math.floor(Date.now()/30000);
    await db.userSecurity.create({data:{userId:recoveryUser.id,totpEnabled:true,totpSecret:seal(secret)}});
    await db.passwordResetToken.create({data:{userId:recoveryUser.id,tokenHash:hashToken('test-reset-token'),expiresAt:new Date(Date.now()+60000)}});
    assert.equal((await request('/api/auth/reset-password',{token:'test-reset-token',password:'After-reset-123'},'')).status,403,'email reset must not bypass MFA');
    assert.equal((await request('/api/auth/reset-password',{token:'test-reset-token',password:'After-reset-123',code:codeAt(secret,resetStep)},'')).status,200);
    assert.equal(await verifyPassword('After-reset-123',(await db.user.findUnique({where:{id:recoveryUser.id}})).passwordHash),true);
    assert.equal((await request('/api/auth/reset-password',{token:'test-reset-token',password:'After-reset-456',code:codeAt(secret,resetStep+1)},'')).status,400,'password reset tokens cannot be replayed');
  },
);
