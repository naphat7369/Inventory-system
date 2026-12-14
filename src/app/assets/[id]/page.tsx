import { getTranslation } from '@/i18n/server';
import prisma from '@/lib/prisma';
import { notFound } from 'next/navigation';
import { Package, Pencil, Unlink, Key, ChevronLeft } from 'lucide-react';
import PrintableLabel from './PrintableLabel';
import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { unlinkAsset, deleteAsset } from '@/app/actions';
import { RepairActionModal } from './RepairActionModal';

function maskProductKey(key: string | null): string {
  if (!key) return '-';
  const cleanKey = key.trim();
  if (cleanKey.length <= 4) return '••••';
  const last4 = cleanKey.slice(-4);
  return `••••-••••-${last4}`;
}

export default async function AssetDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const tr = await getTranslation();
  const { id } = await params;
  const asset = await prisma.asset.findUnique({
    where: { id },
    include: {
      category: {
        include: {
          customFields: true
        }
      },
      property: true,
      parent: {
        include: {
          category: true,
          property: true
        }
      },
      children: {
        include: {
          category: true,
          property: true
        }
      },
      repairLogs: {
        orderBy: { sentDate: 'desc' }
      },
      licenseAssignments: {
        include: {
          license: true
        },
        orderBy: { createdAt: 'desc' }
      }
    }
  });

  const session = await getSession();

  if (!asset) notFound();

  let customData = {};
  try {
    customData = asset.customData ? JSON.parse(asset.customData) : {};
  } catch (e) {}

  const hasActiveRepair = asset.repairLogs.some(log => log.status === 'IN_PROGRESS' || log.status === 'WAITING_FOR_PARTS');

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <Link href="/assets" className="flex items-center text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 mb-6 font-medium">
        <ChevronLeft size={20} /> {tr("Back to Assets")}
      </Link>
      
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Package className="text-blue-600" /> {asset.name}
          </h1>
          <p className="text-gray-500 dark:text-gray-400">{tr("ID:")} {asset.assetId} {tr("• Category:")} {asset.category.name}</p>
        </div>
        {session?.role === 'ADMIN' && (
          <div className="flex gap-4">
            <RepairActionModal assetId={asset.id} status={asset.status} existingActiveRepair={hasActiveRepair} />
            <Link 
              href={`/assets/${asset.id}/edit`} 
              className="flex items-center gap-2 bg-[#1C1C1A] dark:bg-slate-800 text-white px-4 py-2 rounded-sm font-medium hover:bg-gray-800 dark:hover:bg-slate-700 transition-colors"
            >
              <Pencil size={20} /> {tr("Edit Asset")}
            </Link>
            <form action={deleteAsset.bind(null, asset.id)}>
              <button 
                type="submit" 
                className="flex items-center gap-2 bg-white dark:bg-slate-900 text-red-600 px-4 py-2 rounded-sm font-medium hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors border border-red-200 dark:border-red-900/50 dark:text-red-400"
              >
                {tr("Delete Asset")}
              </button>
            </form>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          <div className="bg-white dark:bg-slate-900 rounded-sm shadow-sm border border-[#D4D6CF] dark:border-slate-700 overflow-hidden">
            <div className="bg-[#F8F9F5] dark:bg-slate-800 p-4 border-b border-[#D4D6CF] dark:border-slate-700">
              <h3 className="font-bold text-[#1C1C1A] dark:text-slate-100">{tr("General Information")}</h3>
            </div>
            <div className="p-6 grid grid-cols-2 gap-6">
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">{tr("Property")}</p>
                <p className="font-medium text-[#1C1C1A] dark:text-slate-200">{asset.property?.name || '-'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">{tr("Department")}</p>
                <p className="font-medium text-[#1C1C1A] dark:text-slate-200">{asset.department || '-'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">{tr("Owner Inventory")}</p>
                <p className="font-medium text-[#1C1C1A] dark:text-slate-200">{asset.owner || '-'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">{tr("Location")}</p>
                <p className="font-medium text-[#1C1C1A] dark:text-slate-200">{asset.location || '-'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">{tr("IP Address")}</p>
                <p className="font-medium text-[#1C1C1A] dark:text-slate-200">{asset.ipAddress || '-'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">{tr("OS")}</p>
                <p className="font-medium text-[#1C1C1A] dark:text-slate-200">{asset.os || '-'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">{tr("Added On")}</p>
                <p className="font-medium text-[#1C1C1A] dark:text-slate-200 font-[family-name:var(--font-jetbrains)]">{new Date(asset.createdAt).toLocaleDateString()}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">{tr("Status")}</p>
                <p className="font-medium text-[#1C1C1A] dark:text-slate-200">{tr(asset.status)}</p>
              </div>
            </div>
          </div>

          {asset.category.customFields.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-sm shadow-sm border border-[#D4D6CF] dark:border-slate-700 overflow-hidden">
              <div className="bg-[#F8F9F5] dark:bg-slate-800 p-4 border-b border-[#D4D6CF] dark:border-slate-700">
                <h3 className="font-bold text-[#1C1C1A] dark:text-slate-100">{tr("Custom Fields")}</h3>
              </div>
              <div className="p-6 grid grid-cols-2 gap-6">
                {asset.category.customFields.map((field) => (
                  <div key={field.id}>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">{field.name}</p>
                    <p className="font-medium text-[#1C1C1A] dark:text-slate-200">{(customData as any)[field.id] || '-'}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
          
          {asset.repairLogs.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-sm shadow-sm border border-[#D4D6CF] dark:border-slate-700 overflow-hidden mt-8">
              <div className="bg-[#F8F9F5] dark:bg-slate-800 p-4 border-b border-[#D4D6CF] dark:border-slate-700">
                <h3 className="font-bold text-[#1C1C1A] dark:text-slate-100">{tr("Repair History")}</h3>
              </div>
              <div className="p-0 overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-[#F8F9F5] dark:bg-slate-800 border-b border-[#D4D6CF] dark:border-slate-700">
                    <tr>
                      <th className="p-4 font-semibold text-[#1C1C1A] dark:text-slate-200 text-sm whitespace-nowrap">{tr("Status")}</th>
                      <th className="p-4 font-semibold text-[#1C1C1A] dark:text-slate-200 text-sm whitespace-nowrap">{tr("Reason")}</th>
                      <th className="p-4 font-semibold text-[#1C1C1A] dark:text-slate-200 text-sm whitespace-nowrap">{tr("Sent Date")}</th>
                      <th className="p-4 font-semibold text-[#1C1C1A] dark:text-slate-200 text-sm whitespace-nowrap">{tr("Completed Date")}</th>
                      <th className="p-4 font-semibold text-[#1C1C1A] dark:text-slate-200 text-sm whitespace-nowrap">{tr("Cost")}</th>
                      <th className="p-4 font-semibold text-[#1C1C1A] dark:text-slate-200 text-sm min-w-[200px]">{tr("Resolution")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {asset.repairLogs.map(log => (
                      <tr key={log.id} className="border-b border-gray-100 dark:border-slate-800 last:border-0 hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                        <td className="p-4 whitespace-nowrap">
                          <span className={`px-2 py-1 rounded-sm text-xs font-bold uppercase tracking-wider ${
                            log.status === 'COMPLETED' ? 'bg-[#4C6246]/10 text-[#4C6246]' :
                            log.status === 'IN_PROGRESS' ? 'bg-[#E24A22]/10 text-[#E24A22]' :
                            'bg-yellow-100 text-yellow-800'
                          }`}>
                            {tr(log.status)}
                          </span>
                        </td>
                        <td className="p-4 text-sm text-[#1C1C1A] dark:text-slate-200">{log.reason}</td>
                        <td className="p-4 text-sm text-gray-500 dark:text-gray-400 font-[family-name:var(--font-jetbrains)]">{new Date(log.sentDate).toLocaleDateString()}</td>
                        <td className="p-4 text-sm text-gray-500 dark:text-gray-400 font-[family-name:var(--font-jetbrains)]">{log.completionDate ? new Date(log.completionDate).toLocaleDateString() : '-'}</td>
                        <td className="p-4 text-sm font-[family-name:var(--font-jetbrains)]">
                          {log.costCents ? `$${(log.costCents / 100).toFixed(2)}` : '-'}
                        </td>
                        <td className="p-4 text-sm text-gray-500 dark:text-gray-400">{log.resolution || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {asset.parent && (
            <div className="bg-white dark:bg-slate-900 rounded-sm shadow-sm border border-[#D4D6CF] dark:border-slate-700 overflow-hidden">
              <div className="bg-[#F8F9F5] dark:bg-slate-800 p-4 border-b border-[#D4D6CF] dark:border-slate-700">
                <h3 className="font-bold text-[#1C1C1A] dark:text-slate-100">{tr("Connected To (Parent Asset)")}</h3>
              </div>
              <div className="p-6">
                <div className="flex items-center justify-between border border-[#D4D6CF] dark:border-slate-700 p-4 rounded-sm">
                  <div>
                    <Link href={`/assets/${asset.parent.id}`} className="font-semibold text-[#1C1C1A] dark:text-slate-200 hover:underline">
                      {asset.parent.assetId} - {asset.parent.name}
                    </Link>
                  </div>
                  {session?.role === 'ADMIN' && (
                    <form action={unlinkAsset.bind(null, asset.id)}>
                      <button type="submit" className="text-sm text-[#E24A22] font-medium hover:underline px-3 py-1 bg-white dark:bg-slate-900 rounded-sm transition-colors border border-[#E24A22]">
                        {tr("Unlink")}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}

          {asset.children.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-sm shadow-sm border border-[#D4D6CF] dark:border-slate-700 overflow-hidden">
              <div className="bg-[#F8F9F5] dark:bg-slate-800 p-4 border-b border-[#D4D6CF] dark:border-slate-700">
                <h3 className="font-bold text-[#1C1C1A] dark:text-slate-100">{tr("Linked Accessories")}</h3>
              </div>
              <div className="p-0">
                <table className="w-full text-left">
                  <thead className="bg-[#F8F9F5] dark:bg-slate-800 border-b border-[#D4D6CF] dark:border-slate-700">
                    <tr>
                      <th className="p-4 font-semibold text-[#1C1C1A] dark:text-slate-200 text-sm">{tr("Asset ID")}</th>
                      <th className="p-4 font-semibold text-[#1C1C1A] dark:text-slate-200 text-sm">{tr("Name")}</th>
                      <th className="p-4 font-semibold text-[#1C1C1A] dark:text-slate-200 text-sm w-24">{tr("Action")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {asset.children.map(child => (
                      <tr key={child.id} className="border-b border-gray-100 dark:border-slate-800 last:border-0 hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                        <td className="p-4 font-medium text-blue-600">
                          <Link href={`/assets/${child.id}`}>{child.assetId}</Link>
                        </td>
                        <td className="p-4 text-sm">{child.name}</td>
                        <td className="p-4">
                          {session?.role === 'ADMIN' && (
                            <form action={unlinkAsset.bind(null, child.id)}>
                              <button type="submit" className="flex items-center gap-1 text-sm text-[#E24A22] bg-white dark:bg-slate-900 px-3 py-1 rounded-sm transition-colors border border-[#E24A22]">
                                <Unlink size={14} /> {tr("Unlink")}
                              </button>
                            </form>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Software & Licenses Section */}
          <div className="bg-white dark:bg-slate-900 rounded-sm shadow-sm border border-[#D4D6CF] dark:border-slate-700 overflow-hidden">
            <div className="bg-[#F8F9F5] dark:bg-slate-800 p-4 border-b border-[#D4D6CF] dark:border-slate-700 flex justify-between items-center">
              <h3 className="font-bold text-[#1C1C1A] dark:text-slate-100 flex items-center gap-2">
                <Key size={18} className="text-blue-600 dark:text-blue-400" />
                {tr("Software & Licenses")}
              </h3>
              <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                {asset.licenseAssignments.filter((a) => a.isActive).length} {tr("active")}
              </span>
            </div>

            {asset.licenseAssignments.length === 0 ? (
              <div className="p-6 text-center text-sm text-gray-500 dark:text-gray-400">
                {tr("No software or licenses are currently assigned to this asset.")}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F8F9F5] dark:bg-slate-800 border-b border-[#D4D6CF] dark:border-slate-700 text-xs">
                    <tr>
                      <th className="p-4 font-semibold text-[#1C1C1A] dark:text-slate-200">{tr("License")}</th>
                      <th className="p-4 font-semibold text-[#1C1C1A] dark:text-slate-200">{tr("User")}</th>
                      <th className="p-4 font-semibold text-[#1C1C1A] dark:text-slate-200">{tr("Product Key")}</th>
                      <th className="p-4 font-semibold text-[#1C1C1A] dark:text-slate-200">{tr("Assigned")}</th>
                      <th className="p-4 font-semibold text-[#1C1C1A] dark:text-slate-200 text-center">{tr("Status")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                    {asset.licenseAssignments.map((assignment) => (
                      <tr
                        key={assignment.id}
                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-colors ${
                          !assignment.isActive ? 'opacity-60 bg-gray-50/30' : ''
                        }`}
                      >
                        <td className="p-4">
                          <Link
                            href={`/licenses/${assignment.license.id}`}
                            className="font-medium text-blue-600 dark:text-blue-400 hover:underline"
                            title={tr("View License details")}
                          >
                            {assignment.license.name}
                          </Link>
                          {assignment.license.expirationDate && (
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                              {tr("Exp:")} {new Date(assignment.license.expirationDate).toLocaleDateString(tr.locale)}
                            </div>
                          )}
                        </td>
                        <td className="p-4">
                          <div className="font-medium text-gray-900 dark:text-gray-100">
                            {assignment.assignedTo}
                          </div>
                          {assignment.department && (
                            <div className="text-xs text-gray-500 dark:text-gray-400">
                              {assignment.department}
                            </div>
                          )}
                        </td>
                        <td className="p-4 font-mono text-xs text-gray-600 dark:text-gray-400">
                          {maskProductKey(assignment.license.productKey)}
                        </td>
                        <td className="p-4 text-xs text-gray-600 dark:text-gray-400 whitespace-nowrap">
                          {assignment.assignedDate
                            ? new Date(assignment.assignedDate).toLocaleDateString(tr.locale)
                            : '-'}
                        </td>
                        <td className="p-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              assignment.isActive
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-gray-400'
                            }`}
                          >
                            {assignment.isActive ? tr("Active") : tr("Archived")}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="md:col-span-1 space-y-6">
          <PrintableLabel asset={asset} role={session?.role as string} />
        </div>

      </div>
    </div>
  );
}
