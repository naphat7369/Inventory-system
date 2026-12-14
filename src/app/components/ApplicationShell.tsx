'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

export function ApplicationShell({ children }: { children: ReactNode }) {
  const section = usePathname().split('/')[1];
  const linen = section === 'memos' || section === 'e-documents';

  return (
    <div data-theme-section={linen ? 'linen' : undefined} className="flex flex-col md:flex-row min-h-screen w-full print:block print:min-h-0 print:w-auto print:m-0 print:p-0">
      {children}
    </div>
  );
}
