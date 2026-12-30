import { getTranslation } from '@/i18n/server';
import prisma from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import Link from 'next/link';
import { Check, Clock3, FilePenLine, FileText, Plus, RotateCcw, Search, Filter } from 'lucide-react';
import { getSession } from '@/lib/auth';
import { Pagination } from '@/components/Pagination';
import { MemoRowActions } from './MemoRowActions';

const summaryStatuses = [
  { value: 'IN_REVIEW', label: 'กำลังพิจารณา', icon: Clock3 },
  { value: 'APPROVED', label: 'อนุมัติแล้ว', icon: Check },
  { value: 'REVISION_REQUESTED', label: 'ส่งกลับแก้ไข', icon: RotateCcw },
  { value: 'DRAFT', label: 'ฉบับร่าง', icon: FilePenLine },
];

const statusLabels: Record<string, string> = {
  ...Object.fromEntries(summaryStatuses.map(({ value, label }) => [value, label])),
  FINAL: 'ออกเลขแล้ว',
  SUBMITTED: 'ส่งอนุมัติแล้ว',
  CANCELLED: 'ยกเลิก',
  WITHDRAWN: 'ถอนเอกสาร',
};

async function MemoStatus({ memo }: { memo: { status: string; approvalStatus: string } }) {
  const tr = await getTranslation();
  const value = memo.status === 'CANCELLED' ? memo.status : memo.approvalStatus;
  return (
    <span className="memo-status" data-status={value}>
      {tr(statusLabels[value] ?? value)}
    </span>
  );
}

