import { canReadMemo, managedMemoWhere, memoTypeAccess } from '@/lib/edocuments/memo-access';
import { positionUsers } from '@/lib/edocuments/workflow-positions';
import { selectsMemoBranch, validateMemoBranchChoice } from '@/lib/edocuments/memo-form-scope';
import { NextResponse } from 'next/server';
import { PrismaClient, Prisma } from '@prisma/client';
import { getSession } from '@/lib/auth';
import { promises as fs } from 'node:fs';
import { memoAttachmentPath } from '@/lib/memo-attachments';
import { validateRequiredMemoSignatures } from '@/lib/memo-signature-rules';
import { approvalCandidateSelect, ApprovalRuleError, resolveApprovalBranchId, resolveMemoTypeSteps } from '@/lib/edocuments/chain';

const prisma = new PrismaClient();
const uploadReadyHeaders = { 'Cache-Control': 'no-store', Connection: 'close' };

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const currentUser = await prisma.user.findUnique({ where: { id: String(session.id) } });
    if (!currentUser?.isActive) return NextResponse.json({ error: 'User not found' }, { status: 404 });
    const memo = await prisma.memo.findUnique({
      where: { id },
      include: {
        department: true,
        signatures: {
          orderBy: { sortOrder: 'asc' }
        },
        approvalRounds: { include: { steps: { select: { approverId: true } } } },
      }
    });

    if (!memo || memo.deletedAt !== null) {
      return NextResponse.json({ error: 'Memo not found' }, { status: 404 });
    }
    const participates = memo.approvalRounds.some((round) => round.steps.some((step) => step.approverId === currentUser.id));
    const canView = await canReadMemo(prisma, currentUser, id, participates);
    if (!canView) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    return NextResponse.json(memo);
  } catch (error) {
    console.error('Error fetching memo:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: session.id as string }
    });
    if (!currentUser?.isActive) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const { id } = await params;
    const data = await request.json();
    
    const existing = await prisma.memo.findUnique({
      where: { id, AND: managedMemoWhere(currentUser) },
      include: { signatures: true, memoType: { select: { accessRestricted: true } } }
    });

    if (!existing || existing.deletedAt !== null) {
      return NextResponse.json({ error: 'Memo not found' }, { status: 404 });
    }

    // Permission check for editing
    if (currentUser.role !== 'ADMIN' && existing.createdById !== currentUser.id) {
      return NextResponse.json({ error: 'Forbidden: Only the memo creator can edit this document' }, { status: 403 });
    }
    
    if (existing.status === 'CANCELLED') {
      return NextResponse.json({ error: 'Cannot edit cancelled memo' }, { status: 400 });
    }
    if (!['DRAFT', 'REVISION_REQUESTED', 'WITHDRAWN'].includes(existing.approvalStatus)) {
      return NextResponse.json({ error: 'Cannot edit a submitted or approved memo snapshot' }, { status: 409 });
    }

    // Prepare update data
    const updateData: Prisma.MemoUpdateInput = {
      updatedById: currentUser.id,
      documentDate: data.documentDate ? new Date(data.documentDate) : undefined,
      recipient: data.recipient,
      sender: existing.sender,
      subject: data.subject,
      reference: data.reference,
      carbonCopy: data.carbonCopy,
      content: data.content,
      remark: data.remark !== undefined ? (data.remark?.trim() || null) : undefined,
    };

    const effectiveDepartmentId = existing.status === 'DRAFT' && data.departmentId
      ? data.departmentId
      : existing.departmentId;
    if (data.branchId != null && existing.branchId && data.branchId !== existing.branchId) {
      return NextResponse.json({ error: 'ไม่สามารถเปลี่ยนสาขาของ Memo ที่บันทึกแล้ว' }, { status: 400 });
    }
    const requestedBranchId = data.branchId ?? (selectsMemoBranch(currentUser) ? existing.branchId : null);
    const scopeError = validateMemoBranchChoice(currentUser, effectiveDepartmentId, requestedBranchId);
    if (scopeError) return NextResponse.json({ error: scopeError }, { status: 403 });
    const effectiveMemoTypeId = data.memoTypeId === undefined ? existing.memoTypeId : data.memoTypeId;
    const [department, memoType] = await Promise.all([
      prisma.department.findUnique({
        where: { id: effectiveDepartmentId },
        include: { branch: { select: { generalManagerId: true } } },
      }),
      effectiveMemoTypeId
        ? prisma.memoType.findFirst({
            where: { id: effectiveMemoTypeId, isActive: true, ...memoTypeAccess(currentUser) },
            include: { requiredApprovers: { include: { position: { select: { name: true } }, approver: { select: approvalCandidateSelect } } } },
          })
        : Promise.resolve(null),
    ]);
    const effectiveBranchId = existing.branchId ?? resolveApprovalBranchId({
      actorBranchId: requestedBranchId ?? currentUser.branchId,
      memoTypeBranchId: memoType?.branchId,
      departmentBranchId: department?.branchId,
      workflowUsers: memoType?.requiredApprovers.flatMap(rule => rule.approver ? [rule.approver] : []),
    });
    const branchDepartment = effectiveBranchId ? await prisma.branchDepartment.findUnique({
      where: { branchId_departmentId: { branchId: effectiveBranchId, departmentId: effectiveDepartmentId } },
      include: { branch: { select: { generalManagerId: true, isActive: true, generalManager: { select: approvalCandidateSelect } } } },
    }) : null;
    if (requestedBranchId && (!department?.isActive || !branchDepartment?.isActive || !branchDepartment.branch.isActive)) {
      return NextResponse.json({ error: 'แผนกไม่อยู่ในสาขาที่เลือก' }, { status: 400 });
    }
    if (!department) {
      return NextResponse.json({ error: 'Department is not configured for an active E-Documents branch' }, { status: 400 });
    }
    if (effectiveBranchId) {
      updateData.branch = { connect: { id: effectiveBranchId } };
    }

    if (memoType?.departmentId && memoType.departmentId !== effectiveDepartmentId) {
      return NextResponse.json({ error: 'ประเภท Memo นี้ใช้กับแผนกที่เลือกไม่ได้' }, { status: 400 });
    }
    // A returned document must not expose restricted history by changing its type.
    if (existing.approvalStatus !== 'DRAFT' && existing.memoTypeId && existing.memoTypeId !== effectiveMemoTypeId
      && (existing.memoType?.accessRestricted || !effectiveMemoTypeId)) {
      return NextResponse.json({ error: 'Cannot change Memo Type after submission' }, { status: 409 });
    }
    if (data.memoTypeId) {
      if (!memoType || (memoType.branchId && memoType.branchId !== effectiveBranchId)) {
        return NextResponse.json({ error: 'Memo Type is inactive or unavailable for this branch' }, { status: 400 });
      }
      updateData.memoType = { connect: { id: memoType.id } };
    } else if (data.memoTypeId === null) {
      updateData.memoType = { disconnect: true };
    }

    // If FINAL: STRICTLY LOCK Logo, subHeader, and departmentId
    if (existing.status === 'FINAL') {
      if (data.logoUrl && data.logoUrl !== existing.logoUrl) {
        return NextResponse.json({ error: 'Cannot modify logo on finalized memo' }, { status: 400 });
      }
      if (data.subHeader && data.subHeader !== existing.subHeader) {
        return NextResponse.json({ error: 'Cannot modify subheader on finalized memo' }, { status: 400 });
      }
      if (data.departmentId && data.departmentId !== existing.departmentId) {
        return NextResponse.json({ error: 'Cannot modify department on finalized memo' }, { status: 400 });
      }
    } else if (existing.status === 'DRAFT') {
      // DRAFT mode: Admin can change department, regular user locked to own department
      if (data.departmentId) {
        if (currentUser.role !== 'ADMIN' && data.departmentId !== currentUser.departmentId) {
          return NextResponse.json({ error: 'Cannot change department to another department' }, { status: 403 });
        }
        updateData.department = { connect: { id: data.departmentId } };
      }
      if (data.subHeader !== undefined) {
        updateData.subHeader = data.subHeader.trim().toLocaleUpperCase('en-US');
      }
    }

    // Handle signatures update
    if (data.signatures) {
      const memoCreatorId = existing.createdById ?? currentUser.id;
      const configuredHodId = branchDepartment ? branchDepartment.hodId : department.hodId;
      const gmFallbackId = branchDepartment ? branchDepartment.branch.generalManagerId : department.branch?.generalManagerId;
      const headApproverId = configuredHodId === memoCreatorId ? gmFallbackId : configuredHodId ?? gmFallbackId;
      const signatureRuleError = validateRequiredMemoSignatures({
        signatures: data.signatures,
        creatorId: memoCreatorId,
        headApproverId: branchDepartment?.skipApprovalHead ? null : headApproverId,
        requiredApproverIds: resolveMemoTypeSteps(
          memoType?.requiredApprovers ?? [], branchDepartment?.branch.generalManager ?? null, effectiveBranchId ?? '',
          await positionUsers(prisma, memoType?.requiredApprovers, effectiveBranchId),
        ).filter(step => step.stepType !== 'REVIEWER').map(step => step.approver.id),
      });
      if (signatureRuleError) return NextResponse.json({ error: signatureRuleError }, { status: 400 });
      updateData.signatures = {
        deleteMany: {},
        create: data.signatures.map((sig: { approverId?: string | null; role?: string; name?: string | null; position?: string | null }, index: number) => ({
          approverId: sig.approverId || null,
          role: sig.role || '',
          name: sig.name || null,
          position: sig.position || null,
          sortOrder: index
        }))
      };
    }

    const memo = await prisma.memo.update({
      where: { id },
      data: updateData,
      include: { signatures: true }
    });

    return NextResponse.json(memo, { headers: uploadReadyHeaders });
  } catch (error) {
    if (error instanceof ApprovalRuleError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('Error updating memo:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: session.id as string }
    });
    if (!currentUser?.isActive) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const { id } = await params;
    
    const memo = await prisma.memo.findUnique({
      where: { id, AND: managedMemoWhere(currentUser) },
      include: { department: true, attachments: true }
    });

    if (!memo || memo.deletedAt !== null) {
      return NextResponse.json({ error: 'Memo not found' }, { status: 404 });
    }

    // Permission check
    if (currentUser.role !== 'ADMIN' && memo.createdById !== currentUser.id) {
      return NextResponse.json({
        error: 'Forbidden: Only the memo creator can delete this document'
      }, { status: 403 });
    }

    // Any issued document number is permanent; cancellation never makes it deletable.
    if (memo.documentNo) {
      return NextResponse.json({ 
        error: 'ไม่สามารถลบเอกสารที่ออกเลขแล้วได้'
      }, { status: 400 });
    }

    const deleteMemoAndFiles = async () => {
      await prisma.memo.delete({ where: { id: memo.id } });
      await Promise.all(memo.attachments.map((attachment) => {
        const { target } = memoAttachmentPath(memo.id, attachment.storedFileName);
        return fs.unlink(target).catch(() => undefined);
      }));
    };

    // DRAFT without documentNo -> Hard Delete
    if (memo.status === 'DRAFT' && !memo.documentNo) {
      await deleteMemoAndFiles();
      return NextResponse.json({ success: true, deletionType: 'hard' });
    }

    // CANCELLED without documentNo -> Hard Delete
    if (memo.status === 'CANCELLED' && !memo.documentNo) {
      await deleteMemoAndFiles();
      return NextResponse.json({ success: true, deletionType: 'hard' });
    }

    // Otherwise Hard Delete
    await deleteMemoAndFiles();
    return NextResponse.json({ success: true, deletionType: 'hard' });

  } catch (error) {
    console.error('Error deleting memo:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
