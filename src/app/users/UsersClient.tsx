'use client';

import { useTranslation } from '@/i18n/client';
import { BranchPicker } from './BranchPicker';

import React, { useMemo, useState } from 'react';
import { Users, Trash2, Shield, User, Edit3, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { createUser, deleteUser } from '@/app/actions';
import { EditUserModal } from './EditUserModal';
import { useRouter } from 'next/navigation';

interface UserItem {
  id: string;
  username: string;
  fullName?: string | null;
  department?: string | null;
  departmentId?: string | null;
  phone?: string | null;
  role: string;
  branch?: string | null;
  branchId?: string | null;
  isAllBranches?: boolean;
  approvalBranchIds?: string[];
  isActive?: boolean;
  isApprover?: boolean;
  position?: string | null;
  email?: string | null;
  createdAt: Date | string;
}

interface DepartmentItem {
  id: string;
  name: string;
  code: string;
  branchId?: string | null;
}
interface BranchItem { id: string; name: string; code: string; }

interface UsersClientProps {
  users: UserItem[];
  departments?: DepartmentItem[];
  branches?: BranchItem[];
  currentUserId: string;
}

export function UsersClient({ users, departments = [], branches = [], currentUserId }: UsersClientProps) {
  const tr = useTranslation();
  const [newUserBranches, setNewUserBranches] = useState<string[]>([]);
  const [customPassword, setCustomPassword] = useState(false);
  const [createdPassword, setCreatedPassword] = useState('');
  const [createError, setCreateError] = useState('');
  const router = useRouter();
  const [editingUser, setEditingUser] = useState<UserItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [approverFilter, setApproverFilter] = useState('ALL');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');

  const filteredUsers = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLocaleLowerCase('th-TH');

    return users.filter((user) => {
      const searchableText = [
        user.username,
        user.fullName,
        user.email,
        user.phone,
        user.position,
        user.branch,
        user.department,
        user.role,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('th-TH');

      const matchesSearch = !normalizedQuery || searchableText.includes(normalizedQuery);
      const matchesRole = roleFilter === 'ALL' || user.role === roleFilter;
      const matchesStatus = statusFilter === 'ALL'
        || (statusFilter === 'ACTIVE' ? user.isActive !== false : user.isActive === false);
      const matchesApprover = approverFilter === 'ALL'
        || (approverFilter === 'APPROVER' ? user.isApprover === true : user.isApprover !== true);
      const matchesBranch = branchFilter === 'ALL'
        || (branchFilter === '__ALL__' ? user.isAllBranches === true : (user.branchId === branchFilter || user.approvalBranchIds?.includes(branchFilter)));
      const matchesDepartment = departmentFilter === 'ALL'
        || (departmentFilter === '__NONE__' ? !user.departmentId : user.departmentId === departmentFilter);

      return matchesSearch
        && matchesRole
        && matchesStatus
        && matchesApprover
        && matchesBranch
        && matchesDepartment;
    });
  }, [users, searchQuery, roleFilter, statusFilter, approverFilter, branchFilter, departmentFilter]);

  const hasActiveFilters = searchQuery.trim() !== ''
    || roleFilter !== 'ALL'
    || statusFilter !== 'ALL'
    || approverFilter !== 'ALL'
    || branchFilter !== 'ALL'
    || departmentFilter !== 'ALL';

  const clearFilters = () => {
    setSearchQuery('');
    setRoleFilter('ALL');
    setStatusFilter('ALL');
    setApproverFilter('ALL');
    setBranchFilter('ALL');
    setDepartmentFilter('ALL');
  };

  const handleRefresh = () => {
    router.refresh();
  };

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-8">
      <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-3">
            <Users className="text-indigo-600 dark:text-indigo-400 w-8 h-8" />
            <span>{tr("จัดการผู้ใช้งานระบบ & สิทธิ์การใช้งาน (Users & Permissions)")}</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {tr("เพิ่มและแก้ไขข้อมูลผู้ใช้งาน ระบุชื่อ-นามสกุล แผนก/หน่วยงาน และเบอร์ติดต่อเพื่อซิงค์ข้อมูลการยืม-คืนอัตโนมัติ")}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Add User Form */}
        <div className="lg:col-span-1">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-3 flex items-center gap-2">
              <Plus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>{tr("เพิ่มผู้ใช้งานใหม่ (Add New User)")}</span>
            </h2>
            {createdPassword && (
              <div className="space-y-2 rounded-xl border border-emerald-300 p-3 text-sm">
                <label htmlFor="generated-user-password">{tr("รหัสผ่านชั่วคราวสำหรับส่งให้ผู้ใช้")}</label>
                <input id="generated-user-password" readOnly value={createdPassword}
                  onFocus={(event) => event.currentTarget.select()} className="w-full rounded border px-2 py-1 font-mono" />
                <button type="button" onClick={() => setCreatedPassword('')} className="text-indigo-600">{tr("ซ่อนรหัสผ่าน")}</button>
              </div>
            )}
            {createError && <p role="alert" className="text-sm text-rose-600">{tr.message(createError)}</p>}
            <form action={async (formData) => {
              setCreateError('');
              setCreatedPassword('');
              try {
                const result = await createUser(formData);
                if (result.error) {
                  setCreateError(result.error);
                  return;
                }
                setCreatedPassword(result.generatedPassword ?? '');
                setCustomPassword(false);
                setNewUserBranches([]);
              } catch {
                setCreateError('ไม่สามารถเพิ่มผู้ใช้ได้ กรุณาลองอีกครั้ง');
              }
            }} className="space-y-4">

              <BranchPicker branches={branches} selected={newUserBranches} onChange={setNewUserBranches} formFields/>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {tr("Username")} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="username"
                  required
                  placeholder={tr("เช่น JOHN_DOE")}
                  onInput={(event) => { event.currentTarget.value = event.currentTarget.value.toLocaleUpperCase('en-US'); }}
                  autoCapitalize="characters"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-hidden dark:text-slate-100 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3"><input name="position" placeholder={tr("ตำแหน่ง")} className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm"/><input name="email" type="email" placeholder={tr("Email")} className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm"/></div>
              <div>
                <input type="hidden" name="passwordMode" value={customPassword ? 'generated' : 'custom'} />
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" checked={customPassword} onChange={(event) => setCustomPassword(event.target.checked)} />
                  {tr("ให้ผู้ใช้ตั้งรหัสผ่านเองเมื่อเข้าสู่ระบบครั้งแรก")}
                </label>
                {!customPassword ? (
                <input
                  type="password"
                  name="password"
                  aria-label={tr("รหัสผ่านผู้ใช้ใหม่")}
                  autoComplete="new-password"
                  required
                  placeholder={tr("กรอกรหัสผ่าน")}
                  className="mt-2 w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-hidden dark:text-slate-100 font-medium"
                />
                ) : <p className="mt-1 text-xs text-slate-500">{tr("ระบบจะแสดงรหัสชั่วคราวหลังบันทึก ผู้ใช้จะใช้รหัสนี้เพื่อเริ่มตั้งรหัสผ่านใหม่")}</p>}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {tr("ชื่อ - นามสกุล (Full Name)")}
                </label>
                <input
                  type="text"
                  name="fullName"
                  placeholder={tr("เช่น นายสมชาย ใจดี")}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-hidden dark:text-slate-100 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {tr("แผนก / หน่วยงานที่สังกัด (Department)")}
                </label>
                <select
                  name="departmentId"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-hidden dark:text-slate-100 font-medium"
                >
                  <option value="">{tr("-- ไม่ระบุแผนก --")}</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {tr("เบอร์โทรศัพท์ / ช่องทางติดต่อ (Contact)")}
                </label>
                <input
                  type="text"
                  name="phone"
                  placeholder={tr("เช่น 081-234-5678, เบอร์ภายใน 102")}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-hidden dark:text-slate-100 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {tr("สิทธิ์การใช้งาน (Role)")}
                </label>
                <select
                  name="role"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-hidden dark:text-slate-100 font-semibold"
                >
                  <option value="STAFF">{tr("STAFF (ยืมอุปกรณ์ & ดูสถานะตนเอง)")}</option>
                  <option value="ADMIN">{tr("ADMIN (จัดการระบบ สต็อก และสิทธิ์ทั้งหมด)")}</option>
                </select>
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl shadow-md shadow-indigo-600/20 transition"
              >
                {tr("บันทึกสร้างผู้ใช้ใหม่")}
              </button>
            </form>
          </div>
        </div>

        {/* Users Table */}
        <div className="lg:col-span-2">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="border-b border-slate-200 p-4 dark:border-slate-800 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-200">
                  <SlidersHorizontal className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  {tr("ค้นหาและตัวกรอง")}
                </div>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {tr("แสดง")} {filteredUsers.length} {tr("จาก")} {users.length} {tr("ผู้ใช้งาน")}
                </span>
              </div>

              <div className="space-y-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder={tr("ค้นหาชื่อ, Username, Email, เบอร์โทร, ตำแหน่ง, สาขา หรือแผนก")}
                    aria-label={tr("ค้นหาผู้ใช้งาน")}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-10 text-sm text-slate-900 outline-hidden transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                      aria-label={tr("ล้างคำค้นหา")}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                  <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} aria-label={tr("กรองตามสิทธิ์")} className="min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <option value="ALL">{tr("ทุกสิทธิ์")}</option>
                    <option value="ADMIN">{tr("ADMIN")}</option>
                    <option value="STAFF">{tr("STAFF")}</option>
                  </select>

                  <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label={tr("กรองตามสถานะ")} className="min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <option value="ALL">{tr("ทุกสถานะ")}</option>
                    <option value="ACTIVE">{tr("ใช้งานอยู่")}</option>
                    <option value="INACTIVE">{tr("ปิดใช้งาน")}</option>
                  </select>

                  <select value={approverFilter} onChange={(event) => setApproverFilter(event.target.value)} aria-label={tr("กรองตามสิทธิ์อนุมัติ")} className="min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <option value="ALL">{tr("สิทธิ์อนุมัติทั้งหมด")}</option>
                    <option value="APPROVER">{tr("ผู้อนุมัติ")}</option>
                    <option value="NON_APPROVER">{tr("ผู้ใช้งานทั่วไป")}</option>
                  </select>

                  <select value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)} aria-label={tr("กรองตามสาขา")} className="min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <option value="ALL">{tr("ทุกสาขา")}</option>
                    <option value="__ALL__">{tr("สิทธิ์ทุกสาขา")}</option>
                    {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                  </select>

                  <select value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} aria-label={tr("กรองตามแผนก")} className="col-span-2 min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 sm:col-span-1 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <option value="ALL">{tr("ทุกแผนก")}</option>
                    <option value="__NONE__">{tr("ไม่ระบุแผนก")}</option>
                    {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                  </select>
                </div>

                {hasActiveFilters && (
                  <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 transition hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300">
                    <X className="h-3.5 w-3.5" />
                    {tr("ล้างการค้นหาและตัวกรองทั้งหมด")}
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="p-4">{tr("ผู้ใช้งาน (User & Profile)")}</th>
                    <th className="p-4">{tr("สาขา / แผนก")}</th>
                    <th className="p-4">{tr("สิทธิ์")}</th>
                    <th className="p-4 text-right">{tr("จัดการ")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4">
                        <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          {u.role === 'ADMIN' ? (
                            <Shield className="w-4 h-4 text-purple-600 shrink-0" />
                          ) : (
                            <User className="w-4 h-4 text-indigo-500 shrink-0" />
                          )}
                          <span>{u.fullName || u.username}</span>
                          {u.id === currentUserId && (
                            <span className="text-[10px] font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full">
                              {tr("คุณ")}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 font-mono mt-0.5">
                          @{u.username} {u.phone ? `• 📞 ${u.phone}` : ''}
                        </div>
                      </td>

                      <td className="p-4">
                        <span className="inline-flex items-center text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                          {u.isAllBranches ? tr("ทุกสาขา") : ([u.branch, ...branches.filter((branch) => branch.id !== u.branchId && u.approvalBranchIds?.includes(branch.id)).map((branch) => branch.name)].filter(Boolean).join(', ') || tr("ไม่ระบุสาขา"))} · {u.department || tr("ไม่ระบุแผนก")}
                        </span>
                      </td>

                      <td className="p-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
                            u.role === 'ADMIN'
                              ? 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {tr(u.role)}
                        </span>
                      </td>

                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => setEditingUser(u)}
                            className="px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-600 dark:text-indigo-400 text-xs font-semibold rounded-lg transition flex items-center gap-1"
                            title={tr("แก้ไขข้อมูลผู้ใช้")}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{tr("แก้ไข")}</span>
                          </button>

                          {u.id !== currentUserId && (
                            <form action={deleteUser.bind(null, u.id)}>
                              <button
                                type="submit"
                                className="p-1.5 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 rounded-lg transition"
                                title={tr("ลบผู้ใช้งานนี้")}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-12 text-center">
                        <Search className="mx-auto mb-3 h-8 w-8 text-slate-300 dark:text-slate-600" />
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{tr("ไม่พบผู้ใช้งานที่ตรงกับเงื่อนไข")}</p>
                        <button type="button" onClick={clearFilters} className="mt-2 text-xs font-semibold text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300">
                          {tr("ล้างการค้นหาและตัวกรอง")}
                        </button>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Edit User Modal */}
      <EditUserModal
        isOpen={!!editingUser}
        onClose={() => setEditingUser(null)}
        user={editingUser}
        departments={departments}
        branches={branches}
        onSuccess={handleRefresh}
      />
    </div>
  );
}
