import { getTranslation } from '@/i18n/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Building2, CheckCircle2, Clock3, FileType2, Filter, Inbox, Network, RotateCcw } from 'lucide-react';
import { getSession } from '@/lib/auth';
import prisma from '@/lib/prisma';

const views = [
  { key: 'pending', label: 'รอฉันอนุมัติ', icon: Clock3 },
  { key: 'history', label: 'ดำเนินการแล้ว', icon: CheckCircle2 },
  { key: 'all', label: 'ทั้งหมด', icon: Inbox },
];

export default async function ApprovalInboxPage({ searchParams }: { searchParams: Promise<{ view?: string; branchId?: string; departmentId?: string; memoTypeId?: string }> }) {
  const tr = await getTranslation();
  function formatBangkok(value: Date) {
    return new Intl.DateTimeFormat(tr.locale, {
      dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
    }).format(value);
  }

  const session = await getSession();
  if (!session?.id) redirect('/login');
  const currentUser = await prisma.user.findUnique({
    where: { id: String(session.id) },
    select: { isActive: true, isApprover: true, isReviewer: true, branchId: true, approvalBranchIds: true, isAllBranches: true },
  });
  if (!currentUser?.isActive || (!currentUser.isApprover && !currentUser.isReviewer)) redirect('/memos');
  const requested = await searchParams;
  const memoTypes = await prisma.memoType.findMany({
    where: { OR: [
      { filterPermissions: { some: { userId: String(session.id) } } },
      { memos: { some: { approvalRounds: { some: { steps: { some: { approverId: String(session.id) } } } } } } },
    ] },
    select: { id: true, name: true }, orderBy: { name: 'asc' },
  });
  const memoTypeId = requested.memoTypeId && memoTypes.some((type) => type.id === requested.memoTypeId) ? requested.memoTypeId : '';
  const view = ['pending', 'history', 'all'].includes(requested.view ?? '') ? requested.view! : 'pending';
  const status = view === 'pending' ? 'PENDING' : view === 'history' ? { in: ['APPROVED', 'REVISION_REQUESTED'] } : undefined;

  const scopeRows = await prisma.memoApprovalStep.findMany({
    where: { approverId: String(session.id) },
    select: { round: { select: { memo: { select: {
      departmentId: true,
      branchId: true,
      department: { select: { id: true, name: true } },
    } } } } },
  });
  const branchIds = [...currentUser.approvalBranchIds, ...(currentUser.branchId ? [currentUser.branchId] : [])];
  const permittedBranches = await prisma.branch.findMany({
    where: { isActive: true, ...(currentUser.isAllBranches ? {} : { id: { in: branchIds } }) },
    select: { id: true, name: true, code: true },
  });
  const branchMap = new Map(permittedBranches.map((branch) => [branch.id, branch]));
  const departmentMap = new Map<string, { id: string; name: string; branchId: string | null }>();
  scopeRows.forEach(({ round }) => {
    const department = round.memo.department;
    const memoBranchId = round.memo.branchId;
    departmentMap.set(`${memoBranchId ?? 'none'}:${department.id}`, { id: department.id, name: department.name, branchId: memoBranchId });
  });
  const branches = [...branchMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'th'));
  const allDepartments = [...departmentMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'th'));
  const branchId = requested.branchId && branchMap.has(requested.branchId) ? requested.branchId : '';
  const departmentId = requested.departmentId && allDepartments.some((item) => item.id === requested.departmentId && (!branchId || item.branchId === branchId)) ? requested.departmentId : '';
  const departments = branchId ? allDepartments.filter((item) => item.branchId === branchId) : allDepartments;
  const memoScope = {
    ...(memoTypeId ? { memoTypeId } : {}),
    ...(departmentId ? { departmentId } : {}),
    ...(branchId ? { branchId } : {}),
  };

  const [steps, pendingCount] = await Promise.all([
    prisma.memoApprovalStep.findMany({
      where: { approverId: String(session.id), ...(status ? { status } : {}), ...(branchId || departmentId || memoTypeId ? { round: { memo: memoScope } } : {}) },
      include: {
        round: { include: { memo: { include: { department: true, branch: true, memoType: true } } } },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    }),
    prisma.memoApprovalStep.count({ where: { approverId: String(session.id), status: 'PENDING' } }),
  ]);

  return (
    <main className="min-h-full bg-slate-50 p-5 dark:bg-slate-950 md:p-8">
      <div className="mx-auto max-w-6xl">
        <header className="linen-heading-panel flex flex-wrap items-center justify-between gap-3 bg-gradient-to-br from-indigo-700 via-blue-700 to-slate-900 p-7 text-white">
          <div>
            <h1>{tr("กล่องงานอนุมัติ")}</h1>
            <p className="mt-1 text-sm text-blue-100">{tr("เอกสารจะแสดงในรายการรออนุมัติเมื่อถึงคิวของคุณเท่านั้น")}</p>
          </div>
          <span className="rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold">
            {tr("รอดำเนินการ")} {pendingCount} {tr("รายการ")}
          </span>
        </header>
        <nav className="mt-6 flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {views.map(({ key, label, icon: Icon }) => {
            const query = new URLSearchParams({ view: key });
            if (branchId) query.set('branchId', branchId);
            if (departmentId) query.set('departmentId', departmentId);
            if (memoTypeId) query.set('memoTypeId', memoTypeId);
            return <Link key={key} href={`/memos/approvals?${query.toString()}`} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${view === key ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}><Icon className="h-4 w-4"/>{tr(label)}{key === 'pending' && pendingCount > 0 && <span className={`${view === key ? 'bg-white/20' : 'bg-rose-100 text-rose-700'} rounded-full px-2 py-0.5 text-xs`}>{pendingCount}</span>}</Link>;
          })}
        </nav>

        <form method="GET" className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <input type="hidden" name="view" value={view}/>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div><h2 className="font-bold text-slate-800 dark:text-slate-100">{tr("ตัวกรองรายการ")}</h2><p className="text-xs text-slate-500">{tr("เลือกประเภท Memo สาขา และแผนกที่ต้องการดู")}</p></div>
            {(memoTypeId || branchId || departmentId) && <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">{tr("กำลังใช้ตัวกรอง")}</span>}
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            <label className="text-xs font-bold text-slate-500"><span className="mb-1.5 flex items-center gap-1.5"><FileType2 className="h-3.5 w-3.5"/>{tr("ประเภท Memo")}</span><select name="memoTypeId" defaultValue={memoTypeId} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"><option value="">{tr("ทุกประเภทที่มีสิทธิ์")}</option>{memoTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select></label>
            <label className="text-xs font-bold text-slate-500"><span className="mb-1.5 flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5"/>{tr("สาขา")}</span><select name="branchId" defaultValue={branchId} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"><option value="">{tr("ทุกสาขาที่มีสิทธิ์")}</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name} ({branch.code})</option>)}</select></label>
            <label className="text-xs font-bold text-slate-500"><span className="mb-1.5 flex items-center gap-1.5"><Network className="h-3.5 w-3.5"/>{tr("แผนก")}</span><select name="departmentId" defaultValue={departmentId} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"><option value="">{tr("ทุกแผนกที่มีสิทธิ์")}</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
          </div>
          <div className="mt-4 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 dark:border-slate-800 sm:flex-row sm:justify-end">
            <Link href={`/memos/approvals?view=${view}`} className="rounded-xl border border-slate-300 px-4 py-2.5 text-center text-sm font-bold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{tr("ล้างตัวกรอง")}</Link>
            <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700"><Filter className="h-4 w-4"/>{tr("ใช้ตัวกรอง")}</button>
          </div>
        </form>

        <section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {steps.map((step) => {
              const memo = step.round.memo;
              return <Link href={`/memos/${memo.id}`} key={step.id} className="grid gap-3 p-5 transition hover:bg-blue-50/50 dark:hover:bg-blue-950/20 md:grid-cols-[minmax(0,1fr)_180px_160px_auto] md:items-center"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="truncate font-bold">{memo.subject}</span><StatusBadge status={step.status}/><span className="rounded-full bg-sky-50 px-2 py-1 text-[11px] font-bold text-sky-700">{step.stepType === 'REVIEWER' ? tr("ผู้ตรวจสอบ") : tr("ผู้อนุมัติ")}</span></div><div className="mt-1 text-xs text-slate-500">{memo.documentNo ?? tr("ยังไม่ออกเลข")} · {memo.branch?.name ?? tr("ไม่ระบุสาขา")} / {memo.department.name} · {memo.memoType?.name ?? tr("ไม่ระบุประเภท")}</div></div><div className="text-sm"><span className="text-xs text-slate-400">{tr("รอบ / ลำดับ")}</span><div className="font-semibold">{tr("รอบ")} {step.round.roundNumber} {tr("· ขั้นที่")} {step.sortOrder + 1}</div></div><div className="text-sm"><span className="text-xs text-slate-400">{tr("ได้รับงาน")}</span><div>{formatBangkok(step.createdAt)}</div></div><span className="text-sm font-bold text-blue-600">{tr("เปิดเอกสาร →")}</span></Link>;
            })}
            {!steps.length && <div className="p-14 text-center"><Inbox className="mx-auto h-11 w-11 text-slate-300"/><h2 className="mt-3 font-bold">{tr("ไม่มีรายการในกล่องนี้")}</h2><p className="mt-1 text-sm text-slate-500">{tr("เมื่อมีเอกสารถึงคิวของคุณ ระบบจะแสดงที่นี่")}</p></div>}
          </div>
        </section>
      </div>
    </main>
  );
}

async function StatusBadge({ status }: { status: string }) {
  const tr = await getTranslation();
  if (status === 'PENDING') return <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-700">{tr("รอคุณอนุมัติ")}</span>;
  if (status === 'APPROVED') return <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700">{tr("อนุมัติแล้ว")}</span>;
  return <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-bold text-violet-700"><RotateCcw className="h-3 w-3"/>{tr("ส่งกลับแล้ว")}</span>;
}
