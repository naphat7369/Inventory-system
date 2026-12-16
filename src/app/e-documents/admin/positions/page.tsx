import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getSession } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { getTranslation } from '@/i18n/server';
import { PositionEditor } from './PositionEditor';

export default async function PositionsPage() {
  const session = await getSession();
  if (session?.role !== 'ADMIN') redirect('/');
  const tr = await getTranslation();
  const [positions, branches, users] = await Promise.all([
    prisma.workflowPosition.findMany({ include: { assignments: true }, orderBy: { name: 'asc' } }),
    prisma.branch.findMany({
      where: { isActive: true }, orderBy: { code: 'asc' },
      select: { id: true, name: true, code: true, generalManagerId: true },
    }),
    prisma.user.findMany({
      where: { isActive: true, OR: [{ isApprover: true }, { isReviewer: true }] },
      orderBy: [{ fullName: 'asc' }, { username: 'asc' }],
      select: { id: true, username: true, fullName: true, isReviewer: true, isApprover: true,
        branchId: true, approvalBranchIds: true, isAllBranches: true },
    }),
  ]);
  return (
    <main className="mx-auto max-w-6xl p-5 md:p-8">
      <Link href="/e-documents/admin/memo-types" className="text-sm font-semibold text-blue-600">← Memo Types</Link>
      <header className="linen-heading-panel my-5 bg-gradient-to-br from-blue-700 to-slate-900 p-7 text-white">
        <h1 className="text-2xl font-bold">{tr('ตำแหน่งใน Workflow')}</h1>
        <p className="mt-2 text-sm text-blue-100">{tr('กำหนดผู้รับผิดชอบแต่ละตำแหน่งแยกตามสาขา ใช้ร่วมกันได้ทุกประเภท Memo')}</p>
      </header>
      <PositionEditor positions={positions} branches={branches} users={users} />
    </main>
  );
}
