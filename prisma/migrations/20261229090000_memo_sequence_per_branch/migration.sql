BEGIN;

ALTER TABLE "MemoDocumentSequence" ADD COLUMN "branchId" TEXT
  REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
DROP INDEX "MemoDocumentSequence_departmentId_buddhistYear_key";
DROP INDEX "Memo_departmentId_buddhistYear_sequence_key";
DROP INDEX "Memo_documentNo_key";

-- Older documents without a branch follow their department, as in submitMemo.
UPDATE "Memo" m SET "branchId" = d."branchId"
FROM "Department" d
WHERE m."departmentId" = d.id AND m."branchId" IS NULL
  AND d."branchId" IS NOT NULL AND m."documentNo" IS NOT NULL;

-- Keep the old counter with the branch that owns its number. Unattributed
-- legacy counters stay separate and cannot consume another branch's numbers.
UPDATE "MemoDocumentSequence" s SET "branchId" = m."branchId"
FROM "Memo" m
WHERE m."departmentId" = s."departmentId" AND m."buddhistYear" = s."buddhistYear"
  AND m.sequence = s."lastSequence" AND m."branchId" IS NOT NULL;

CREATE UNIQUE INDEX "MemoDocumentSequence_branchId_departmentId_buddhistYear_key"
  ON "MemoDocumentSequence" ("branchId", "departmentId", "buddhistYear");
CREATE UNIQUE INDEX "Memo_branchId_departmentId_buddhistYear_sequence_key"
  ON "Memo" ("branchId", "departmentId", "buddhistYear", "sequence");
CREATE UNIQUE INDEX "Memo_branchId_documentNo_key" ON "Memo" ("branchId", "documentNo");

-- Include cancelled and deleted memos so their numbers can never be reused.
INSERT INTO "MemoDocumentSequence"
  (id, "branchId", "departmentId", "buddhistYear", "lastSequence", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, "branchId", "departmentId", "buddhistYear", MAX(sequence), NOW(), NOW()
FROM "Memo"
WHERE "branchId" IS NOT NULL AND "buddhistYear" IS NOT NULL AND sequence IS NOT NULL
GROUP BY "branchId", "departmentId", "buddhistYear"
ON CONFLICT ("branchId", "departmentId", "buddhistYear") DO UPDATE
SET "lastSequence" = GREATEST("MemoDocumentSequence"."lastSequence", EXCLUDED."lastSequence");

COMMIT;
