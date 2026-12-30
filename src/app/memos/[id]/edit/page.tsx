import { memoTypeAccess, managedMemoWhere } from '@/lib/edocuments/memo-access';
import { getTranslation } from '@/i18n/server';
import { canChangeMemoDepartment, memoFormDepartments, optionalMemoBranch, selectsMemoBranch } from '@/lib/edocuments/memo-form-scope';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { MemoForm } from '../../MemoForm';
import { FileText } from 'lucide-react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getAttachmentLimits } from '@/lib/memo-attachments';

export default async function EditMemoPage({ params }: { params: Promise<{ id: string }> }) {
  const tr = await getTranslation();
  const session = await getSession();
  if (!session) {
    redirect('/login');
  }

  const currentUser = await prisma.user.findUnique({
    where: { id: session.id as string },
    include: { department: true }
  });

  if (!currentUser?.isActive) {
    redirect('/login');
  }

  const { id } = await params;
  
  const [memo, departments, memoTypes, approvers, attachmentLimits, branchDepartments] = await Promise.all([
    prisma.memo.findUnique({
      where: { id, AND: managedMemoWhere(currentUser) },
      include: {
        memoType: { select: { accessRestricted: true } },
        signatures: {
          orderBy: { sortOrder: 'asc' }
        },
        attachments: { orderBy: { createdAt: 'asc' } },
      }
    }),
    prisma.department.findMany({
      where: { isActive: true },
      include: { branch: { select: { generalManagerId: true } } },
      orderBy: { name: 'asc' }
    }),
    prisma.memoType.findMany({
      where: { isActive: true, ...memoTypeAccess(currentUser) }, orderBy: { name: 'asc' },
      select: { id: true, name: true, code: true, branchId: true, departmentId: true },
    }),
    prisma.user.findMany({
      where: { isActive: true, isApprover: true },
      orderBy: [{ fullName: 'asc' }, { username: 'asc' }],
      select: { id: true, username: true, fullName: true, position: true, branchId: true, isAllBranches: true, branch: { select: { name: true, code: true } } },
    }),
    getAttachmentLimits(prisma),
    prisma.branchDepartment.findMany({
      where: { isActive: true, branch: { isActive: true } },
      select: {
        departmentId: true, branchId: true, hodId: true, skipApprovalHead: true,
        branch: { select: { generalManagerId: true, name: true, code: true } },
      },
    }),
  ]);

  if (!memo || memo.deletedAt !== null) {
    notFound();
  }

  const isAdmin = currentUser.role === 'ADMIN';

  // Regular user can only edit memos from their own department
  if (!isAdmin && currentUser.departmentId !== memo.departmentId) {
    notFound();
  }

  return (
    <div className="p-4 md:p-8 max-w-[1700px] mx-auto w-full">
      <div className="flex flex-wrap gap-3 justify-between items-center mb-8">
        <h1 className="text-3xl font-bold flex items-center gap-3">
          <FileText className="text-blue-600" /> {tr("แก้ไข Memo")} {memo.documentNo ? `(${memo.documentNo})` : ''}
        </h1>
        <div className="flex gap-4">
          <Link href={`/memos/${id}`} className="text-blue-600 hover:underline font-medium">
            {tr("ดู Memo")}
          </Link>
          <Link href="/memos" className="text-gray-600 hover:underline font-medium">
            {tr("กลับไปหน้ารายการ")}
          </Link>
        </div>
      </div>
      
      <MemoForm 
        departments={memoFormDepartments(departments, branchDepartments, {
          creatorId: memo.createdById ?? currentUser.id,
          branchId: memo.branchId ?? (selectsMemoBranch(currentUser) ? null : currentUser.branchId),
          allBranches: isAdmin || currentUser.isAllBranches,
        })}
        initialData={memo} 
        isEdit={true} 
        userDepartmentId={currentUser.departmentId}
        isAdmin={canChangeMemoDepartment(currentUser)}
        selectBranch={selectsMemoBranch(currentUser)}
        optionalBranch={optionalMemoBranch(currentUser)}
        memoTypes={memoTypes}
        currentUser={{ id: currentUser.id, username: currentUser.username, fullName: currentUser.fullName, position: currentUser.position, branchId: currentUser.branchId }}
        approvers={approvers}
        attachmentLimits={attachmentLimits}
      />
    </div>
  );
}
