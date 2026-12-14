'use client';

import { useTranslation } from '@/i18n/client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { updateAsset } from '@/app/actions';

export default function EditAssetForm({ asset, categories, properties, departments, allAssets }: { asset: any, categories: any[], properties: any[], departments: any[], allAssets: any[] }) {
  const tr = useTranslation();
  const router = useRouter();
  const [selectedCategory, setSelectedCategory] = useState<string>(asset.categoryId);
  const [selectedProperty, setSelectedProperty] = useState<string>(asset.propertyId || '');
  const [selectedDepartment, setSelectedDepartment] = useState<string>(asset.department || '');
  const [assetIdValue, setAssetIdValue] = useState<string>(asset.assetId || '');
  
  let initialCustomData = {};
  try {
    initialCustomData = asset.customData ? JSON.parse(asset.customData) : {};
  } catch(e) {}
  const [customData, setCustomData] = useState<Record<string, string>>(initialCustomData);

  const activeCategory = categories.find(c => c.id === selectedCategory);
  const customFields = activeCategory?.customFields || [];

  useEffect(() => {
    // Fetch new ID only if category or property is different from the original asset
    if (selectedCategory !== asset.categoryId || selectedProperty !== (asset.propertyId || '') || selectedDepartment !== (asset.department || '')) {
      import('@/app/actions').then(({ getNextAssetId }) => {
        if (selectedCategory && selectedProperty && selectedDepartment) {
          getNextAssetId(selectedCategory, selectedProperty || undefined, selectedDepartment).then(id => setAssetIdValue(id));
        } else {
          setAssetIdValue('');
        }
      });
    } else {
      setAssetIdValue(asset.assetId || '');
    }
  }, [selectedCategory, selectedProperty, selectedDepartment, asset]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    const data = {
      name: formData.get('name'),
      assetId: formData.get('assetId') || undefined,
      ipAddress: formData.get('ipAddress') || null,
      department: formData.get('department') || null,
      owner: formData.get('owner') || null,
      os: formData.get('os') || null,
      location: formData.get('location') || null,
      categoryId: formData.get('categoryId'),
      propertyId: formData.get('propertyId') || null,
      parentId: formData.get('parentId') || null,
      status: formData.get('status'),
      isBorrowable: formData.get('isBorrowable') === 'on',
      isQuantityBased: formData.get('isQuantityBased') === 'on',
      totalQuantity: parseInt((formData.get('totalQuantity') as string) || '1', 10),
      availableQuantity: parseInt((formData.get('availableQuantity') as string) || '1', 10),
      customData: JSON.stringify(customData),
    };

    await updateAsset(asset.id, data);
    router.push(`/assets/${asset.id}`);
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-6 space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Device Name *")}</label>
          <input type="text" name="name" required defaultValue={asset.name} className="w-full px-4 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Asset ID (Optional)")}</label>
          <input 
            type="text" 
            name="assetId" 
            value={assetIdValue}
            readOnly
            className="w-full px-4 py-2 bg-gray-100 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 border border-gray-300 dark:border-slate-600 rounded-lg font-mono"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Property *")}</label>
          <select 
            name="propertyId" 
            required
            value={selectedProperty}
            onChange={(e) => setSelectedProperty(e.target.value)}
            className="w-full px-4 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="">{tr("Select a property")}</option>
            {properties.map(prop => (
              <option key={prop.id} value={prop.id}>{prop.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Connected To (Parent Asset)")}</label>
          <select 
            name="parentId" 
            defaultValue={asset.parentId || ''}
            className="w-full px-4 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="">{tr("None")}</option>
            {allAssets.map(a => (
              <option key={a.id} value={a.id}>{a.assetId} - {a.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Category *")}</label>
          <select 
            name="categoryId" 
            required 
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full px-4 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="">{tr("Select a category")}</option>
            {categories.map(cat => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Location")}</label>
          <input type="text" name="location" defaultValue={asset.location || ''} placeholder={tr("e.g. Building A - Room 101")} className="w-full px-4 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500" />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("IP Address")}</label>
          <input type="text" name="ipAddress" defaultValue={asset.ipAddress || ''} placeholder={tr("e.g. 192.168.1.100")} className="w-full px-4 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500" />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Department *")}</label>
          <select name="department" required value={selectedDepartment} onChange={(event) => setSelectedDepartment(event.target.value)} className="w-full px-4 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500">
            <option value="">{tr("Select a department")}</option>
            {selectedDepartment && !departments.some((department) => department.code === selectedDepartment) ? <option value={selectedDepartment}>{selectedDepartment} {tr("- Existing department")}</option> : null}
            {departments.map((department) => <option key={department.id} value={department.code}>{department.code} - {department.name}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Owner Inventory")}</label>
          <input type="text" name="owner" defaultValue={asset.owner || ''} placeholder={tr("Name of person responsible")} className="w-full px-4 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500" />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("OS")}</label>
          <input type="text" name="os" defaultValue={asset.os || ''} placeholder={tr("e.g. Windows 11, macOS")} className="w-full px-4 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500" />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{tr("Status")}</label>
          <select name="status" defaultValue={asset.status} className="w-full px-4 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500">
            <option value="Available">{tr("Available")}</option>
            <option value="In-use">{tr("In-use")}</option>
            <option value="Borrowed">{tr("Borrowed")}</option>
            <option value="Repairing">{tr("Repairing")}</option>
            <option value="Disposed">{tr("Disposed")}</option>
          </select>
        </div>

        <div className="flex items-center pt-5">
          <label className="flex items-center gap-2.5 text-sm font-semibold text-gray-700 dark:text-gray-300 cursor-pointer select-none">
            <input
              type="checkbox"
              name="isBorrowable"
              defaultChecked={asset.isBorrowable ?? true}
              className="w-4 h-4 text-blue-600 rounded-sm border-gray-300 dark:border-slate-600 focus:ring-blue-500"
            />
            <span>{tr("เปิดอนุญาตให้อุปกรณ์นี้ยืมได้ (Borrowable Asset)")}</span>
          </label>
        </div>
      </div>

      {customFields.length > 0 && (
        <div className="pt-6 border-t border-gray-100 dark:border-slate-800">
          <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">{tr("Custom Fields (")}{activeCategory?.name})</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {customFields.map((field: any) => (
              <div key={field.id}>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{field.name}</label>
                <input 
                  type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                  value={customData[field.id] || ''}
                  onChange={(e) => setCustomData({...customData, [field.id]: e.target.value})}
                  className="w-full px-4 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="pt-6 flex justify-end gap-4">
        <button type="button" onClick={() => router.back()} className="px-6 py-2 border border-gray-300 dark:border-slate-600 text-gray-700 dark:text-gray-300 font-medium rounded-lg hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
          {tr("Cancel")}
        </button>
        <button type="submit" className="px-6 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700">
          {tr("Update Asset")}
        </button>
      </div>
    </form>
  );
}
