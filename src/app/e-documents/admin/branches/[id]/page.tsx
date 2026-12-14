import { getTranslation } from '@/i18n/server';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { BranchDetailClient } from './BranchDetailClient';

export default async function BranchDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const tr = await getTranslation();
  const session = await getSession(); if (session?.role !== 'ADMIN') redirect('/');
  const { id } = await params;
  const [branch, additionalBranchParticipants] = await Promise.all([
    prisma.branch.findUnique({ where: { id }, include: { logoAsset: { select: { url: true } }, departmentConfigs: { where: { isActive: true }, include: { department: true }, orderBy: { department: { name: 'asc' } } }, users: { orderBy: { username: 'asc' }, select: { id: true, username: true, fullName: true, position: true, isActive: true, isApprover: true, isReviewer: true, isAllBranches: true, departmentId: true } } } }),
    prisma.user.findMany({ where: { isActive: true, AND: [
      { OR: [{ isAllBranches: true }, { approvalBranchIds: { has: id } }] },
      { OR: [{ isApprover: true }, { isReviewer: true }] },
    ] }, orderBy: { username: 'asc' }, select: { id: true, username: true, fullName: true, position: true, isActive: true, isApprover: true, isReviewer: true, isAllBranches: true, departmentId: true } }),
  ]);
  if (!branch) notFound();
  const users = [...new Map([...branch.users, ...additionalBranchParticipants].map((user) => [user.id, user])).values()];
  const departments = branch.departmentConfigs.map((config) => ({ ...config.department, hodId: config.hodId, skipApprovalHead: config.skipApprovalHead }));
  return <main className="p-5 md:p-8 w-full bg-slate-50 dark:bg-slate-950 min-h-full"><div className="max-w-6xl mx-auto"><Link href="/e-documents/admin/branches" className="text-sm text-blue-600">{tr("← รายการสาขา")}</Link><div className="mt-3"><h1 className="text-3xl font-bold">{branch.name}</h1><p className="text-slate-500">{tr("รหัส")} {branch.code} {tr("· จัดการข้อมูลเฉพาะสาขานี้")}</p></div><BranchDetailClient branch={{ id: branch.id, name: branch.name, code: branch.code, generalManagerId: branch.generalManagerId, users, departments, logoUrl: branch.logoAsset?.url ?? null }}/></div></main>;
}
