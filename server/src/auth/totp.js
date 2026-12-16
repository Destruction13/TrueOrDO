const crypto = require("node:crypto");
const { hashToken } = require("./utils");
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32(bytes) {
  let bits = 0,
    value = 0,
    output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}
function decode32(text) {
  let bits = 0,
    value = 0;
  const bytes = [];
  for (const char of text) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) throw new Error("Invalid secret");
    value = (value << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}
function codeAt(secret, step, digits = 6) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = crypto
    .createHmac("sha1", decode32(secret))
    .update(counter)
    .digest();
  return String(
    (digest.readUInt32BE(digest[19] & 15) & 0x7fffffff) % 10 ** digits,
  ).padStart(digits, "0");
}
function matchStep(secret, code, now = Date.now(), lastStep = -1) {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return null;
  const current = Math.floor(now / 30000);
  for (const step of [current, current - 1, current + 1]) {
    if (
      step > lastStep &&
      crypto.timingSafeEqual(
        Buffer.from(codeAt(secret, step)),
        Buffer.from(code),
      )
    )
      return step;
  }
  return null;
}
function encryptionKey() {
  const key = process.env.SECURITY_ENCRYPTION_KEY || process.env.SESSION_SECRET;
  if (!key || key.length < 16)
    throw new Error(
      "Configure SECURITY_ENCRYPTION_KEY or a strong SESSION_SECRET",
    );
  return crypto.createHash("sha256").update(key).digest();
}
function seal(value) {
  const iv = crypto.randomBytes(12),
    cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([
    cipher.update(JSON.stringify(value)),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}
function unseal(value) {
  const bytes = Buffer.from(value, "base64url"),
    decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      encryptionKey(),
      bytes.subarray(0, 12),
    );
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([
      decipher.update(bytes.subarray(28)),
      decipher.final(),
    ]).toString(),
  );
}
const recoveryHash = (code) =>
  hashToken(String(code).replace(/[\s-]/g, "").toUpperCase());
function recoveryCodes() {
  return Array.from({ length: 10 }, () =>
    crypto
      .randomBytes(8)
      .toString("hex")
      .toUpperCase()
      .match(/.{4}/g)
      .join("-"),
  );
}
const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/api/auth",
  maxAge: 5 * 60000,
});
function beginChallenge(res, userId, version) {
  res.cookie(
    "pc-mfa",
    seal({ userId, version, expires: Date.now() + 5 * 60000 }),
    cookieOptions(),
  );
}
function readChallenge(req) {
  try {
    const data = unseal(req.cookies?.["pc-mfa"] || "");
    return data.expires > Date.now() ? data : null;
  } catch {
    return null;
  }
}
async function consumeFactor(prisma, userId, code) {
  return prisma.$transaction(async (tx) => {
    const security = await tx.userSecurity.findUnique({ where: { userId } });
    if (!security?.totpEnabled) return true;
    if (security.lockedUntil && security.lockedUntil > new Date()) return false;
    const step = matchStep(
      unseal(security.totpSecret),
      code,
      Date.now(),
      security.lastTotpStep,
    );
    const hashes = JSON.parse(security.recoveryHashes || "[]"),
      hash = recoveryHash(code),
      recovery = hashes.includes(hash);
    if (step === null && !recovery) {
      const attempts = security.failedAttempts + 1;
      await tx.userSecurity.update({
        where: { userId },
        data: {
          failedAttempts: attempts,
          lockedUntil: attempts >= 8 ? new Date(Date.now() + 15 * 60000) : null,
        },
      });
      return false;
    }
    const result = await tx.userSecurity.updateMany({
      where: {
        userId,
        version: security.version,
        lastTotpStep: security.lastTotpStep,
        recoveryHashes: security.recoveryHashes,
      },
      data: {
        lastTotpStep: step ?? security.lastTotpStep,
        recoveryHashes: JSON.stringify(
          recovery ? hashes.filter((item) => item !== hash) : hashes,
        ),
        failedAttempts: 0,
        lockedUntil: null,
      },
    });
    return result.count === 1;
  });
}
module.exports = {
  base32,
  codeAt,
  matchStep,
  seal,
  unseal,
  recoveryHash,
  recoveryCodes,
  beginChallenge,
  readChallenge,
  cookieOptions,
  consumeFactor,
};
