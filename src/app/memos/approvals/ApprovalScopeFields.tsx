'use client';

import { useState } from 'react';
import { Building2, Network } from 'lucide-react';
import { useTranslation } from '@/i18n/client';
import { inboxDepartments, type InboxBranch } from '@/lib/edocuments/inbox-filters';

type Props = {
  branches: InboxBranch[];
  initialBranchId: string;
  initialDepartmentId: string;
};

const selectClass = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

export function ApprovalScopeFields({ branches, initialBranchId, initialDepartmentId }: Props) {
  const tr = useTranslation();
  const [branchId, setBranchId] = useState(initialBranchId);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId);
  const departments = inboxDepartments(branches, branchId, tr.locale);

  function changeBranch(nextId: string) {
    setBranchId(nextId);
    if (departmentId && !inboxDepartments(branches, nextId, tr.locale).some(d => d.id === departmentId)) {
      setDepartmentId('');
    }
  }

  return (
    <>
      <label className="text-xs font-bold text-slate-500">
        <span className="mb-1.5 flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5"/>{tr('สาขา')}</span>
        <select name="branchId" value={branchId} onChange={e => changeBranch(e.target.value)} className={selectClass}>
          <option value="">{tr('ทุกสาขาที่มีสิทธิ์')}</option>
          {branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name} ({branch.code})</option>)}
        </select>
      </label>
      <label className="text-xs font-bold text-slate-500">
        <span className="mb-1.5 flex items-center gap-1.5"><Network className="h-3.5 w-3.5"/>{tr('แผนก')}</span>
        <select name="departmentId" value={departmentId} onChange={e => setDepartmentId(e.target.value)} className={selectClass}>
          <option value="">{tr('ทุกแผนกที่มีสิทธิ์')}</option>
          {departments.map(dept => <option key={dept.id} value={dept.id}>{dept.name}</option>)}
        </select>
      </label>
    </>
  );
}
