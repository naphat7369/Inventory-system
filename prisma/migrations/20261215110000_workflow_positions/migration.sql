BEGIN;

CREATE TABLE "WorkflowPosition" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL UNIQUE
);
INSERT INTO "WorkflowPosition" ("id", "name") VALUES ('BRANCH_GM', 'GM');

CREATE TABLE "WorkflowAssignment" (
  "positionId" TEXT NOT NULL REFERENCES "WorkflowPosition"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY ("positionId", "branchId"),
  CONSTRAINT "WorkflowAssignment_gm_from_branch" CHECK ("positionId" <> 'BRANCH_GM')
);
CREATE INDEX "WorkflowAssignment_userId_idx" ON "WorkflowAssignment"("userId");
CREATE INDEX "WorkflowAssignment_branchId_idx" ON "WorkflowAssignment"("branchId");

DROP INDEX "MemoTypeRequiredApprover_one_branch_gm";
ALTER TABLE "MemoTypeRequiredApprover"
  DROP CONSTRAINT "MemoTypeRequiredApprover_target_check",
  ADD COLUMN "positionId" TEXT REFERENCES "WorkflowPosition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
UPDATE "MemoTypeRequiredApprover" SET "positionId" = 'BRANCH_GM', "stepType" = 'APPROVER'
  WHERE "stepType" = 'BRANCH_GM';
ALTER TABLE "MemoTypeRequiredApprover"
  ADD CONSTRAINT "MemoTypeRequiredApprover_target_check" CHECK (
    ("positionId" IS NULL) <> ("approverId" IS NULL)
  );
CREATE UNIQUE INDEX "MemoTypeRequiredApprover_memoTypeId_positionId_key"
  ON "MemoTypeRequiredApprover" ("memoTypeId", "positionId");

COMMIT;
