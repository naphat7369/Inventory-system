'use client';

import { useTranslation } from '@/i18n/client';
import { BranchPicker } from './BranchPicker';

import React, { useState, useEffect } from 'react';
import { X, AlertCircle, User } from 'lucide-react';
import { updateUser } from '@/app/actions';

interface DepartmentItem {
  id: string;
  name: string;
  code: string;
  branchId?: string | null;
}
interface BranchItem { id: string; name: string; code: string; }

interface EditUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: {
    id: string;
    username: string;
    fullName?: string | null;
    department?: string | null;
    departmentId?: string | null;
    phone?: string | null;
    role: string;
    branchId?: string | null;
    isAllBranches?: boolean;
    approvalBranchIds?: string[];
    isActive?: boolean;
    position?: string | null;
    email?: string | null;
  } | null;
  departments?: DepartmentItem[];
  branches?: BranchItem[];
  onSuccess: () => void;
}

export function EditUserModal({ isOpen, onClose, user, departments = [], branches = [], onSuccess }: EditUserModalProps) {
  const tr = useTranslation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [changePassword, setChangePassword] = useState(false);
  const [requirePasswordSetup, setRequirePasswordSetup] = useState(false);
  const [generatedPassword, setGeneratedPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('STAFF');
  const [approvalBranchIds, setApprovalBranchIds] = useState<string[]>([]);
  const [branchId, setBranchId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [position, setPosition] = useState('');
  const [email, setEmail] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user) {
      setUsername(user.username || '');
      setPassword('');
      setChangePassword(false);
      setRequirePasswordSetup(false);
      setGeneratedPassword('');
      setFullName(user.fullName || '');
      setDepartmentId(user.departmentId || '');
      setPhone(user.phone || '');
      setRole(user.role || 'STAFF');
      setApprovalBranchIds(user.approvalBranchIds ?? []);
      setBranchId(user.isAllBranches ? '__ALL__' : (user.branchId || ''));
      setIsActive(user.isActive !== false);
      setPosition(user.position || '');
      setEmail(user.email || '');
      setError('');
    }
  }, [user, isOpen]);

  if (!isOpen || !user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim()) {
      setError('กรุณาระบุ Username');
      return;
    }

    if (changePassword && !password.trim()) {
      setError('กรุณากรอกรหัสผ่านใหม่');
      return;
    }
    setLoading(true);

    try {
      const res = await updateUser(user.id, {
        username: username.trim(),
        password: changePassword ? password.trim() : undefined,
        requirePasswordSetup,
        fullName: fullName.trim() || null,
        departmentId: departmentId.trim() || null,
        phone: phone.trim() || null,
        role,
        branchId: branchId === '__ALL__' ? null : (branchId || null),
        isAllBranches: branchId === '__ALL__',
        approvalBranchIds: branchId === '__ALL__' ? [] : approvalBranchIds.filter((id) => branches.some((branch) => branch.id === id)),
        isActive,
        position: position || null,
        email: email || null,
      });

      if (res.success) {
        if (res.generatedPassword) {
          setGeneratedPassword(res.generatedPassword);
          return;
        }
        onSuccess();
        onClose();
      } else {
        setError(res.error || 'เกิดข้อผิดพลาดในการอัปเดตข้อมูลผู้ใช้');
      }
    } catch (err: any) {
      setError(err.message || 'เกิดข้อผิดพลาดในการปรับปรุงข้อมูลผู้ใช้');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-slate-800 my-8">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50">
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold text-lg">
            <User className="w-5 h-5" />
            <span>{tr("แก้ไขข้อมูลผู้ใช้งาน & สิทธิ์ (Edit User Profile)")}</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {generatedPassword ? (
          <div className="space-y-3 p-6">
            <label htmlFor="reset-user-password" className="block text-sm font-semibold">{tr("รหัสผ่านชั่วคราวสำหรับ")} {username}</label>
            <input id="reset-user-password" readOnly value={generatedPassword} onFocus={(event) => event.currentTarget.select()}
              className="w-full rounded-lg border px-3 py-2 font-mono" />
            <p className="text-sm text-slate-500">{tr("คัดลอกและส่งให้ผู้ใช้เพื่อเข้าสู่ระบบและตั้งรหัสผ่านใหม่")}</p>
            <button type="button" onClick={() => { onSuccess(); onClose(); }} className="rounded-lg bg-indigo-600 px-4 py-2 text-white">{tr("เสร็จสิ้น")}</button>
          </div>
        ) : <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl flex items-center gap-2 text-rose-700 dark:text-rose-300 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{tr.message(error)}</span>
            </div>
          )}

          {/* Username */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {tr("Username")} <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value.toLocaleUpperCase('en-US'))}
              autoCapitalize="characters"
              className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-hidden dark:text-slate-100 font-medium"
            />
          </div>

          {/* Password (Optional) */}
          <div>
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={changePassword} onChange={(event) => {
                setChangePassword(event.target.checked);
                if (event.target.checked) setRequirePasswordSetup(false);
                if (!event.target.checked) setPassword('');
              }} />
              {tr("เปลี่ยนรหัสผ่านให้ผู้ใช้")}
            </label>
            {changePassword && (
            <input
              type="password"
              aria-label={tr("รหัสผ่านใหม่")}
              autoComplete="new-password"
              required
              placeholder={tr("กรอกรหัสผ่านใหม่")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-hidden dark:text-slate-100 font-medium"
            />
            )}
            <label className="mt-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={requirePasswordSetup} onChange={(event) => {
                setRequirePasswordSetup(event.target.checked);
                if (event.target.checked) {
                  setChangePassword(false);
                  setPassword('');
                }
              }} />
              {tr("ให้ผู้ใช้ตั้งรหัสผ่านเองเมื่อเข้าสู่ระบบครั้งถัดไป")}
            </label>
            {requirePasswordSetup && <p className="mt-1 text-xs text-slate-500">{tr("เมื่อบันทึก รหัสชั่วคราวจะแทนรหัสเดิม")}</p>}
          </div>

          {/* Full Name */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {tr("ชื่อ - นามสกุล (Full Name)")}
            </label>
            <input
              type="text"
              placeholder={tr("เช่น นายสมชาย ใจดี")}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-hidden dark:text-slate-100 font-medium"
            />
          </div>

          {/* Department */}
          <BranchPicker branches={branches} selected={branchId === '__ALL__' ? ['__ALL__'] : [...(branchId ? [branchId] : []), ...approvalBranchIds.filter((id) => id !== branchId)]}
            onChange={(ids) => {
              const [primary = '', ...extra] = ids;
              if (primary !== branchId) setDepartmentId('');
              setBranchId(primary);
              setApprovalBranchIds(extra);
            }}/>
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {tr("แผนก / หน่วยงานที่สังกัด (Department)")}
            </label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-hidden dark:text-slate-100 font-medium"
            >
              <option value="">{tr("-- ไม่ระบุแผนก --")}</option>
              {departments.filter(() => branchId !== '__ALL__').map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3"><div><label className="block text-xs font-bold mb-1">{tr("ตำแหน่ง")}</label><input value={position} onChange={(e) => setPosition(e.target.value)} className="w-full px-3.5 py-2.5 border rounded-xl dark:bg-slate-800"/></div><div><label className="block text-xs font-bold mb-1">{tr("Email")}</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2.5 border rounded-xl dark:bg-slate-800"/></div></div>
          <label className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-3 text-sm font-semibold"><input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)}/> {tr("Active")}</label>

          {/* Phone */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {tr("เบอร์โทรศัพท์ / ช่องทางติดต่อ (Contact)")}
            </label>
            <input
              type="text"
              placeholder={tr("เช่น 081-234-5678, เบอร์ภายใน 102")}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-hidden dark:text-slate-100 font-medium"
            />
          </div>

          {/* Role */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {tr("สิทธิ์การใช้งาน (Role)")}
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-hidden dark:text-slate-100 font-semibold"
            >
              <option value="STAFF">{tr("STAFF (ยืมอุปกรณ์ & ดูสถานะตนเอง)")}</option>
              <option value="ADMIN">{tr("ADMIN (จัดการระบบ สต็อก และสิทธิ์ทั้งหมด)")}</option>
            </select>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
            >
              {tr("ยกเลิก")}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-md shadow-indigo-600/20 transition disabled:opacity-50"
            >
              {loading ? tr("กำลังบันทึก...") : tr("บันทึกการแก้ไขผู้ใช้งาน")}
            </button>
          </div>
        </form>}
      </div>
    </div>
  );
}
