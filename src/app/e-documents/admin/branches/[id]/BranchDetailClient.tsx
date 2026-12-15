'use client';
import { useTranslation } from '@/i18n/client';
import Link from 'next/link';
import { useState } from 'react';
import { Building2, CheckCircle2, Loader2, Network, UsersRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { DEFAULT_S_HOTEL_LOGO_URL } from '@/lib/constants';
type Department = { id: string; name: string; code: string; hodId: string | null; skipApprovalHead: boolean }; type User = { id: string; username: string; fullName: string | null; position: string | null; isActive: boolean; isApprover: boolean; isReviewer: boolean; isAllBranches: boolean; departmentId: string | null }; type Branch = { logoUrl: string | null; id: string; name: string; code: string; generalManagerId: string | null; departments: Department[]; users: User[] };
const selectClass = 'px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950';

function BranchLogoSettings({ branch }: { branch: Branch }) {
  const tr = useTranslation();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const router = useRouter();

  async function save(selectedFile: File | null) {
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      let logoAssetId: string | null = null;
      if (selectedFile) {
        const form = new FormData();
        form.set('file', selectedFile);
        form.set('scope', 'branch');
        const upload = await fetch('/api/memos/upload-logo', { method: 'POST', body: form });
        const result = await upload.json();
        if (!upload.ok) throw new Error(result.error || 'อัปโหลดโลโก้ไม่สำเร็จ');
        logoAssetId = result.asset.id;
      }
      const response = await fetch(`/api/admin/branches/${branch.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logoAssetId }),
      });
      if (!response.ok) throw new Error((await response.json()).error || 'บันทึกโลโก้ไม่สำเร็จ');
      setFile(null);
      setSaved(true);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'บันทึกโลโก้ไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-lg font-bold">{tr("โลโก้ Memo ประจำสาขา")}</h2>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={branch.logoUrl ?? DEFAULT_S_HOTEL_LOGO_URL} alt={tr("โลโก้ Memo ปัจจุบัน")} className="h-20 w-28 rounded-lg border bg-white object-contain p-2" />
        <div className="space-y-2">
          <label className="block text-sm">{tr("ไฟล์โลโก้ PNG, JPEG หรือ WebP ไม่เกิน 2 MB")}
            <input key={branch.logoUrl ?? 'default'} type="file" accept="image/png,image/jpeg,image/webp"
              disabled={busy} onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="mt-1 block text-sm" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!file || busy} onClick={() => file && void save(file)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50">{tr("บันทึกโลโก้")}</button>
            {branch.logoUrl && <button type="button" disabled={busy} onClick={() => void save(null)}
              className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50">{tr("ใช้โลโก้เริ่มต้น")}</button>}
          </div>
          {error && <p role="alert" className="text-sm text-rose-600">{tr.message(error)}</p>}
          {saved && <p role="status" className="text-sm text-emerald-700">{tr("บันทึกโลโก้แล้ว")}</p>}
        </div>
      </div>
    </section>
  );
}
export function BranchDetailClient({ branch }: { branch: Branch }) {
  const tr = useTranslation();
  const approvers = branch.users.filter((u) => u.isActive && u.isApprover);
  const mutate = async (url: string, body: unknown) => { const response = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (response.ok) location.reload(); else alert(tr.message((await response.json()).error)); };
  return <div className="mt-6 space-y-5">
    <BranchLogoSettings branch={branch} />
    <section className="rounded-2xl border bg-white dark:bg-slate-900 dark:border-slate-800 p-5"><div className="flex items-center gap-2 mb-4"><Building2 className="text-blue-600"/><h2 className="font-bold text-lg">{tr("ผู้จัดการทั่วไป (GM)")}</h2></div><select className={selectClass} value={branch.generalManagerId ?? ''} onChange={(e) => void mutate(`/api/admin/branches/${branch.id}`, { generalManagerId: e.target.value || null })}><option value="">{tr("ยังไม่กำหนด GM")}</option>{approvers.map((u) => <option key={u.id} value={u.id}>{u.fullName ?? u.username}</option>)}</select><p className="mt-2 text-xs text-slate-500">{tr("จะแทน HOD อัตโนมัติเมื่อแผนกไม่มีหัวหน้าแผนก")}</p></section>
    <section className="rounded-2xl border bg-white dark:bg-slate-900 dark:border-slate-800 p-5"><div className="flex items-center gap-2 mb-2"><Network className="text-blue-600"/><h2 className="font-bold text-lg">{tr("Department และ HOD ของสาขา")}</h2></div><p className="text-sm text-slate-500">{tr("แผนกส่วนกลางจะถูกเพิ่มให้ทุกสาขาอัตโนมัติ โดยแต่ละสาขากำหนด HOD ของตนเองได้")}</p>{branch.departments.length === 0 ? <p className="mt-4 text-slate-500">{tr("ยังไม่มี Department ที่เปิดใช้งาน")}</p> : <div className="mt-4 space-y-3">{branch.departments.map((dept) => <DepartmentRow key={dept.id} branchId={branch.id} department={dept} approvers={approvers} generalManagerId={branch.generalManagerId}/>)}</div>}</section>
    <section className="rounded-2xl border bg-white dark:bg-slate-900 dark:border-slate-800 p-5"><div className="flex justify-between items-center"><div className="flex items-center gap-2"><UsersRound className="text-blue-600"/><h2 className="font-bold text-lg">{tr("ผู้ใช้งานในสาขาและผู้บริหารส่วนกลาง (")}{branch.users.length})</h2></div><Link href="/e-documents/admin/approvers" className="px-3 py-2 rounded-lg bg-blue-600 text-white text-sm">{tr("จัดการ Approvers / Reviewers")}</Link></div><div className="mt-4 grid md:grid-cols-2 gap-2">{branch.users.map((u) => <div key={u.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800"><b>{u.fullName ?? u.username}</b><div className="text-xs text-slate-500">{u.position ?? tr("ไม่ระบุตำแหน่ง")} {u.isAllBranches ? tr("· ทุกสาขา") : ''} {u.isApprover ? '· APPROVER' : ''} {u.isReviewer ? '· REVIEWER' : ''}</div></div>)}</div></section>
  </div>;
}
function DepartmentRow({ branchId, department, approvers, generalManagerId }: { branchId: string; department: Department; approvers: User[]; generalManagerId: string | null }) {
  const tr = useTranslation();
  const [hodId, setHodId] = useState(department.hodId ?? '');
  const [skipApprovalHead, setSkipApprovalHead] = useState(department.skipApprovalHead);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState('');
  const gm = approvers.find(user => user.id === generalManagerId);
  const saving = status === 'saving';
  const saved = status === 'saved';

  async function save() {
    setStatus('saving');
    try {
      const response = await fetch(`/api/admin/departments/${department.id}/approval-config`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branchId, hodId: hodId || null, skipApprovalHead }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.branchId !== branchId || result?.departmentId !== department.id) {
        setError(result?.error || 'บันทึกไม่สำเร็จ');
        setStatus('error');
        return;
      }
      setStatus('saved');
    } catch {
      setError('เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองอีกครั้ง');
      setStatus('error');
    }
  }

  return (
    <div className="grid gap-3 items-center p-3 rounded-xl bg-slate-50 dark:bg-slate-800 md:grid-cols-[1fr_1fr_auto]">
      <div>
        <b>{department.name}</b>
        <div className="text-xs text-slate-500">{department.code}</div>
      </div>
      <div className="min-w-0 space-y-2">
        <select
          aria-label={`HOD · ${department.name}`}
          disabled={skipApprovalHead || saving}
          className={`${selectClass} w-full`}
          value={hodId}
          onChange={event => { setHodId(event.target.value); setStatus('idle'); }}
        >
          <option value="">{gm ? tr("ใช้ GM: {0}", gm.fullName ?? gm.username) : tr("ยังไม่มี HOD และยังไม่ได้กำหนด GM")}</option>
          {approvers.map(user => <option key={user.id} value={user.id}>{user.fullName ?? user.username}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={skipApprovalHead} disabled={saving}
            onChange={event => { setSkipApprovalHead(event.target.checked); setStatus('idle'); }} />
          {tr("ข้าม HOD และ GM สำรอง")}
        </label>
      </div>
      <div role="status" aria-live="polite" aria-atomic="true">
        <button type="button" onClick={save} disabled={saving || saved}
          className={`inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white md:w-36 ${
            saved ? 'bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700 disabled:cursor-wait disabled:opacity-70'
          }`}>
          {saving && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {saved && <CheckCircle2 aria-hidden className="size-4" />}
          <span className="sr-only">{department.name} · </span>
          {saving ? tr('กำลังบันทึก...') : saved ? tr('บันทึกแล้ว') : tr('บันทึก')}
        </button>
      </div>
      {status === 'error' && (
        <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300 md:col-span-3">
          {tr.message(error)}
        </p>
      )}
    </div>
  );
}
