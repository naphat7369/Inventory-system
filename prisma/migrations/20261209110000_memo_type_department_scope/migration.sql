ALTER TABLE "MemoType" ADD COLUMN "departmentId" TEXT;
CREATE INDEX "MemoType_departmentId_isActive_idx" ON "MemoType"("departmentId", "isActive");
ALTER TABLE "MemoType" ADD CONSTRAINT "MemoType_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
