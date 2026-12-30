BEGIN;

-- Keep restricted types closed even if the last authorized account is removed.
ALTER TABLE "MemoType" ADD COLUMN "accessRestricted" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "MemoTypeAccess" (
    "memoTypeId" TEXT NOT NULL REFERENCES "MemoType"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    PRIMARY KEY ("memoTypeId", "userId")
);
CREATE INDEX "MemoTypeAccess_userId_idx" ON "MemoTypeAccess"("userId");

COMMIT;
