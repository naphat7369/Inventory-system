'use client';

import { useTranslation } from '@/i18n/client';
import { Printer } from 'lucide-react';

export default function PrintAllButton() {
  const tr = useTranslation();
  return (
    <button 
      onClick={() => window.print()}
      className="flex items-center gap-2 bg-gray-800 text-white px-6 py-3 rounded-lg font-medium hover:bg-gray-900 transition-colors text-lg"
    >
      <Printer size={24} /> {tr("Print All Labels")}
    </button>
  );
}
