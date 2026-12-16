BEGIN;

ALTER TABLE "MemoTypeRequiredApprover"
  ALTER COLUMN "approverId" DROP NOT NULL,
  ADD CONSTRAINT "MemoTypeRequiredApprover_target_check"
    CHECK (("stepType" = 'BRANCH_GM') = ("approverId" IS NULL));

CREATE UNIQUE INDEX "MemoTypeRequiredApprover_one_branch_gm"
  ON "MemoTypeRequiredApprover" ("memoTypeId") WHERE "stepType" = 'BRANCH_GM';

COMMIT;
