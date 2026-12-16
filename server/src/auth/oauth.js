const express = require("express");
const { generateUniqueTag } = require("./utils");
const { getOAuthConfig, isEmailConfigured } = require("./config");
const { beginOAuth, consumeOAuth } = require("./oauth-state");
const { establishSession } = require("./session");
const { beginChallenge } = require('./totp');

/**
 * Обновить loginStreak при входе пользователя
 */
async function updateLoginStreak(prisma, user) {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const lastLogin = user.lastLoginDate ? new Date(user.lastLoginDate) : null;
    if (lastLogin) {
      lastLogin.setHours(0, 0, 0, 0);
    }
    
    let newStreak = user.loginStreak || 0;
    
    if (!lastLogin) {
      // Первый вход
      newStreak = 1;
    } else {
      const diffDays = Math.floor((today.getTime() - lastLogin.getTime()) / (1000 * 60 * 60 * 24));
      
      if (diffDays === 0) {
        // Уже был вход сегодня — не меняем streak
      } else if (diffDays === 1) {
        // Вход на следующий день — увеличиваем streak
        newStreak += 1;
      } else {
        // Пропущен день — сбрасываем streak
        newStreak = 1;
      }
    }
    
    await prisma.user.update({
      where: { id: user.id },
      data: {
        loginStreak: newStreak,
        lastLoginDate: new Date()
      }
    });
    
    console.log(`[OAuth] Updated loginStreak for ${user.id}: ${newStreak}`);
  } catch (error) {
    console.error("Login streak update error:", error);
  }
}

// OAuth URLs
const DISCORD_AUTH_URL = "https://discord.com/api/oauth2/authorize";
const DISCORD_TOKEN_URL = "https://discord.com/api/oauth2/token";
const DISCORD_USER_URL = "https://discord.com/api/users/@me";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USER_URL = "https://www.googleapis.com/oauth2/v2/userinfo";

/**
 * Создание OAuth роутера
 * @param {import("@prisma/client").PrismaClient} prisma
 */
