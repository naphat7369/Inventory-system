ALTER TABLE "BranchDepartment" ADD COLUMN "skipApprovalHead" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "MemoType" DROP COLUMN "skipApprovalHead";
