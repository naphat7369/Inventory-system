import type { Prisma } from '@prisma/client';
import { approvalCandidateSelect, type ApproverCandidate } from './chain';

// Load only the assignees for the memo's branch, using the submit transaction when available.
export async function positionUsers(
  db: Prisma.TransactionClient,
  rules: { positionId: string | null }[] | undefined,
  branchId: string | null,
) {
  const ids = rules?.flatMap(rule => rule.positionId && rule.positionId !== 'BRANCH_GM' ? [rule.positionId] : []);
  const result = new Map<string, ApproverCandidate>();
  if (branchId && ids?.length) {
    const rows = await db.workflowAssignment.findMany({
      where: { branchId, positionId: { in: ids } },
      select: { positionId: true, user: { select: { ...approvalCandidateSelect, position: true } } },
    });
    for (const row of rows) result.set(row.positionId, row.user);
  }
  return result;
}
