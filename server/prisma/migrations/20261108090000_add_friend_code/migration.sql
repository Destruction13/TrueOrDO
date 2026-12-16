ALTER TABLE "User" ADD COLUMN "friendCode" TEXT;
CREATE UNIQUE INDEX "User_friendCode_key" ON "User"("friendCode");
