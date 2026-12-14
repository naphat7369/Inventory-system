'use client';

import { useTranslation } from '@/i18n/client';
import { useTransition } from 'react';
import { updateAssetStatus } from '@/app/actions';

export function InlineStatusSelect({ id, currentStatus, role }: { id: string, currentStatus: string, role?: string }) {
  const tr = useTranslation();
  const [isPending, startTransition] = useTransition();

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newStatus = e.target.value;
    startTransition(async () => {
      await updateAssetStatus(id, newStatus);
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Available': return 'bg-green-100 text-green-700 border-green-200';
      case 'In-use': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'Borrowed': return 'bg-indigo-100 text-indigo-700 border-indigo-200';
      case 'Repairing': return 'bg-orange-100 text-orange-700 border-orange-200';
      default: return 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-slate-700';
    }
  };

  if (role !== 'ADMIN') {
    return (
      <span className={`px-3 py-1 rounded-full text-sm font-medium border ${getStatusColor(currentStatus)}`}>
        {tr(currentStatus)}
      </span>
    );
  }

  return (
    <select
      value={currentStatus}
      onChange={handleStatusChange}
      disabled={isPending}
      className={`px-3 py-1 rounded-full text-sm font-medium border appearance-none cursor-pointer outline-none text-center ${getStatusColor(currentStatus)} ${isPending ? 'opacity-50' : 'hover:brightness-95'}`}
    >
      <option value="Available" className="bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100">{tr("Available")}</option>
      <option value="In-use" className="bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100">{tr("In-use")}</option>
      <option value="Borrowed" className="bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100">{tr("Borrowed")}</option>
      <option value="Repairing" className="bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100">{tr("Repairing")}</option>
      <option value="Disposed" className="bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100">{tr("Disposed")}</option>
    </select>
  );
}