export default async function MemosPage({ searchParams }: { searchParams: Promise<{ search?: string, status?: string, departmentId?: string, memoTypeId?: string, page?: string }> }) {
  const tr = await getTranslation();
  const dateFormat = new Intl.DateTimeFormat(tr.locale, { dateStyle: 'medium', timeZone: 'Asia/Bangkok' });
  const params = await searchParams;
  const { search = '', status = '', page = '1' } = params;
  const hasDepartmentParam = params.departmentId !== undefined;
  const session = await getSession();

  const currentUser = session?.id ? await prisma.user.findUnique({
    where: { id: session.id as string }
  }) : null;

  const isAdmin = currentUser?.role === 'ADMIN';
  const userDeptId = currentUser?.departmentId;
  const departments = await prisma.department.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' }
  });
  const itDepartment = departments.find((department) => department.code.trim().toLocaleUpperCase('en-US') === 'IT');
  const departmentId = isAdmin && !hasDepartmentParam ? (itDepartment?.id ?? '') : (params.departmentId ?? '');

  // Share the same visibility rules between the list and its type options.
  const visibleMemos: Prisma.MemoWhereInput = { deletedAt: null };
  if (!isAdmin) {
    if (userDeptId && currentUser) visibleMemos.createdById = currentUser.id;
    else visibleMemos.departmentId = 'unauthorized-no-dept';
  } else if (departmentId) {
    visibleMemos.departmentId = departmentId;
  }

  const memoTypes = await prisma.memoType.findMany({
    where: { memos: { some: visibleMemos } },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  });
  const memoTypeId = memoTypes.find((type) => type.id === params.memoTypeId)?.id ?? '';
  const whereClause: Prisma.MemoWhereInput = { ...visibleMemos };
  const andConditions: Prisma.MemoWhereInput[] = [];
  if (memoTypeId) andConditions.push({ memoTypeId });
  
  if (search) {
    andConditions.push({
      OR: [
        { documentNo: { contains: search } },
        { subject: { contains: search } },
        { recipient: { contains: search } },
        { sender: { contains: search } },
      ]
    });
  }
  
  if (andConditions.length > 0) {
    whereClause.AND = andConditions;
  }

  // Counts use the same scope and search as the list, before filtering by status.
  const counts = await prisma.memo.groupBy({
    by: ['status', 'approvalStatus'],
    where: whereClause,
    _count: true,
  });
  const statusField = (value: string) =>
    ['SUBMITTED', 'IN_REVIEW', 'APPROVED', 'REVISION_REQUESTED'].includes(value) ? 'approvalStatus' : 'status';
  if (status) whereClause[statusField(status)] = status;

  function statusLink(value: string) {
    const query = new URLSearchParams();
    if (search) query.set('search', search);
    if (memoTypeId) query.set('memoTypeId', memoTypeId);
    if (isAdmin && hasDepartmentParam) query.set('departmentId', departmentId);
    if (status !== value) query.set('status', value);
    return query.size ? `/memos?${query}` : '/memos';
  }

  const PAGE_SIZE = 20;
  const currentPage = parseInt(page, 10) || 1;
  const skip = (currentPage - 1) * PAGE_SIZE;

  const countStatus = (value: string) => counts.reduce((sum, row) =>
    !value || row[statusField(value)] === value ? sum + row._count : sum, 0);
  const totalItems = countStatus(status);
  const totalPages = Math.ceil(totalItems / PAGE_SIZE);

  const memos = await prisma.memo.findMany({
    where: whereClause,
    include: {
      department: true,
      branch: { select: { code: true } },
      memoType: true,
      _count: { select: { emailDeliveries: { where: { template: { in: ['MEMO_APPROVED_OFFICIAL', 'MEMO_OFFICIAL_PDF'] }, status: 'SENT' } } } },
    },
    orderBy: { updatedAt: 'desc' },
    skip,
    take: PAGE_SIZE,
  });

  return (
    <div className="memo-list p-4 md:p-8 max-w-[1500px] mx-auto w-full">
      <div className="flex flex-wrap justify-between items-center mb-6 gap-4 w-full">
        <h1>{tr("รายการ Memo")}</h1>
        <div>
          {Boolean(session?.role) && (
            <Link 
              href="/memos/new" 
              className="flex items-center gap-2 bg-blue-600 text-white px-4 py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors"
            >
              <Plus size={20} /> {tr("สร้าง Memo")}
            </Link>
          )}
        </div>
      </div>

      <nav aria-label={tr("กรอง Memo ตามสถานะ")} className="memo-summary">
        {summaryStatuses.map(({ value, label, icon: Icon }) => (
          <Link key={value} href={statusLink(value)} aria-current={status === value ? 'true' : undefined}>
            <span data-status={value}><Icon size={19} /></span>
            <div>{tr(label)}<strong>{countStatus(value)}</strong></div>
          </Link>
        ))}
      </nav>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-700 overflow-hidden mb-6">
        <div className="flex items-center gap-3 px-5 pt-4">
          <h2 className="text-xl">{tr("รายการเอกสาร")}</h2>
          <span className="text-xs text-slate-500 dark:text-slate-300">{totalItems} {tr("รายการ")}</span>
        </div>
        <form key={status} method="GET" className="memo-filters flex flex-wrap gap-2 px-5 py-4">
          <div className="relative grow basis-60">
            <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
            <input 
              type="text" 
              name="search"
              aria-label={tr("ค้นหาเลขที่เอกสาร เรื่อง ผู้รับ หรือผู้ส่ง")}
              placeholder={tr("ค้นหาเลขที่ เรื่อง ผู้รับ หรือผู้ส่ง")}
              defaultValue={search}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100"
            />
          </div>
          <div className="relative w-full md:w-48">
            <Filter className="absolute left-3 top-2.5 text-gray-400" size={18} />
            <select 
              name="status"
              aria-label={tr("สถานะ Memo")}
              defaultValue={status}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100"
            >
              <option value="">{tr("ทุกสถานะ")}</option>
              {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{tr(label)}</option>)}
            </select>
          </div>
          <div className="relative w-full md:w-48">
            <FileText aria-hidden="true" className="pointer-events-none absolute left-3 top-2.5 text-gray-400" size={18} />
            <select
              name="memoTypeId"
              aria-label={tr("ประเภท Memo")}
              defaultValue={memoTypeId}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100"
            >
              <option value="">{tr("ทุกประเภท Memo")}</option>
              {memoTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
            </select>
          </div>
          {isAdmin && (
            <div className="relative w-full md:w-48">
              <Filter className="absolute left-3 top-2.5 text-gray-400" size={18} />
              <select 
                name="departmentId"
                aria-label={tr("แผนก")}
                defaultValue={departmentId}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100"
              >
                <option value="">{tr("ทุกแผนก")}</option>
                {departments.map(d => (
                  <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
                ))}
              </select>
            </div>
          )}
          <button type="submit" className="bg-gray-800 dark:bg-slate-800 text-white px-5 py-2 rounded-lg hover:bg-gray-900 dark:hover:bg-slate-700 transition-colors font-semibold">
            {tr("กรอง")}
          </button>
          {(search || status || memoTypeId || hasDepartmentParam) && (
            <Link href="/memos" className="w-full md:w-auto text-center text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:text-gray-300 font-medium px-2 py-2">
              {tr("ล้างตัวกรอง")}
            </Link>
          )}
        </form>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 lg:hidden">
          {memos.map((memo) => {
            const isOwner = memo.createdById === currentUser?.id;
            const canDelete = Boolean(isAdmin || isOwner) && !memo.documentNo && memo.status !== 'FINAL';
            const canSendEmail = Boolean(isAdmin || isOwner) && memo.status !== 'CANCELLED' && memo.pdfStatus === 'READY';
            return (
              <article key={memo.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-900 dark:text-slate-100">{memo.subject}</p>
                    <p className="mt-1 text-xs text-slate-500">{memo.branch && memo.branch.code + " · "}{memo.documentNo || tr("ยังไม่ออกเลขเอกสาร")}</p>
                  </div>
                  <MemoStatus memo={memo} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
                  <div><dt className="text-xs text-slate-400">{tr("วันที่")}</dt><dd className="mt-0.5 font-medium" suppressHydrationWarning>{dateFormat.format(memo.documentDate)}</dd></div>
                  <div><dt className="text-xs text-slate-400">{tr("แผนก")}</dt><dd className="mt-0.5 truncate font-medium">{memo.department.name}</dd></div>
                </dl>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-500">{tr("จัดการ")}</span>
                  <MemoRowActions
                    memoId={memo.id}
                    documentNo={memo.documentNo}
                    subject={memo.subject}
                    status={memo.status}
                    canDelete={canDelete}
                    canRequestPdf={Boolean(isAdmin || isOwner) && Boolean(memo.documentNo) && memo.status === 'FINAL' && !memo.memoTypeId}
                    pdfStatus={memo.pdfStatus}
                    canSendEmail={canSendEmail}
                    officialPdfReady={memo.pdfStatus === 'READY'}
                    emailSendCount={memo._count.emailDeliveries}
                  />
                </div>
              </article>
            );
          })}
          {memos.length === 0 && <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">{tr("ไม่พบเอกสาร")}</div>}
        </div>

        <div className="hidden w-full overflow-x-auto lg:block">
          <table className="w-full text-left">
            <thead className="bg-gray-50 dark:bg-slate-800/50 border-b border-gray-200 dark:border-slate-700">
              <tr>
                <th>{tr("เรื่อง / เลขที่ Memo")}</th>
                <th>{tr("ประเภท")}</th>
                <th>{tr("แผนก")}</th>
                <th>{tr("สถานะ")}</th>
                <th>{tr("วันที่")}</th>
                <th>{tr("จัดการ")}</th>
              </tr>
            </thead>
            <tbody>
              {memos.map(memo => {
                const isOwner = memo.createdById === currentUser?.id;
                const canDelete = Boolean(isAdmin || isOwner) && !memo.documentNo && memo.status !== 'FINAL';
                const canSendEmail = Boolean(isAdmin || isOwner) && memo.status !== 'CANCELLED' && memo.pdfStatus === 'READY';
                return (
                  <tr key={memo.id} className="border-b border-gray-100 dark:border-slate-800 last:border-0 hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                    <td>
                      <Link href={`/memos/${memo.id}`} className="flex items-center gap-3 hover:underline">
                        <FileText className="memo-file-icon" size={34} />
                        <div className="wrap-anywhere font-semibold">{memo.subject}
                          <span className="block text-xs font-normal text-slate-500 dark:text-slate-300">{memo.branch && memo.branch.code + " · "}{memo.documentNo || tr("ยังไม่ออกเลขเอกสาร")}</span>
                        </div>
                      </Link>
                    </td>
                    <td>{memo.memoType?.name || '—'}</td>
                    <td>{memo.department.name}</td>
                    <td><MemoStatus memo={memo} /></td>
                    <td className="whitespace-nowrap" suppressHydrationWarning>
                      {dateFormat.format(memo.documentDate)}
                    </td>
                    <td>
                      <MemoRowActions 
                        memoId={memo.id}
                        documentNo={memo.documentNo}
                        subject={memo.subject}
                        status={memo.status}
                        canDelete={canDelete}
                        canRequestPdf={Boolean(isAdmin || isOwner) && Boolean(memo.documentNo) && memo.status === 'FINAL' && !memo.memoTypeId}
                        pdfStatus={memo.pdfStatus}
                        canSendEmail={canSendEmail}
                        officialPdfReady={memo.pdfStatus === 'READY'}
                        emailSendCount={memo._count.emailDeliveries}
                      />
                    </td>
                  </tr>
                );
              })}
              {memos.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-500 dark:text-gray-400">{tr("ไม่พบเอกสาร")}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      
      {totalPages > 1 && (
        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 overflow-hidden mb-6">  
          <Pagination 
            currentPage={currentPage} 
            totalPages={totalPages} 
            totalItems={totalItems} 
            pageSize={PAGE_SIZE} 
          />
        </div>
      )}
    </div>
  );
}
