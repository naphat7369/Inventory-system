'use client';
import { useTranslation } from '@/i18n/client';

import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useReactToPrint } from 'react-to-print';
import { Printer } from 'lucide-react';
import { updateAssetStatus } from '@/app/actions';

export default function PrintableLabel({ asset, role }: { asset: any, role?: string }) {
  const tr = useTranslation();
  const componentRef = useRef(null);
  const [browserOrigin, setBrowserOrigin] = useState('');

  useEffect(() => {
    setBrowserOrigin(window.location.origin);
  }, []);
  
  const handlePrint = useReactToPrint({
    contentRef: componentRef,
  });

  // Print only this specific asset (exclude parent or other assets)
  const itemsToPrint = [asset];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-4 items-center mb-4">
        <button 
          onClick={() => handlePrint()}
          className="flex items-center gap-2 bg-gray-800 text-white px-4 py-2 rounded-lg font-medium hover:bg-gray-900 transition-colors"
        >
          <Printer size={20} /> {tr("Print Label")}
        </button>
        
        {role === 'ADMIN' ? (
          <select 
            className="px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white dark:bg-slate-900"
            value={asset.status}
            onChange={(e) => updateAssetStatus(asset.id, e.target.value)}
          >
            <option value="Available">{tr("Available")}</option>
            <option value="In-use">{tr("In-use")}</option>
            <option value="Repairing">{tr("Repairing")}</option>
            <option value="Disposed">{tr("Disposed")}</option>
          </select>
        ) : (
          <div className={`px-4 py-2 rounded-lg font-medium border ${
            asset.status === 'Available' ? 'bg-green-50 text-green-700 border-green-200' :
            asset.status === 'In-use' ? 'bg-blue-50 text-blue-700 border-blue-200' :
            asset.status === 'Repairing' ? 'bg-orange-50 text-orange-700 border-orange-200' :
            'bg-gray-50 dark:bg-slate-800/50 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-slate-700'
          }`}>
            {tr(asset.status)}
          </div>
        )}
      </div>

      <div className="bg-gray-50 dark:bg-slate-800/50 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-8 flex flex-col items-center gap-8 overflow-y-auto max-h-[600px]">
        {/* Printable Area */}
        <div ref={componentRef} className="print:p-0 flex flex-col gap-8">
          {itemsToPrint.map((item, index) => {
            // The first client render must match SSR. Replace the stable asset ID
            // with the browser URL only after hydration has completed.
            const itemQrUrl = browserOrigin ? `${browserOrigin}/assets/${item.id}` : item.assetId;
            return (
              <div 
                key={item.id}
                className="border-2 border-gray-800 rounded-lg p-6 w-96 bg-white dark:bg-slate-900 print:border-none print:shadow-none break-inside-avoid page-break-after"
              >
                <div className="flex items-center justify-between border-b-2 border-gray-800 pb-4 mb-4">
                  <div>
                    <h2 className="font-bold text-xl uppercase tracking-wider">{item.category?.name || 'ASSET'}</h2>
                    <p className="text-gray-500 dark:text-gray-400 text-sm">Asset ID: {item.assetId}</p>
                  </div>
                  <div className="w-12 h-12 bg-gray-900 rounded flex items-center justify-center text-white font-bold text-xs">
                    LOGO
                  </div>
                </div>
                
                <div className="flex gap-6 items-center">
                  <div className="flex-1 space-y-2 min-w-0">
                    <p className="font-semibold text-lg break-words leading-tight">{item.name}</p>
                    <div>
                      <p className="text-gray-500 dark:text-gray-400 mb-1 text-xs">Prop / Loc</p>
                      <p className="font-semibold text-gray-900 dark:text-gray-100 text-sm">{item.property?.name || '-'}{item.location ? ` / ${item.location}` : ''}</p>
                    </div>
                    <p className="text-sm"><span className="text-gray-500 dark:text-gray-400">Dept:</span> {item.department || '-'}</p>
                    {item.parentId && item.id === asset.id && item.parent && (
                      <p className="text-sm"><span className="text-gray-500 dark:text-gray-400">Conn:</span> {item.parent.assetId}</p>
                    )}
                    <p className="text-sm"><span className="text-gray-500 dark:text-gray-400">IP:</span> {item.ipAddress || '-'}</p>
                  </div>
                  <div className="bg-white dark:bg-slate-900 p-2 border border-gray-200 dark:border-slate-700 rounded-lg shrink-0">
                    <QRCodeSVG value={itemQrUrl} size={96} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
