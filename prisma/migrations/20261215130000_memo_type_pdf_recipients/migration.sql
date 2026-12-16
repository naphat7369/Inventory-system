CREATE TABLE "MemoTypePdfRecipient" (
  "memoTypeId" TEXT NOT NULL REFERENCES "MemoType"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY ("memoTypeId", "userId")
);
CREATE INDEX "MemoTypePdfRecipient_userId_idx" ON "MemoTypePdfRecipient"("userId");
