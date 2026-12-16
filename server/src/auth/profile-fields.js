const { sanitizeString } = require("./utils");
const DISCORD_IDENTITY_ERROR = "Discord ID связан со входом в аккаунт. Его нельзя менять в настройках контактов.";

function profileDetails(body) {
  if (body.discordId !== undefined) throw new Error(DISCORD_IDENTITY_ERROR);
  const updates = {};
  if (body.bio !== undefined) {
    if (typeof body.bio !== "string") throw new Error("Комментарий должен быть текстом.");
    const bio = body.bio.replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ").trim();
    if (bio.length > 80) throw new Error("Комментарий: максимум 80 символов.");
    if (bio.split("\n").length > 4) throw new Error("Комментарий: максимум 4 строки.");
    updates.bio = bio;
  }
  if (body.biography !== undefined) {
    if (typeof body.biography !== "string" || body.biography.trim().length > 500) throw new Error("Описание: максимум 500 символов.");
    updates.biography = sanitizeString(body.biography.trim(), 500) || null;
  }
  if (body.discordUsername !== undefined) {
    if (typeof body.discordUsername !== "string") throw new Error("Некорректное имя пользователя Discord.");
    const username = body.discordUsername.trim().replace(/^@/, "");
    if (username && !/^[a-z0-9_.]{2,32}$/i.test(username)) throw new Error("Имя Discord: 2–32 символа, буквы, цифры, точки и подчёркивания.");
    updates.discordUsername = username || null;
  }
  return updates;
}
module.exports = { profileDetails, DISCORD_IDENTITY_ERROR };
