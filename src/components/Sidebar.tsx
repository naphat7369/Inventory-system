'use client';

import { LanguageSwitcher, useTranslation } from '@/i18n/client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Package, Settings, Users, User, Key, Menu, X, Wrench, ArrowLeftRight, Boxes, FileText, FileCheck2, PenLine, ShieldCheck, Mail } from 'lucide-react';
import { logout, getExpiringRenewalsCount } from '@/app/actions';
import { useState, useEffect } from 'react';
import { ThemeToggle } from '@/app/components/ThemeToggle';
import { NotificationBell } from '@/components/NotificationBell';
import type { JWTPayload } from 'jose';

export function Sidebar({ user }: { user: JWTPayload }) {
  const tr = useTranslation();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [expiringCount, setExpiringCount] = useState<number>(0);

  useEffect(() => {
    if (user?.role === 'ADMIN') {
      getExpiringRenewalsCount()
        .then((res) => {
          if (res && typeof res.totalAlerts === 'number') {
            setExpiringCount(res.totalAlerts);
          }
        })
        .catch(() => {});
    }
  }, [user, pathname]);

  let links = [];
  const canProcessMemos = Boolean(user?.isApprover || user?.isReviewer);

  if (user?.role === 'ADMIN') {
    links = [
      { name: 'Dashboard', href: '/', icon: Home, section: 'ภาพรวม' },
      { name: 'Assets', href: '/assets', icon: Package },
      { name: 'อุปกรณ์นับจำนวน (Stock)', href: '/quantity-assets', icon: Boxes },
      { name: 'ยืม-คืน (Borrows)', href: '/borrows', icon: ArrowLeftRight },
      { name: 'Licenses', href: '/licenses', icon: Key },
      { name: 'แบบฟอร์มบันทึกข้อความ', href: '/memos', icon: FileText, section: 'เอกสารและการอนุมัติ' },
      ...(canProcessMemos ? [{ name: 'กล่องงานอนุมัติ', href: '/memos/approvals', icon: FileCheck2, badge: Number(user.pendingApprovalCount ?? 0) }] : []),
      ...(canProcessMemos ? [{ name: 'ตั้งค่าอีเมลแจ้งเตือน', href: '/memos/approvals/notification-settings', icon: Mail }] : []),
      { name: 'ลายเซ็นของฉัน', href: '/memos/signatures', icon: PenLine },
      { name: 'Audit & Operations', href: '/e-documents/admin/audit-logs', icon: ShieldCheck },
      { name: 'เอกสารต่ออายุ (Renewals)', href: '/renewals', icon: FileText, badge: expiringCount },
      { name: 'Repair Center', href: '/repairs', icon: Wrench, section: 'การจัดการระบบ' },
      { name: 'Users', href: '/users', icon: Users },
      { name: 'Settings', href: '/settings', icon: Settings },
    ];
  } else {
    // Staff role strictly sees only Borrow Form and Memos
    links = [
      { name: 'ขอยืมอุปกรณ์ (Borrow Form)', href: '/borrows', icon: ArrowLeftRight },
      { name: 'แบบฟอร์มบันทึกข้อความ', href: '/memos', icon: FileText },
      ...(canProcessMemos ? [{ name: 'กล่องงานอนุมัติ', href: '/memos/approvals', icon: FileCheck2, badge: Number(user.pendingApprovalCount ?? 0) }] : []),
      ...(canProcessMemos ? [{ name: 'ตั้งค่าอีเมลแจ้งเตือน', href: '/memos/approvals/notification-settings', icon: Mail }] : []),
      { name: 'ลายเซ็นของฉัน', href: '/memos/signatures', icon: PenLine },
    ];
  }

  // Only the most specific route is active. This prevents both `/memos` and
  // `/memos/approvals` from being highlighted at the same time.
  const activeHref = links
    .filter((link) => pathname === link.href || (link.href !== '/' && pathname.startsWith(`${link.href}/`)))
    .sort((first, second) => second.href.length - first.href.length)[0]?.href;

  const brand = (
    <span className="sidebar-brand">
      <FileText className="sidebar-brand-icon hidden" aria-hidden="true" />
      <span>E-Documents<span className="sidebar-brand-suffix"> {tr("System")}</span></span>
    </span>
  );

  return (
    <div suppressHydrationWarning className="app-sidebar contents">
      {/* Mobile Header */}
      <div suppressHydrationWarning data-sidebar-bar className="md:hidden flex items-center justify-between bg-gray-900 text-white p-4 w-full print:hidden z-30 relative shadow-sm">
        <div suppressHydrationWarning className="text-xl font-bold">{brand}</div>
        <div suppressHydrationWarning className="flex items-center gap-1">
          <NotificationBell initialUnreadCount={Number(user.unreadNotificationCount ?? 0)} />
          <ThemeToggle />
          <button 
            onClick={() => setIsOpen(true)}
            aria-label={tr("Open Menu")}
            aria-expanded={isOpen}
            className="p-2 bg-gray-800 rounded-lg hover:bg-gray-700 transition-colors"
          >
            <Menu size={24} />
          </button>
        </div>
      </div>

      {/* Backdrop */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 md:hidden transition-opacity"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Panel */}
      <div suppressHydrationWarning data-sidebar-panel className={`fixed inset-y-0 left-0 z-50 flex flex-col w-64 bg-gray-900 text-white min-h-screen print:hidden transform transition-transform duration-300 ease-in-out md:relative md:translate-x-0 ${isOpen ? 'translate-x-0' : '-translate-x-full'} dark:border-r dark:border-slate-800 shadow-[4px_0_24px_rgba(0,0,0,0.1)] dark:shadow-[4px_0_24px_rgba(0,0,0,0.4)]`}>
        <div suppressHydrationWarning className="p-4 text-xl font-bold border-b border-gray-800 flex justify-between items-center">
          {brand}
          <div className="ml-auto mr-2 hidden md:block"><NotificationBell initialUnreadCount={Number(user.unreadNotificationCount ?? 0)} /></div>
          <button 
            onClick={() => setIsOpen(false)}
            aria-label={tr("Close Menu")}
            className="md:hidden p-2 text-gray-400 hover:text-white rounded-lg hover:bg-gray-800 transition-colors"
          >
            <X size={20} />
          </button>
        </div>
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          {links.map((link) => {
          const Icon = link.icon;
          const isActive = activeHref === link.href;
          
          return (
            <div key={link.name}>
            {'section' in link && link.section && <div className="px-3 pt-4 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500">{tr(link.section)}</div>}
            <Link
              href={link.href}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => setIsOpen(false)}
              className={`flex items-center space-x-3 p-3 rounded-lg transition-colors ${
                isActive ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-800 hover:text-white'
              }`}
            >
              <Icon size={20} />
              <span className="flex-1">{tr(link.name)}</span>
              {typeof link.badge === 'number' && link.badge > 0 && (
                <span className="bg-red-500 text-white text-xs font-extrabold px-2 py-0.5 rounded-full shadow-sm">
                  {link.badge}
                </span>
              )}
            </Link>
            </div>

          );
        })}
      </nav>

      <div className="p-4 border-t border-gray-800">
        <div className="mb-3"><LanguageSwitcher /></div>
        <div className="flex items-center justify-between mb-4 px-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gray-800 flex items-center justify-center text-gray-300">
              <User size={20} />
            </div>
            <div>
              <p className="text-sm font-medium">{String(user.username ?? '')}</p>
              <p className="text-xs text-gray-500">{tr(String(user.role ?? ''))}</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
        <form action={logout}>
          <button type="submit" className="flex items-center space-x-3 p-3 w-full rounded-lg transition-colors text-red-400 hover:bg-gray-800 hover:text-red-300 font-medium">
            <span>{tr("Log Out")}</span>
          </button>
        </form>
      </div>
    </div>
    </div>
  );
}
