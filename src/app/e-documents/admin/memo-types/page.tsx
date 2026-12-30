import { getTranslation } from '@/i18n/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FileType2 } from 'lucide-react';
import { getSession } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { MemoTypesClient } from './MemoTypesClient';

export default async function MemoTypesPage() {
  const tr = await getTranslation();
  const session = await getSession();
  if (session?.role !== 'ADMIN') redirect('/');

  const [memoTypes, branches, departments, users] = await Promise.all([
    prisma.memoType.findMany({
      include: {
        branch: { select: { name: true, code: true } },
        department: { select: { name: true, code: true } },
        _count: { select: { requiredApprovers: true, filterPermissions: true, memos: true, pdfRecipients: true, accessUsers: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }),
    prisma.branch.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, code: true },
    }),
    prisma.department.findMany({ where: { isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, code: true } }),
    prisma.user.findMany({
      where: { isActive: true }, orderBy: [{ fullName: 'asc' }, { username: 'asc' }],
      select: { id: true, username: true, fullName: true, email: true, branch: { select: { code: true } }, department: { select: { code: true } } },
    }),
  ]);

  return (
    <main className="min-h-full w-full bg-slate-50 p-5 dark:bg-slate-950 md:p-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/e-documents/admin" className="text-sm font-semibold text-blue-600 hover:text-blue-700">{tr("← E‑Documents Administration")}</Link>
        <header className="linen-heading-panel bg-gradient-to-br from-blue-700 via-indigo-700 to-slate-900 text-white mt-4 p-7">
          <FileType2 className="h-9 w-9 text-blue-200" />
          <p className="mt-4 text-xs font-bold uppercase tracking-[0.2em] text-blue-200">{tr("Approval configuration")}</p>
          <h1 className="mt-1 text-3xl font-bold">{tr("ประเภท Memo และผู้อนุมัติบังคับ")}</h1>
          <p className="mt-2 max-w-2xl text-sm text-blue-100">{tr("สร้างประเภทเอกสาร กำหนดขอบเขตสาขา และจัดลำดับ Required Approvers ที่จะถูกบันทึกใน Approval Snapshot")}</p>
          <Link href="/e-documents/admin/positions" className="mt-4 inline-block rounded-lg bg-white px-4 py-2 text-sm font-bold text-blue-700">{tr('จัดการตำแหน่งตามสาขา')} →</Link>
        </header>
        <MemoTypesClient users={users} memoTypes={memoTypes} branches={branches} departments={departments} />
      </div>
    </main>
  );
}
