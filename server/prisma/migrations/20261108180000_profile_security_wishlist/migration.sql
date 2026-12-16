CREATE TABLE "UserSecurity" (
 "userId" TEXT NOT NULL PRIMARY KEY, "totpSecret" TEXT, "totpEnabled" BOOLEAN NOT NULL DEFAULT false,
 "pendingSecret" TEXT, "pendingExpiresAt" DATETIME, "lastTotpStep" INTEGER NOT NULL DEFAULT -1,
 "recoveryHashes" TEXT NOT NULL DEFAULT '[]', "version" INTEGER NOT NULL DEFAULT 0,
 "failedAttempts" INTEGER NOT NULL DEFAULT 0, "lockedUntil" DATETIME,
 "pendingEmail" TEXT, "emailTokenHash" TEXT, "emailExpiresAt" DATETIME,
 CONSTRAINT "UserSecurity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "UserSecurity_emailTokenHash_key" ON "UserSecurity"("emailTokenHash");
CREATE TABLE "UserCosmeticWishlist" (
 "id" TEXT NOT NULL PRIMARY KEY, "userId" TEXT NOT NULL, "itemType" TEXT NOT NULL, "itemId" TEXT NOT NULL,
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "UserCosmeticWishlist_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "UserCosmeticWishlist_userId_itemType_itemId_key" ON "UserCosmeticWishlist"("userId", "itemType", "itemId");