function createOAuthRouter(prisma) {
  const router = express.Router();
  router.get("/auth/config", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ providers: { google: getOAuthConfig("google").enabled, discord: getOAuthConfig("discord").enabled }, emailDelivery: isEmailConfigured() });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // DISCORD OAUTH
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Шаг 1: Редирект на страницу авторизации Discord
   */
  router.get("/auth/discord", (req, res) => {
    const { clientId, redirectUri, enabled } = getOAuthConfig("discord");
    const baseUrl = (process.env.APP_BASE_URL || "http://localhost:5173").replace(/\/$/, "");
    res.set("Cache-Control", "no-store");
    if (!enabled) {
      console.error("Discord OAuth not configured");
      return res.redirect(`${baseUrl}/login?error=oauth_not_configured`);
    }

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      state: beginOAuth("discord", res),
      scope: "identify email"
    });

    res.redirect(`${DISCORD_AUTH_URL}?${params}`);
  });

  /**
   * Шаг 2: Callback от Discord после авторизации
   */
  router.get("/auth/discord/callback", async (req, res) => {
    const { code, error: oauthError } = req.query;
    const baseUrl = process.env.APP_BASE_URL || "http://localhost:5173";

    res.set("Cache-Control", "no-store");
    if (!getOAuthConfig("discord").enabled) {
      return res.redirect(`${baseUrl}/login?error=oauth_not_configured`);
    }
    if (!consumeOAuth("discord", req, res)) {
      return res.redirect(`${baseUrl}/login?error=oauth_state_invalid`);
    }

    if (oauthError || typeof code !== "string" || !code) {
      console.error("Discord OAuth error:", oauthError);
      return res.redirect(`${baseUrl}/login?error=oauth_denied`);
    }

    try {
      // Обмен code на access_token
      const tokenResponse = await fetch(DISCORD_TOKEN_URL, {
        signal: AbortSignal.timeout(15000),
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams({
          client_id: getOAuthConfig("discord").clientId,
          client_secret: getOAuthConfig("discord").clientSecret,
          grant_type: "authorization_code",
          code,
          redirect_uri: getOAuthConfig("discord").redirectUri
        })
      });

      const tokens = await tokenResponse.json();

      if (!tokenResponse.ok || tokens.error || !tokens.access_token) {
        console.error("Discord token error:", tokenResponse.status, tokens.error || "missing_access_token");
        return res.redirect(`${baseUrl}/login?error=oauth_token_failed`);
      }

      // Получаем данные пользователя Discord
      const userResponse = await fetch(DISCORD_USER_URL, {
        signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: `Bearer ${tokens.access_token}`
        }
      });

      const discordUser = await userResponse.json();

      if (!userResponse.ok || !discordUser.id) {
        console.error("Discord user fetch failed:", userResponse.status);
        return res.redirect(`${baseUrl}/login?error=oauth_user_failed`);
      }

      // Ищем существующего пользователя по Discord ID
      let user = await prisma.user.findUnique({
        where: { discordId: discordUser.id }
      });

      // Если не нашли по Discord ID, ищем по email
      if (!user && discordUser.email && discordUser.verified !== true) {
        return res.redirect(`${baseUrl}/login?error=oauth_email_unverified`);
      }
      if (!user && discordUser.email) {
        const existingByEmail = await prisma.user.findUnique({
          where: { email: discordUser.email.toLowerCase() }
        });

        if (existingByEmail) {
          if (existingByEmail.discordId && existingByEmail.discordId !== discordUser.id) {
            return res.redirect(`${baseUrl}/login?error=oauth_account_conflict`);
          }
          // Привязываем Discord к существующему аккаунту
          user = await prisma.user.update({
            where: { id: existingByEmail.id },
            data: { 
              discordId: discordUser.id,
              emailVerifiedAt: existingByEmail.emailVerifiedAt || new Date(),
              // Обновляем аватар если его нет
              avatarUrl: existingByEmail.avatarUrl || getDiscordAvatarUrl(discordUser)
            }
          });
        }
      }

      // Создаём нового пользователя если не нашли
      if (!user) {
        const avatarUrl = getDiscordAvatarUrl(discordUser);
        const email = discordUser.email?.toLowerCase() || `discord_${discordUser.id}@oauth.local`;
        
        // Генерируем никнейм и уникальный тег
        const nickname = sanitizeNickname(discordUser.username || discordUser.global_name);
        const tag = await generateUniqueTag(prisma, nickname);

        user = await prisma.user.create({
          data: {
            email,
            discordId: discordUser.id,
            discordUsername: discordUser.username, // Сохраняем Discord логин
            nickname,
            tag,
            avatarUrl,
            emailVerifiedAt: discordUser.verified ? new Date() : null,
            loginStreak: 1,
            lastLoginDate: new Date()
          }
        });
      } else {
        // Обновляем discordUsername для существующих пользователей
        if (discordUser.username && user.discordUsername !== discordUser.username) {
          await prisma.user.update({
            where: { id: user.id },
            data: { discordUsername: discordUser.username }
          });
          user.discordUsername = discordUser.username;
        }
      }

      // Обновляем loginStreak
      await updateLoginStreak(prisma, user);

      // Создаём сессию
      const security = await prisma.userSecurity?.findUnique({ where: { userId: user.id } });
      if (security?.totpEnabled) { beginChallenge(res, user.id, security.version); return res.redirect(`${baseUrl}/login?mfa=1`); }
      await establishSession(req, user.id);
      res.redirect(baseUrl);
    } catch (error) {
      console.error("Discord OAuth error:", error);
      res.redirect(`${baseUrl}/login?error=oauth_failed`);
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // GOOGLE OAUTH
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Шаг 1: Редирект на страницу авторизации Google
   */
  router.get("/auth/google", (req, res) => {
    const { clientId, redirectUri, enabled } = getOAuthConfig("google");
    const baseUrl = (process.env.APP_BASE_URL || "http://localhost:5173").replace(/\/$/, "");
    res.set("Cache-Control", "no-store");
    if (!enabled) {
      console.error("Google OAuth not configured");
      return res.redirect(`${baseUrl}/login?error=oauth_not_configured`);
    }

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      state: beginOAuth("google", res),
      scope: "email profile",
      prompt: "select_account" // Всегда показывать выбор аккаунта
    });

    res.redirect(`${GOOGLE_AUTH_URL}?${params}`);
  });

  /**
   * Шаг 2: Callback от Google после авторизации
   */
  router.get("/auth/google/callback", async (req, res) => {
    const { code, error: oauthError } = req.query;
    const baseUrl = process.env.APP_BASE_URL || "http://localhost:5173";

    res.set("Cache-Control", "no-store");
    if (!getOAuthConfig("google").enabled) {
      return res.redirect(`${baseUrl}/login?error=oauth_not_configured`);
    }
    if (!consumeOAuth("google", req, res)) {
      return res.redirect(`${baseUrl}/login?error=oauth_state_invalid`);
    }

    if (oauthError || typeof code !== "string" || !code) {
      console.error("Google OAuth error:", oauthError);
      return res.redirect(`${baseUrl}/login?error=oauth_denied`);
    }

    try {
      // Обмен code на access_token
      const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
        signal: AbortSignal.timeout(15000),
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams({
          client_id: getOAuthConfig("google").clientId,
          client_secret: getOAuthConfig("google").clientSecret,
          grant_type: "authorization_code",
          code,
          redirect_uri: getOAuthConfig("google").redirectUri
        })
      });

      const tokens = await tokenResponse.json();

      if (!tokenResponse.ok || tokens.error || !tokens.access_token) {
        console.error("Google token error:", tokenResponse.status, tokens.error || "missing_access_token");
        return res.redirect(`${baseUrl}/login?error=oauth_token_failed`);
      }

      // Получаем данные пользователя Google
      const userResponse = await fetch(GOOGLE_USER_URL, {
        signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: `Bearer ${tokens.access_token}`
        }
      });

      const googleUser = await userResponse.json();

      if (!userResponse.ok || !googleUser.id) {
        console.error("Google user fetch failed:", userResponse.status);
        return res.redirect(`${baseUrl}/login?error=oauth_user_failed`);
      }

      // Ищем существующего пользователя по Google ID
      let user = await prisma.user.findUnique({
        where: { googleId: googleUser.id }
      });

      // Если не нашли по Google ID, ищем по email
      if (!user && googleUser.email && googleUser.verified_email !== true) {
        return res.redirect(`${baseUrl}/login?error=oauth_email_unverified`);
      }
      if (!user && googleUser.email) {
        const existingByEmail = await prisma.user.findUnique({
          where: { email: googleUser.email.toLowerCase() }
        });

        if (existingByEmail) {
          if (existingByEmail.googleId && existingByEmail.googleId !== googleUser.id) {
            return res.redirect(`${baseUrl}/login?error=oauth_account_conflict`);
          }
          // Привязываем Google к существующему аккаунту
          user = await prisma.user.update({
            where: { id: existingByEmail.id },
            data: { 
              googleId: googleUser.id,
              emailVerifiedAt: existingByEmail.emailVerifiedAt || new Date(),
              // Обновляем аватар если его нет
              avatarUrl: existingByEmail.avatarUrl || googleUser.picture
            }
          });
        }
      }

      // Создаём нового пользователя если не нашли
      if (!user) {
        const email = googleUser.email?.toLowerCase();
        
        if (!email) {
          return res.redirect(`${baseUrl}/login?error=oauth_no_email`);
        }

        // Генерируем никнейм и уникальный тег
        const nickname = sanitizeNickname(googleUser.name || googleUser.given_name || email.split("@")[0]);
        const tag = await generateUniqueTag(prisma, nickname);

        user = await prisma.user.create({
          data: {
            email,
            googleId: googleUser.id,
            nickname,
            tag,
            avatarUrl: googleUser.picture || null,
            emailVerifiedAt: googleUser.verified_email ? new Date() : null,
            loginStreak: 1,
            lastLoginDate: new Date()
          }
        });
      }

      // Обновляем loginStreak
      await updateLoginStreak(prisma, user);

      // Создаём сессию
      const security = await prisma.userSecurity?.findUnique({ where: { userId: user.id } });
      if (security?.totpEnabled) { beginChallenge(res, user.id, security.version); return res.redirect(`${baseUrl}/login?mfa=1`); }
      await establishSession(req, user.id);
      res.redirect(baseUrl);
    } catch (error) {
      console.error("Google OAuth error:", error);
      res.redirect(`${baseUrl}/login?error=oauth_failed`);
    }
  });

  return router;
}

