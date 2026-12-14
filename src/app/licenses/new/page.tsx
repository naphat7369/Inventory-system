import { getTranslation } from '@/i18n/server';
import prisma from '@/lib/prisma';
import { createLicense } from '@/app/actions';
import { Key, ArrowLeft, Save } from 'lucide-react';
import Link from 'next/link';

export default async function NewLicensePage() {
  const tr = await getTranslation();
  const properties = await prisma.property.findMany();

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <div className="mb-6">
        <Link href="/licenses" className="flex items-center gap-2 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 transition-colors w-fit">
          <ArrowLeft size={20} /> {tr("Back to Licenses")}
        </Link>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-8">
        <h1 className="text-2xl font-bold flex items-center gap-3 mb-8">
          <Key className="text-blue-600" /> {tr("New Software License")}
        </h1>

        <form action={createLicense} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("License Name")} <span className="text-red-500">*</span></label>
              <input type="text" name="name" required placeholder={tr("e.g. Microsoft 365 Family")} className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900" />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Account Email")}</label>
              <input type="email" name="accountEmail" placeholder="admin@example.com" className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Total Slots / Devices")} <span className="text-red-500">*</span></label>
              <input type="number" name="totalSlots" min="1" defaultValue="1" required className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Purchase Date")}</label>
              <input type="date" name="purchaseDate" className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Expiration Date")}</label>
              <input type="date" name="expirationDate" className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900" />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Product / License Key")}</label>
              <input type="text" name="productKey" placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900 font-mono" />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Property (Branch / Company)")}</label>
              <select name="propertyId" className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900">
                <option value="">{tr("-- No Property --")}</option>
                {properties.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-6 border-t border-gray-100 flex justify-end">
            <button type="submit" className="flex items-center gap-2 bg-blue-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-blue-700 transition-colors">
              <Save size={20} /> {tr("Save License")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
