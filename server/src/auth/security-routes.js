const crypto = require("node:crypto");
const QRCode = require("qrcode");
const rateLimit = require("express-rate-limit");
const {
  hashPassword,
  verifyPassword,
  isValidPassword,
  isValidEmail,
  generateToken,
  hashToken,
} = require("./utils");
const { establishSession } = require("./session");
const { sendEmail } = require("./email");
const { isEmailConfigured } = require("./config");
const {
  base32,
  matchStep,
  seal,
  unseal,
  recoveryCodes,
  recoveryHash,
  readChallenge,
  cookieOptions,
  consumeFactor,
} = require("./totp");

function registerSecurityRoutes(router, prisma, requireAuth, sessionStore, io) {
  router.use(["/me/security", "/auth/mfa"], (req, res, next) => {
    if (req.method === "GET") return next();
    if (!req.is("application/json"))
      return res.status(415).json({ error: "Требуется JSON-запрос." });
    const origin = req.get("Origin");
    const allowed = [
      process.env.APP_BASE_URL,
      process.env.CLIENT_ORIGIN,
      `${req.protocol}://${req.get("host")}`,
    ]
      .filter(Boolean)
      .map((value) => {
        try {
          return new URL(value).origin;
        } catch {
          return null;
        }
      });
    if (origin && !allowed.includes(origin))
      return res.status(403).json({ error: "Недопустимый источник запроса." });
    next();
  });
  const limiter = rateLimit({
    windowMs: 15 * 60000,
    limit: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Слишком много попыток. Попробуйте через 15 минут." },
  });
  const wrap = (handler) => async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      await handler(req, res);
    } catch (error) {
      console.error("[account-security]", error.message);
      if (!res.headersSent)
        res
          .status(error.status || 500)
          .json({
            error: error.status
              ? error.message
              : "Не удалось выполнить действие. Попробуйте ещё раз.",
          });
    }
  };
  const fail = (message, status = 400) => {
    throw Object.assign(new Error(message), { status });
  };
  const ensure = (userId) =>
    prisma.userSecurity.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
  const reauthenticate = async (req, factor = true) => {
    const user = await prisma.user.findUnique({
      where: { id: req.session.userId },
    });
    if (!user) fail("Войдите в аккаунт ещё раз.", 401);
    if (user.passwordHash) {
      if (
        typeof req.body.password !== "string" ||
        !(await verifyPassword(req.body.password, user.passwordHash))
      )
        fail("Текущий пароль неверен.", 403);
    } else if (
      !req.session.authenticatedAt ||
      Date.now() - req.session.authenticatedAt > 5 * 60000
    )
      fail("Для этого действия войдите через связанный сервис ещё раз.", 403);
    if (factor && !(await consumeFactor(prisma, user.id, req.body.code)))
      fail(
        "Код неверен, уже использован или временно заблокирован. Попробуйте следующий код.",
        403,
      );
    return user;
  };
  const revokeOtherSessions = async (req, userId) => {
    await prisma.userSecurity.updateMany({where:{userId},data:{version:{increment:1}}});
    await sessionStore.destroyUserSessions(userId);
    for (const socket of io?.sockets?.sockets?.values() || [])
      if (socket.data.userId === userId) socket.disconnect(true);
    await establishSession(req, userId);
  };
  const notify = (email, text) => {
    if (isEmailConfigured())
      sendEmail({
        to: email,
        subject: "Безопасность аккаунта PartyChaos",
        text,
        html: `<p>${text}</p>`,
      }).catch((error) =>
        console.error("[security-notification]", error.message),
      );
  };

  router.get(
    "/me/security",
    requireAuth,
    wrap(async (req, res) => {
      const [security, user] = await Promise.all([
        ensure(req.session.userId),
        prisma.user.findUnique({ where: { id: req.session.userId } }),
      ]);
      res.json({
        totpEnabled: security.totpEnabled,
        recoveryCodesRemaining: JSON.parse(security.recoveryHashes).length,
        hasPassword: Boolean(user.passwordHash),
        emailDelivery: isEmailConfigured(),
        pendingEmail: security.pendingEmail,
        googleLinked: Boolean(user.googleId),
        discordLinked: Boolean(user.discordId),
        email: user.email,
      });
    }),
  );
  router.post(
    "/auth/mfa/complete",
    limiter,
    wrap(async (req, res) => {
      const challenge = readChallenge(req);
      if (!challenge)
        fail(
          "Время подтверждения истекло. Введите email и пароль ещё раз.",
          401,
        );
      const security = await prisma.userSecurity.findUnique({
        where: { userId: challenge.userId },
      });
      if (
        !security?.totpEnabled ||
        security.version !== challenge.version ||
        !(await consumeFactor(prisma, challenge.userId, req.body.code))
      )
        fail(
          "Код неверен или уже использован. Введите следующий код либо резервный.",
          401,
        );
      await establishSession(req, challenge.userId);
      const { maxAge, ...clearOptions } = cookieOptions();
      res.clearCookie("pc-mfa", clearOptions);
      res.json({ ok: true });
    }),
  );
  router.post(
    "/me/security/totp/setup",
    requireAuth,
    limiter,
    wrap(async (req, res) => {
      const user = await reauthenticate(req, false),
        security = await ensure(user.id);
      if (security.totpEnabled) fail("Двухфакторная защита уже включена.");
      const secret = base32(crypto.randomBytes(20));
      await prisma.userSecurity.update({
        where: { userId: user.id },
        data: {
          pendingSecret: seal(secret),
          pendingExpiresAt: new Date(Date.now() + 10 * 60000),
        },
      });
      const uri = `otpauth://totp/${encodeURIComponent(`PartyChaos:${user.email}`)}?secret=${secret}&issuer=PartyChaos&algorithm=SHA1&digits=6&period=30`;
      res.json({
        secret,
        qr: await QRCode.toDataURL(uri, {
          width: 224,
          margin: 1,
          errorCorrectionLevel: "M",
        }),
      });
    }),
  );
  router.post(
    "/me/security/totp/enable",
    requireAuth,
    limiter,
    wrap(async (req, res) => {
      await reauthenticate(req, false);
      const security = await ensure(req.session.userId);
      if (
        security.totpEnabled ||
        !security.pendingSecret ||
        security.pendingExpiresAt < new Date()
      )
        fail("Начните настройку защиты заново.");
      const step = matchStep(unseal(security.pendingSecret), req.body.code);
      if (step === null) fail("Проверьте шестизначный код из приложения.");
      const codes = recoveryCodes();
      const enabled = await prisma.userSecurity.updateMany({
        where: {
          userId: security.userId,
          totpEnabled: false,
          pendingSecret: security.pendingSecret,
        },
        data: {
          totpSecret: security.pendingSecret,
          totpEnabled: true,
          pendingSecret: null,
          pendingExpiresAt: null,
          lastTotpStep: step,
          recoveryHashes: JSON.stringify(codes.map(recoveryHash)),
          version: { increment: 1 },
          failedAttempts: 0,
          lockedUntil: null,
        },
      });
      if (!enabled.count) fail("Настройка изменилась. Начните заново.");
      await revokeOtherSessions(req, security.userId);
      const user = await prisma.user.findUnique({
        where: { id: security.userId },
      });
      notify(
        user.email,
        "Двухфакторная защита включена. Для входа теперь требуется код из приложения.",
      );
      res.json({ ok: true, recoveryCodes: codes });
    }),
  );
  for (const action of ["disable", "recovery"])
    router.post(
      `/me/security/totp/${action}`,
      requireAuth,
      limiter,
      wrap(async (req, res) => {
        const user = await reauthenticate(req),
          security = await ensure(user.id);
        if (!security.totpEnabled) fail("Двухфакторная защита не включена.");
        const codes = action === "recovery" ? recoveryCodes() : [];
        await prisma.userSecurity.update({
          where: { userId: user.id },
          data:
            action === "disable"
              ? {
                  totpEnabled: false,
                  totpSecret: null,
                  recoveryHashes: "[]",
                  lastTotpStep: -1,
                  version: { increment: 1 },
                }
              : {
                  recoveryHashes: JSON.stringify(codes.map(recoveryHash)),
                  version: { increment: 1 },
                },
        });
        await revokeOtherSessions(req, user.id);
        notify(
          user.email,
          action === "disable"
            ? "Двухфакторная защита отключена."
            : "Резервные коды двухфакторной защиты обновлены.",
        );
        res.json({ ok: true, recoveryCodes: codes });
      }),
    );
  router.post(
    "/me/security/password",
    requireAuth,
    limiter,
    wrap(async (req, res) => {
      if (
        !isValidPassword(req.body.newPassword) ||
        req.body.newPassword.length > 128
      )
        fail("Новый пароль: от 8 до 128 символов.");
      const user = await reauthenticate(req);
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(req.body.newPassword) },
      });
      await prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      await revokeOtherSessions(req, user.id);
      notify(
        user.email,
        "Пароль аккаунта изменён. Остальные сеансы завершены.",
      );
      res.json({ ok: true });
    }),
  );
  router.post(
    "/me/security/email",
    requireAuth,
    limiter,
    wrap(async (req, res) => {
      if (!isEmailConfigured())
        fail(
          "Отправка писем пока не настроена. Смена email станет доступна после подключения почты.",
          503,
        );
      const email =
        typeof req.body.email === "string"
          ? req.body.email.toLowerCase().trim()
          : "";
      if (!isValidEmail(email) || email.length > 254)
        fail("Введите корректный email.");
      const user = await reauthenticate(req);
      if (
        email === user.email ||
        (await prisma.user.findUnique({ where: { email } }))
      )
        fail("Этот адрес недоступен. Укажите другой email.");
      const token = generateToken(),
        security = await ensure(user.id);
      await prisma.userSecurity.update({
        where: { userId: security.userId },
        data: {
          pendingEmail: email,
          emailTokenHash: hashToken(token),
          emailExpiresAt: new Date(Date.now() + 30 * 60000),
        },
      });
      const link = `${(process.env.APP_BASE_URL || "http://localhost:5173").replace(/\/$/, "")}/profile?tab=account&emailToken=${token}`;
      try {
        await sendEmail({
          to: email,
          subject: "Подтвердите новый email PartyChaos",
          text: `Подтвердите новый email, открыв ссылку в том же аккаунте: ${link}`,
          html: `<p>Подтвердите новый email в течение 30 минут.</p><a href="${link}">Подтвердить email</a>`,
        });
      } catch {
        await prisma.userSecurity.update({
          where: { userId: user.id },
          data: {
            pendingEmail: null,
            emailTokenHash: null,
            emailExpiresAt: null,
          },
        });
        fail("Письмо не отправлено. Адрес аккаунта не изменён.", 503);
      }
      notify(
        user.email,
        "Запрошена смена email аккаунта. Текущий адрес сохранится до подтверждения нового.",
      );
      res.json({ ok: true, pendingEmail: email });
    }),
  );
  router.post(
    "/me/security/email/confirm",
    requireAuth,
    limiter,
    wrap(async (req, res) => {
      if (typeof req.body.token !== "string") fail("Некорректная ссылка.");
      const security = await ensure(req.session.userId);
      if (
        !security.pendingEmail ||
        security.emailTokenHash !== hashToken(req.body.token) ||
        security.emailExpiresAt < new Date()
      )
        fail("Ссылка недействительна или истекла.");
      const previous = await prisma.user.findUnique({
        where: { id: security.userId },
      });
      await prisma.$transaction(async (tx) => {
        const used = await tx.userSecurity.updateMany({
          where: {
            userId: security.userId,
            emailTokenHash: security.emailTokenHash,
          },
          data: {
            pendingEmail: null,
            emailTokenHash: null,
            emailExpiresAt: null,
          },
        });
        if (!used.count) fail("Ссылка уже использована.");
        await tx.user.update({
          where: { id: security.userId },
          data: { email: security.pendingEmail, emailVerifiedAt: new Date() },
        });
      });
      await revokeOtherSessions(req, security.userId);
      notify(previous.email, "Email аккаунта изменён.");
      res.json({ ok: true, email: security.pendingEmail });
    }),
  );
}
module.exports = { registerSecurityRoutes };