// ═══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Получить URL аватара Discord
 */
function getDiscordAvatarUrl(discordUser) {
  if (discordUser.avatar) {
    const ext = discordUser.avatar.startsWith("a_") ? "gif" : "png";
    return `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.${ext}?size=256`;
  }
  // Дефолтный аватар Discord
  const defaultIndex = (BigInt(discordUser.id) >> 22n) % 6n;
  return `https://cdn.discordapp.com/embed/avatars/${defaultIndex}.png`;
}

/**
 * Санитизация никнейма (только допустимые символы)
 */
function sanitizeNickname(name) {
  if (!name) return "user";
  // Оставляем буквы (включая кириллицу), цифры, _, -
  return name
    .replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]/g, "")
    .slice(0, 30) || "user";
}

/**
 * Убедиться что никнейм уникален (добавляем числа если занят)
 */
async function ensureUniqueNickname(prisma, baseNickname) {
  let nickname = baseNickname;
  let counter = 1;
  
  while (true) {
    const existing = await prisma.user.findUnique({
      where: { nickname }
    });
    
    if (!existing) {
      return nickname;
    }
    
    nickname = `${baseNickname}${counter}`;
    counter++;
    
    // Защита от бесконечного цикла
    if (counter > 1000) {
      nickname = `${baseNickname}_${Date.now()}`;
      break;
    }
  }
  
  return nickname;
}

module.exports = { createOAuthRouter };
