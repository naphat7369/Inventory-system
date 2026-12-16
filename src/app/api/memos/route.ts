import { positionUsers } from '@/lib/edocuments/workflow-positions';
import { validateMemoBranchChoice } from '@/lib/edocuments/memo-form-scope';
import { NextResponse } from 'next/server';
import { PrismaClient, Prisma } from '@prisma/client';
import { getSession } from '@/lib/auth';
import { DEFAULT_S_HOTEL_LOGO_URL } from '@/lib/constants';
import { validateRequiredMemoSignatures } from '@/lib/memo-signature-rules';
import { approvalCandidateSelect, ApprovalRuleError, resolveApprovalBranchId, resolveMemoTypeSteps } from '@/lib/edocuments/chain';

const prisma = new PrismaClient();

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const departmentId = searchParams.get('departmentId') || '';
    const status = searchParams.get('status') || '';
    
    // Pagination
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '10');
    const skip = (page - 1) * limit;

    const currentUser = await prisma.user.findUnique({
      where: { id: session.id as string }
    });

    if (!currentUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const where: Prisma.MemoWhereInput = {
      deletedAt: null
    };
    
    if (currentUser.role !== 'ADMIN') {
      if (!currentUser.departmentId) {
        where.departmentId = 'unauthorized-no-dept';
      } else {
        where.departmentId = currentUser.departmentId;
      }
    } else if (departmentId) {
      where.departmentId = departmentId;
    }
    
    if (status) {
      where.status = status;
    }
    
    if (search) {
      where.OR = [
        { documentNo: { contains: search } },
        { subject: { contains: search } },
        { recipient: { contains: search } },
        { sender: { contains: search } },
      ];
    }

    const [memos, total] = await Promise.all([
      prisma.memo.findMany({
        where,
        include: {
          department: {
            select: { name: true, code: true }
          }
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.memo.count({ where })
    ]);

    return NextResponse.json({
      data: memos,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Error fetching memos:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: session.id as string },
      include: { department: true }
    });

    if (!currentUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const data = await request.json();
    const { 
      departmentId, documentDate, recipient,
      subject, reference, carbonCopy, content, signatures,
      subHeader, remark, memoTypeId
    } = data;

    if (!documentDate || !recipient || !subject || !content) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }
    // Role-based Department enforcement
    let finalDepartmentId: string;
    if (currentUser.role !== 'ADMIN') {
      if (!currentUser.departmentId) {
        return NextResponse.json({ 
          error: 'บัญชีของคุณยังไม่ได้กำหนดแผนก กรุณาติดต่อผู้ดูแลระบบ' 
        }, { status: 403 });
      }
      if (departmentId && departmentId !== currentUser.departmentId) {
        return NextResponse.json({ 
          error: 'Cannot create memo for another department' 
        }, { status: 403 });
      }
      finalDepartmentId = currentUser.departmentId;
    } else {
      if (!departmentId) {
        return NextResponse.json({ error: 'Department is required' }, { status: 400 });
      }
      finalDepartmentId = departmentId;
    }

    const scopeError = validateMemoBranchChoice(currentUser, finalDepartmentId, data.branchId);
    if (scopeError) return NextResponse.json({ error: scopeError }, { status: 403 });
    const department = await prisma.department.findUnique({
      where: { id: finalDepartmentId },
      include: { branch: { select: { generalManagerId: true } } },
    });

    if (!department || !department.isActive) {
      return NextResponse.json({ error: 'Department not found or inactive' }, { status: 400 });
    }

    let finalBranchId: string | null = data.branchId ?? currentUser.branchId ?? department.branchId ?? null;
    const selectedMemoType = memoTypeId ? await prisma.memoType.findFirst({
      where: { id: memoTypeId, isActive: true },
      include: { requiredApprovers: { include: { position: { select: { name: true } }, approver: { select: approvalCandidateSelect } } } },
    }) : null;
    if (memoTypeId) {
      finalBranchId = resolveApprovalBranchId({
        actorBranchId: data.branchId ?? currentUser.branchId,
        memoTypeBranchId: selectedMemoType?.branchId,
        departmentBranchId: department.branchId,
        workflowUsers: selectedMemoType?.requiredApprovers.flatMap(rule => rule.approver ? [rule.approver] : []),
      });
      if (!selectedMemoType || (selectedMemoType.branchId && selectedMemoType.branchId !== finalBranchId)) {
        return NextResponse.json({ error: 'Memo Type is inactive or unavailable for this branch' }, { status: 400 });
      }
    }
    if (selectedMemoType?.departmentId && selectedMemoType.departmentId !== finalDepartmentId) {
      return NextResponse.json({ error: 'ประเภท Memo นี้ใช้กับแผนกที่เลือกไม่ได้' }, { status: 400 });
    }
    const branchDepartment = finalBranchId ? await prisma.branchDepartment.findUnique({
      where: { branchId_departmentId: { branchId: finalBranchId, departmentId: finalDepartmentId } },
      include: { branch: { select: { generalManagerId: true, isActive: true, generalManager: { select: approvalCandidateSelect } } } },
    }) : null;
    if (data.branchId && (!branchDepartment?.isActive || !branchDepartment.branch.isActive)) {
      return NextResponse.json({ error: 'แผนกไม่อยู่ในสาขาที่เลือก' }, { status: 400 });
    }
    const configuredHodId = branchDepartment ? branchDepartment.hodId : department.hodId;
    const gmFallbackId = branchDepartment ? branchDepartment.branch.generalManagerId : department.branch?.generalManagerId;
    const headApproverId = configuredHodId === currentUser.id ? gmFallbackId : configuredHodId ?? gmFallbackId;
    const signatureRuleError = validateRequiredMemoSignatures({
      signatures: signatures ?? [],
      creatorId: currentUser.id,
      headApproverId: branchDepartment?.skipApprovalHead ? null : headApproverId,
      requiredApproverIds: resolveMemoTypeSteps(
        selectedMemoType?.requiredApprovers ?? [], branchDepartment?.branch.generalManager ?? null, finalBranchId ?? '',
        await positionUsers(prisma, selectedMemoType?.requiredApprovers, finalBranchId),
      ).filter(step => step.stepType !== 'REVIEWER').map(step => step.approver.id),
    });
    if (signatureRuleError) return NextResponse.json({ error: signatureRuleError }, { status: 400 });

    const branchBranding = finalBranchId ? await prisma.branch.findUnique({
      where: { id: finalBranchId },
      select: { logoAsset: { select: { id: true, url: true } } },
    }) : null;
    const finalLogoUrl = branchBranding?.logoAsset?.url ?? DEFAULT_S_HOTEL_LOGO_URL;
    const finalLogoAssetId = branchBranding?.logoAsset?.id ?? null;

    // SubHeader rule: Custom specified in form -> Department nameEn -> Department.name DEPARTMENT (Uppercase)
    const rawSubHeader = subHeader || department.nameEn || `${department.name} DEPARTMENT`;
    const finalSubHeader = rawSubHeader.trim().toLocaleUpperCase('en-US');

    const memo = await prisma.memo.create({
      data: {
        departmentId: finalDepartmentId,
        memoTypeId: memoTypeId || null,
        branchId: finalBranchId,
        documentDate: new Date(documentDate),
        recipient,
        sender: currentUser.fullName?.trim() || currentUser.username,
        subject,
        subHeader: finalSubHeader,
        logoUrl: finalLogoUrl,
        logoAssetId: finalLogoAssetId,
        reference: reference || null,
        carbonCopy: carbonCopy || null,
        content,
        remark: remark?.trim() || null,
        status: 'DRAFT',
        createdById: currentUser.id,
        updatedById: currentUser.id,
        signatures: {
          create: signatures?.map((sig: { approverId?: string | null; role?: string; name?: string | null; position?: string | null }, index: number) => ({
            approverId: sig.approverId || null,
            role: sig.role || '',
            name: sig.name || null,
            position: sig.position || null,
            sortOrder: index
          })) || []
        }
      },
      include: { signatures: true }
    });

    return NextResponse.json(memo, {
      headers: { 'Cache-Control': 'no-store', Connection: 'close' },
    });
  } catch (error) {
    if (error instanceof ApprovalRuleError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('Error creating memo:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
