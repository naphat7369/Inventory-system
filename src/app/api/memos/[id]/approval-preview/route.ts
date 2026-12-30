import { managedMemo } from '@/lib/edocuments/memo-access';
import { positionUsers } from '@/lib/edocuments/workflow-positions';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { buildApprovalChain, resolveSavedWorkflow, ApprovalRuleError } from '@/lib/edocuments/chain';
import { eDocumentsErrorResponse } from '@/lib/edocuments/http';
import { EDocumentsError } from '@/lib/edocuments/errors';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;
    const memo = await prisma.memo.findUnique({
      where: await managedMemo(prisma, String(session.id), id),
      include: {
        department: { include: { hod: true, branch: { include: { generalManager: true } } } },
        branch: { include: { generalManager: true } },
        memoType: { include: { requiredApprovers: { orderBy: { sortOrder: 'asc' }, include: { position: { select: { name: true } }, approver: true } } } },
        signatures: { orderBy: { sortOrder: 'asc' }, include: { approver: true } },
      },
    });
    if (!memo || memo.deletedAt) throw new EDocumentsError('MEMO_NOT_FOUND', 'ไม่พบ Memo', 404);
    if (memo.createdById !== String(session.id)) throw new EDocumentsError('FORBIDDEN', 'เฉพาะผู้สร้าง Memo เท่านั้น', 403);
    if (memo.memoType && !memo.memoType.isActive) throw new EDocumentsError('MEMO_TYPE_INACTIVE', 'Memo Type ที่เลือกถูกปิดใช้งาน');
    const branch = memo.branch ?? memo.department.branch;
    if (!branch?.isActive) throw new EDocumentsError('BRANCH_REQUIRED', 'แผนกยังไม่ได้กำหนดสาขาที่เปิดใช้งาน');
    const branchDepartment = await prisma.branchDepartment.findUnique({
      where: { branchId_departmentId: { branchId: branch.id, departmentId: memo.departmentId } },
      include: { hod: true },
    });
    if (!branchDepartment?.isActive) throw new EDocumentsError('DEPARTMENT_WRONG_BRANCH', 'แผนกนี้ไม่ได้เปิดใช้งานในสาขาของ Memo');
    if (memo.memoType?.departmentId && memo.memoType.departmentId !== memo.departmentId) {
      throw new EDocumentsError('MEMO_TYPE_WRONG_DEPARTMENT', 'ประเภท Memo นี้ใช้กับแผนกที่เลือกไม่ได้');
    }
    if (memo.memoType?.branchId && memo.memoType.branchId !== branch.id) {
      throw new EDocumentsError('MEMO_TYPE_WRONG_BRANCH', 'Memo Type นี้ไม่สามารถใช้กับสาขาของผู้สร้างได้');
    }
    const unresolvedManualSigner = memo.signatures.find((signature) =>
      signature.role !== 'นำเสนอโดย' && Boolean(signature.name?.trim()) && !signature.approver,
    );
    if (unresolvedManualSigner) {
      throw new EDocumentsError(
        'MANUAL_APPROVER_REQUIRED',
        `กรุณาเลือกผู้อนุมัติ “${unresolvedManualSigner.name}” จาก Dropdown ใหม่ก่อนส่งอนุมัติ`,
      );
    }
    try {
      const { required, manual } = resolveSavedWorkflow({
        rules: memo.memoType?.requiredApprovers ?? [], gm: branch.generalManager,
        hod: branchDepartment.hod, skipApprovalHead: branchDepartment.skipApprovalHead,
        holders: await positionUsers(prisma, memo.memoType?.requiredApprovers, branch.id),
        branchId: branch.id, creatorId: String(session.id), signatures: memo.signatures,
      });
      const chain = buildApprovalChain({
        creatorId: String(session.id), branchId: branch.id,
        skipApprovalHead: branchDepartment.skipApprovalHead,
        hod: branchDepartment.hod,
        gmFallback: branch.generalManager,
        userAdded: manual,
        required,
      });
      return NextResponse.json({
        memoType: memo.memoType
          ? { id: memo.memoType.id, name: memo.memoType.name, code: memo.memoType.code }
          : { id: '', name: 'กำหนดผู้อนุมัติเอง', code: 'MANUAL' },
        branch: { id: branch.id, name: branch.name, code: branch.code }, chain,
      });
    } catch (error) {
      if (error instanceof ApprovalRuleError) throw new EDocumentsError(error.code, error.message);
      throw error;
    }
  } catch (error) {
    return eDocumentsErrorResponse(error);
  }
}
