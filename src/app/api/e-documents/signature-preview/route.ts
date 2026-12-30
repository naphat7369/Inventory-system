import { memoTypeAccess } from '@/lib/edocuments/memo-access';
import { positionUsers } from '@/lib/edocuments/workflow-positions';
import { optionalMemoBranch, validateMemoBranchChoice } from '@/lib/edocuments/memo-form-scope';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { ApprovalRuleError, buildApprovalChain, resolveMemoTypeSteps, resolveApprovalBranchId } from '@/lib/edocuments/chain';
import { EDocumentsError } from '@/lib/edocuments/errors';
import { eDocumentsErrorResponse } from '@/lib/edocuments/http';

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const url = new URL(request.url);
    const departmentId = url.searchParams.get('departmentId');
    const memoTypeId = url.searchParams.get('memoTypeId');
    if (!departmentId || !memoTypeId) throw new EDocumentsError('REQUIRED_FIELDS', 'กรุณาเลือก Department และ Memo Type');

    const creator = await prisma.user.findUnique({ where: { id: String(session.id) } });
    if (!creator?.isActive) throw new EDocumentsError('USER_NOT_FOUND', 'ไม่พบผู้ใช้งานที่เปิดใช้งาน', 404);
    const [department, memoType] = await Promise.all([
      prisma.department.findFirst({
        where: { id: departmentId, isActive: true },
        include: { hod: true, branch: { include: { generalManager: true } } },
      }),
      prisma.memoType.findFirst({
        where: { id: memoTypeId, isActive: true, ...memoTypeAccess(creator) },
        include: { requiredApprovers: { orderBy: { sortOrder: 'asc' }, include: { position: { select: { name: true } }, approver: true } } },
      }),
    ]);
    if (!department) throw new EDocumentsError('DEPARTMENT_NOT_FOUND', 'ไม่พบ Department ที่เปิดใช้งาน', 404);
    const requestedBranchId = url.searchParams.get('branchId');
    const scopeError = validateMemoBranchChoice(creator, departmentId, requestedBranchId);
    if (scopeError) throw new EDocumentsError('INVALID_MEMO_SCOPE', scopeError, 403);
    const branchId = resolveApprovalBranchId({
      actorBranchId: requestedBranchId ?? creator.branchId,
      memoTypeBranchId: memoType?.branchId,
      departmentBranchId: department.branchId,
      workflowUsers: memoType?.requiredApprovers.flatMap(rule => rule.approver ? [rule.approver] : []),
    });
    if (!branchId) throw new EDocumentsError('BRANCH_REQUIRED', optionalMemoBranch(creator)
      ? 'กรุณาเลือกสาขาที่ต้องการสร้าง Memo' : 'กรุณากำหนด Branch ให้ผู้ใช้งานหรือ Memo Type');
    const branchDepartment = await prisma.branchDepartment.findUnique({
      where: { branchId_departmentId: { branchId, departmentId } },
      include: { hod: true, branch: { include: { generalManager: true } } },
    });
    if (!branchDepartment?.isActive || !branchDepartment.branch.isActive) throw new EDocumentsError('BRANCH_REQUIRED', 'Department ไม่ได้เปิดใช้งานใน Branch นี้');
    if (memoType?.departmentId && memoType.departmentId !== departmentId) {
      throw new EDocumentsError('MEMO_TYPE_WRONG_DEPARTMENT', 'ประเภท Memo นี้ใช้กับแผนกที่เลือกไม่ได้');
    }
    if (!memoType || (memoType.branchId && memoType.branchId !== branchId)) {
      throw new EDocumentsError('MEMO_TYPE_WRONG_BRANCH', 'Memo Type นี้ไม่สามารถใช้กับ Branch ของ Department ที่เลือกได้');
    }

    try {
      const chain = branchDepartment.skipApprovalHead && memoType.requiredApprovers.length === 0 ? [] : buildApprovalChain({
        creatorId: creator.id,
        branchId,
        skipApprovalHead: branchDepartment.skipApprovalHead,
        hod: branchDepartment.hod,
        gmFallback: branchDepartment.branch.generalManager,
        required: resolveMemoTypeSteps(memoType.requiredApprovers, branchDepartment.branch.generalManager, branchId,
          await positionUsers(prisma, memoType.requiredApprovers, branchId)),
      });
      const approvalSignatures = chain
        .filter((step) => step.status !== 'SKIPPED_SELF' && step.stepType !== 'REVIEWER')
        .map((step) => ({
          role: step.source === 'HOD' || step.source === 'GM_FALLBACK' ? 'พิจารณาโดย' : 'อนุมัติโดย',
          name: step.approverName,
          position: step.approverPosition,
          approverId: step.approverId,
          source: step.source,
          sources: step.sources,
        }));
      return NextResponse.json({
        memoType: { id: memoType.id, name: memoType.name, code: memoType.code },
        branch: { id: branchDepartment.branch.id, name: branchDepartment.branch.name, code: branchDepartment.branch.code },
        chain,
        signatures: [
          {
            role: 'นำเสนอโดย',
            approverId: creator.id,
            name: creator.fullName?.trim() || creator.username,
            position: creator.position,
            source: 'CREATOR',
          },
          ...approvalSignatures,
        ].map((signature, sortOrder) => ({ ...signature, sortOrder })),
      });
    } catch (error) {
      if (error instanceof ApprovalRuleError) throw new EDocumentsError(error.code, error.message);
      throw error;
    }
  } catch (error) {
    return eDocumentsErrorResponse(error);
  }
}
