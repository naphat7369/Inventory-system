'use client';

import { useTranslation } from '@/i18n/client';
import { useMemo, useState, type FormEvent, type ReactElement, type ReactNode } from 'react';
import Link from 'next/link';
import { switchBranchGm } from '@/lib/edocuments/branch-gm';
import { canApproveInBranch } from '@/lib/edocuments/chain';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle, ArrowDown, ArrowUp, Building2, CheckCircle2,
  FilePlus2, FileType2, Loader2, Mail, Pencil, Plus, Save, Trash2, UserRoundCheck,
} from 'lucide-react';

type Branch = { id: string; name: string; code: string; generalManagerId?: string | null };
type User = {
  id: string; fullName: string | null; username: string; position: string | null;
  branchId: string | null; isAllBranches: boolean; approvalBranchIds: string[]; isApprover: boolean; isReviewer: boolean;
  branch: { name: string; code: string } | null;
};
type ExistingApprover = User & { isActive: boolean; isApprover: boolean };
type Item = {
  id: string; name: string; code: string; description: string | null; branchId: string | null; departmentId: string | null;
  isActive: boolean; sendPdfToIt: boolean;
  branch: { name: string; code: string } | null;
  requiredApprovers: Array<{ approverId: string; stepType: string; approver: ExistingApprover }>;
  filterPermissions: Array<{ userId: string; user: { id: string; username: string; fullName: string | null } }>;
};
type SummaryItem = {
  id: string; name: string; code: string; isActive: boolean; sendPdfToIt: boolean;
  branch: { name: string; code: string } | null;
  department: { name: string } | null;
  _count: { requiredApprovers: number; filterPermissions: number; memos: number };
};

export function MemoTypesClient({ memoTypes, branches, departments }: { memoTypes: SummaryItem[]; branches: Branch[]; departments: Branch[] }) {
  const tr = useTranslation();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreating(true);
    setCreateError('');
    const form = event.currentTarget;
    const data = new FormData(form);
    const response = await fetch('/api/admin/memo-types', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: data.get('name'), code: data.get('code'),
        branchId: data.get('branchId') || null, departmentId: data.get('departmentId') || null,
        sendPdfToIt: data.get('sendPdfToIt') === 'on',
      }),
    });
    setCreating(false);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setCreateError(body.error ?? 'ไม่สามารถสร้างประเภท Memo ได้');
      return;
    }
    router.push(`/e-documents/admin/memo-types/${body.id}`);
  };

  const activeCount = memoTypes.filter((item) => item.isActive).length;
  const ruleCount = memoTypes.reduce((sum, item) => sum + item._count.requiredApprovers, 0);

  return (
    <div className="mt-6 space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat icon={<FileType2 />} label={tr("ประเภท Memo ทั้งหมด")} value={memoTypes.length} />
        <Stat icon={<CheckCircle2 />} label={tr("กำลังใช้งาน")} value={activeCount} tone="emerald" />
        <Stat icon={<UserRoundCheck />} label={tr("Required Approver Rules")} value={ruleCount} tone="indigo" />
      </div>

      <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950"><FilePlus2 className="h-5 w-5"/></span>
          <div><h2 className="font-bold">{tr("เพิ่มประเภท Memo")}</h2><p className="text-xs text-slate-500">{tr("เมื่อสร้างแล้ว ระบบจะเปิดหน้าแก้ไข Workflow ของ Type นั้นทันที")}</p></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:items-end">
          <Field label={tr("ชื่อประเภท Memo")} required><input required name="name" placeholder={tr("เช่น Memo-Clearcard")} className={inputClass}/></Field>
          <Field label={tr("รหัส")} required><input required name="code" placeholder={tr("เช่น CLEARCARD")} className={inputClass}/></Field>
          <DepartmentScope departments={departments} />
          <Field label={tr("ขอบเขตสาขา")}><select name="branchId" className={inputClass}><option value="">{tr("ทุกสาขา")}</option>{branches.map((branch) => <option value={branch.id} key={branch.id}>{branch.name} ({branch.code})</option>)}</select></Field>
          <label className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold dark:border-slate-700"><input type="checkbox" name="sendPdfToIt" className="h-4 w-4 accent-blue-600"/><Mail className="h-4 w-4 text-slate-400"/> {tr("ส่ง PDF ให้ IT")}</label>
          <button disabled={creating} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60">{creating ? <Loader2 className="h-4 w-4 animate-spin"/> : <Plus className="h-4 w-4"/>}{creating ? tr("กำลังเพิ่ม...") : tr("เพิ่มประเภท")}</button>
        </div>
        {createError && <p role="alert" className="mt-3 flex items-center gap-2 text-sm font-semibold text-rose-600"><AlertTriangle className="h-4 w-4"/>{tr.message(createError)}</p>}
      </form>

      <div className="grid gap-4 lg:grid-cols-2">
        {memoTypes.map((item) => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="truncate text-lg font-bold">{item.name}</h2><span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{item.code}</span></div><div className="mt-2 flex flex-wrap gap-2 text-xs"><span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300"><Building2 className="h-3.5 w-3.5"/>{item.branch ? `${item.branch.name} (${item.branch.code})` : tr("ทุกสาขา")}</span><span className={`rounded-full px-2.5 py-1 font-bold ${item.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{item.isActive ? tr("Active") : tr("Inactive")}</span><span className="rounded-full bg-slate-100 px-2.5 py-1 dark:bg-slate-800">{item.department?.name ?? tr("ทุกแผนก")}</span></div></div><Link href={`/e-documents/admin/memo-types/${item.id}`} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700"><Pencil className="h-4 w-4"/>{tr("แก้ไข")}</Link></div><div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center dark:border-slate-800"><Summary label={tr("Workflow")} value={item._count.requiredApprovers}/><Summary label={tr("สิทธิ์ Filter")} value={item._count.filterPermissions}/><Summary label="Memo" value={item._count.memos}/></div></article>)}
        {!memoTypes.length && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900"><FileType2 className="mx-auto h-10 w-10 text-slate-300"/><h2 className="mt-3 font-bold">{tr("ยังไม่มีประเภท Memo")}</h2><p className="mt-1 text-sm text-slate-500">{tr("เพิ่มประเภทแรกจากแบบฟอร์มด้านบน")}</p></div>}
      </div>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  const tr = useTranslation();
  return <div><div className="text-xl font-extrabold text-slate-800 dark:text-slate-100">{value}</div><div className="text-[11px] font-semibold text-slate-500">{tr(label)}</div></div>;
}

function DepartmentScope({ departments, departmentId }: { departments: Branch[]; departmentId?: string | null }) {
  const tr = useTranslation();
  return <Field label={tr("ขอบเขตแผนก")}><select name="departmentId" defaultValue={departmentId ?? ''} className={inputClass}>
    <option value="">{tr("ทุกแผนก")}</option>
    {departmentId && !departments.some((department) => department.id === departmentId) && <option value={departmentId}>{tr("แผนกเดิม (ปิดใช้งาน)")}</option>}
    {departments.map((department) => <option key={department.id} value={department.id}>{department.name} ({department.code})</option>)}
  </select></Field>;
}

export function MemoTypeEditor({ item, branches, users: allUsers, departments }: {
  item: Item; branches: Branch[]; users: User[]; departments: Branch[];
}) {
  const tr = useTranslation();
  const router = useRouter();
  const [branchId, setBranchId] = useState(item.branchId ?? '');
  const branchChanged = branchId !== (item.branchId ?? '');
  const branch = branches.find(value => value.id === branchId);
  const eligibleUsers = useMemo(() => allUsers.filter(user =>
    (user.isApprover || user.isReviewer) && (!branchId || canApproveInBranch(user, branchId))
  ), [allUsers, branchId]);
  const initialSteps = item.requiredApprovers.map((rule) => ({ userId: rule.approverId, stepType: rule.stepType === 'REVIEWER' ? 'REVIEWER' as const : 'APPROVER' as const }));
  const initialFilterIds = item.filterPermissions.map((permission) => permission.userId);
  const [steps, setSteps] = useState(initialSteps);
  const [filterUserIds, setFilterUserIds] = useState(initialFilterIds);
  const [selectedId, setSelectedId] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const existingById = useMemo(() => new Map(item.requiredApprovers.map((rule) => [rule.approverId, rule.approver])), [item.requiredApprovers]);
  const eligibleById = useMemo(() => new Map(eligibleUsers.map((user) => [user.id, user])), [eligibleUsers]);
  const workflowDirty = JSON.stringify(steps) !== JSON.stringify(initialSteps) || filterUserIds.join('|') !== initialFilterIds.join('|');

  const dirty = workflowDirty || branchChanged;
  const gm = branch?.generalManagerId ? eligibleById.get(branch.generalManagerId) : undefined;
  const invalidWorkflow = steps.some(step => {
    const user = eligibleById.get(step.userId);
    return !user || !(step.stepType === 'REVIEWER' ? user.isReviewer : user.isApprover);
  });

  const changeBranch = (nextId: string) => {
    setSteps(switchBranchGm(steps, branches, branchId, nextId));
    setSelectedId('');
    setBranchId(nextId);
    setMessage(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if ((dirty && invalidWorkflow) || (workflowDirty && !steps.length)) {
      setMessage({ type: 'error', text: 'กรุณาตรวจสอบผู้อนุมัติและผู้ตรวจสอบของสาขาที่เลือก' });
      return;
    }
    const data = new FormData(event.currentTarget);
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/memo-types/${item.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: data.get('name'), code: data.get('code'), description: data.get('description') || null,
          branchId: branchId || null, departmentId: data.get('departmentId') || null,
          sendPdfToIt: data.get('sendPdfToIt') === 'on', isActive: data.get('isActive') === 'on',
          ...(workflowDirty ? { workflow: { steps, filterUserIds } } : {}),
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) return setMessage({ type: 'error', text: body.error ?? 'บันทึกข้อมูล Memo Type ไม่สำเร็จ' });
      setMessage({ type: 'success', text: workflowDirty ? 'บันทึกข้อมูลและลำดับอนุมัติแล้ว' : 'บันทึกข้อมูล Memo Type แล้ว' });
      router.refresh();
    } catch {
      setMessage({ type: 'error', text: 'บันทึกข้อมูล Memo Type ไม่สำเร็จ' });
    } finally {
      setSaving(false);
    }
  };

  const move = (index: number, direction: number) => {
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    [next[index], next[target]] = [next[target], next[index]];
    setSteps(next);
    setMessage(null);
  };
  const add = () => {
    if (!eligibleById.has(selectedId) || steps.some((step) => step.userId === selectedId)) return;
    const selectedUser = eligibleById.get(selectedId);
    setSteps([...steps, { userId: selectedId, stepType: selectedUser?.isApprover ? 'APPROVER' : 'REVIEWER' }]);
    setSelectedId('');
    setMessage(null);
  };
  const save = async () => {
    setSaving(true);
    setMessage(null);
    const response = await fetch(`/api/admin/memo-types/${item.id}/required-approvers`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ steps, filterUserIds }),
    });
    setSaving(false);
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setMessage({ type: 'error', text: body.error ?? 'บันทึกลำดับไม่สำเร็จ' });
      return;
    }
    setMessage({ type: 'success', text: 'บันทึกลำดับผู้อนุมัติเรียบร้อยแล้ว' });
    router.refresh();
  };

  const removeMemoType = async () => {
    setDeleting(true);
    setMessage(null);
    const response = await fetch(`/api/admin/memo-types/${item.id}`, { method: 'DELETE' });
    setDeleting(false);
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setMessage({ type: 'error', text: body.error ?? 'ไม่สามารถลบประเภท Memo ได้' });
      setConfirmDelete(false);
      return;
    }
    router.push('/e-documents/admin/memo-types');
    router.refresh();
  };

  const available = eligibleUsers.filter((user) => !steps.some((step) => step.userId === user.id));

  return (
    <div className="space-y-5">
    <form id="memo-type-settings" onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"><div className="mb-4 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950"><FileType2 className="h-5 w-5"/></span><div><h2 className="font-bold">{tr("ข้อมูล Memo Type")}</h2><p className="text-xs text-slate-500">{tr("ชื่อ รหัส สถานะ และขอบเขตสาขา")}</p></div></div><div className="grid gap-3 md:grid-cols-2"><Field label={tr("ชื่อประเภท Memo")} required><input required name="name" defaultValue={item.name} className={inputClass}/></Field><Field label={tr("รหัส")} required><input required name="code" defaultValue={item.code} className={inputClass}/></Field><Field label={tr("ขอบเขตสาขา")}><select name="branchId" value={branchId} disabled={saving} onChange={event => changeBranch(event.target.value)} className={inputClass}><option value="">{tr("ทุกสาขา")}</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name} ({branch.code})</option>)}</select>
        {branchId && <span className="mt-1 block text-xs text-slate-500">
          {gm ? tr("GM ประจำสาขา: {0}", gm.fullName || gm.username) : tr("ยังไม่กำหนด GM")}
        </span>}
      </Field><DepartmentScope departments={departments} departmentId={item.departmentId}/><Field label={tr("รายละเอียด")}><input name="description" defaultValue={item.description ?? ''} className={inputClass}/></Field></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800"><div className="flex flex-wrap gap-4"><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="isActive" defaultChecked={item.isActive} className="h-4 w-4 accent-blue-600"/>{tr("เปิดใช้งาน")}</label><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="sendPdfToIt" defaultChecked={item.sendPdfToIt} className="h-4 w-4 accent-blue-600"/><Mail className="h-4 w-4 text-slate-400"/>{tr("ส่ง PDF ให้ IT")}</label></div><div className="flex items-center gap-3">{message && <span className={`text-sm font-semibold ${message.type === 'success' ? 'text-emerald-600' : 'text-rose-600'}`}>{tr.message(message.text)}</span>}<button disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin"/> : <Save className="h-4 w-4"/>}{saving ? tr("กำลังบันทึก...") : (branchChanged || workflowDirty ? tr("บันทึกข้อมูลและ Workflow") : tr("บันทึกข้อมูล"))}</button></div></div></form>
    {branchChanged && invalidWorkflow && (
      <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
        {branchId && !gm ? tr("กรุณาเลือก GM สำหรับสาขานี้หรือตรวจสอบลำดับอนุมัติ") : tr("กรุณาตรวจสอบผู้อนุมัติและผู้ตรวจสอบของสาขาที่เลือก")}
      </p>
    )}
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <header className="flex flex-col gap-4 border-b border-slate-100 p-5 dark:border-slate-800 sm:flex-row sm:items-start sm:justify-between">
        <div><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold">{item.name}</h2><span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{item.code}</span></div><div className="mt-2 flex flex-wrap gap-2 text-xs"><span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300"><Building2 className="h-3.5 w-3.5"/>{branch ? `${branch.name} (${branch.code})` : tr("ทุกสาขา")}</span><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${item.sendPdfToIt ? 'bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}><Mail className="h-3.5 w-3.5"/>{item.sendPdfToIt ? tr("ส่ง PDF ให้ IT") : tr("ไม่ส่ง PDF ให้ IT")}</span></div></div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`w-fit rounded-full px-3 py-1 text-xs font-bold ${item.isActive ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}>{item.isActive ? '● Active' : tr("Inactive")}</span>
          {confirmDelete ? <><button type="button" onClick={() => void removeMemoType()} disabled={deleting} className="inline-flex h-9 items-center gap-2 rounded-lg bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60">{deleting ? <Loader2 className="h-4 w-4 animate-spin"/> : <Trash2 className="h-4 w-4"/>}{deleting ? tr("กำลังลบ...") : tr("ยืนยันลบ")}</button><button type="button" onClick={() => setConfirmDelete(false)} disabled={deleting} className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{tr("ยกเลิก")}</button></> : <button type="button" onClick={() => setConfirmDelete(true)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-rose-200 px-3 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950"><Trash2 className="h-4 w-4"/>{tr("ลบประเภท")}</button>}
        </div>
      </header>

      <div className="p-5">
        <div className="mb-3 flex items-center justify-between"><div><h3 className="font-bold">{tr("ลำดับผู้อนุมัติและผู้ตรวจสอบ")}</h3><p className="text-xs text-slate-500">{tr("ผู้ตรวจสอบอนุมัติหรือตีกลับได้โดยไม่ลงลายเซ็น")}</p></div><span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{steps.length} {tr("ขั้นตอน")}</span></div>
        <div className="space-y-2">
          {steps.map((step, index) => {
            const id = step.userId;
            const user = eligibleById.get(id) ?? existingById.get(id) ?? allUsers.find(candidate => candidate.id === id);
            const valid = eligibleById.has(id) && Boolean(user) && (step.stepType === 'REVIEWER' ? Boolean(user?.isReviewer) : Boolean(user?.isApprover));
            return (
              <div key={id} className={`grid gap-3 rounded-xl border p-3 sm:grid-cols-[40px_minmax(0,1fr)_auto] sm:items-center ${valid ? 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70' : 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30'}`}>
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-white text-sm font-extrabold text-blue-700 shadow-sm dark:bg-slate-900 dark:text-blue-300">{index + 1}</span>
                <div className="min-w-0"><div className="truncate font-bold">{user?.fullName ?? user?.username ?? tr("ไม่พบข้อมูลผู้ใช้งาน")}</div><div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-slate-500"><span>@{user?.username ?? 'unknown'}</span>{user?.position && <span>· {user.position}</span>}<span>· {user?.isAllBranches ? tr("ทุกสาขา") : user?.branch?.name ?? tr("ไม่ระบุสาขา")}</span>{!valid && <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-300"><AlertTriangle className="h-3.5 w-3.5"/>{tr("สิทธิ์หรือขอบเขตสาขาไม่ถูกต้อง กรุณาลบหรือแก้ข้อมูล User")}</span>}</div></div>
                <div className="flex items-center justify-end gap-1"><select aria-label={tr("ประเภทขั้นตอน")} value={step.stepType} onChange={(event) => setSteps(steps.map((value, stepIndex) => stepIndex === index ? { ...value, stepType: event.target.value as 'APPROVER' | 'REVIEWER' } : value))} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"><option value="APPROVER" disabled={!user?.isApprover}>{tr("ผู้อนุมัติ")}</option><option value="REVIEWER" disabled={!user?.isReviewer}>{tr("ผู้ตรวจสอบ")}</option></select><IconButton label={tr("เลื่อนขึ้น")} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp/></IconButton><IconButton label={tr("เลื่อนลง")} disabled={index === steps.length - 1} onClick={() => move(index, 1)}><ArrowDown/></IconButton><IconButton label={tr("นำออก")} danger onClick={() => { setSteps(steps.filter((value) => value.userId !== id)); setMessage(null); }}><Trash2/></IconButton></div>
              </div>
            );
          })}
          {!steps.length && <div className="rounded-xl border border-dashed border-slate-300 p-7 text-center text-sm text-slate-500 dark:border-slate-700">{tr("ยังไม่มีขั้นตอน กรุณาเลือกผู้ใช้งานด้านล่าง")}</div>}
        </div>

        <div className="mt-4 flex flex-col gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60 sm:flex-row sm:items-center"><select value={selectedId} onChange={(event) => setSelectedId(event.target.value)} className={`${inputClass} flex-1`}><option value="">{tr("เลือกผู้อนุมัติหรือผู้ตรวจสอบ")}</option>{available.map((user) => <option value={user.id} key={user.id}>{user.fullName ?? user.username} — {user.isApprover && user.isReviewer ? tr("Approver / Reviewer") : user.isApprover ? tr("Approver") : tr("Reviewer")} — {user.position ?? tr("ไม่ระบุตำแหน่ง")} ({user.isAllBranches ? tr("ทุกสาขา") : user.branch?.name ?? tr("ไม่ระบุสาขา")})</option>)}</select><button type="button" onClick={add} disabled={!selectedId} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 text-sm font-bold text-blue-700 hover:bg-blue-50 disabled:opacity-50 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300"><Plus className="h-4 w-4"/>{tr("เพิ่มเข้า Workflow")}</button></div>

        <div className="mt-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700"><h3 className="font-bold">{tr("สิทธิ์ Filter Memo type นี้")}</h3><p className="mb-3 text-xs text-slate-500">{tr("ผู้ใช้ที่เลือกจะเห็น Memo type นี้ในตัวกรองกล่องงานอนุมัติ กด Ctrl เพื่อเลือกหลายคน")}</p><select multiple value={filterUserIds} onChange={(event) => setFilterUserIds(Array.from(event.target.selectedOptions, (option) => option.value))} className="min-h-36 w-full rounded-xl border border-slate-200 bg-white p-2 text-sm dark:border-slate-700 dark:bg-slate-950">{allUsers.filter((user) => user.isApprover || user.isReviewer).map((user) => <option key={user.id} value={user.id}>{user.fullName ?? user.username} (@{user.username}) — {user.isApprover && user.isReviewer ? tr("Approver / Reviewer") : user.isApprover ? tr("Approver") : tr("Reviewer")}</option>)}</select></div>

        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"><div className="min-h-5 text-sm">{message && <span className={`inline-flex items-center gap-2 font-semibold ${message.type === 'success' ? 'text-emerald-600' : 'text-rose-600'}`}>{message.type === 'success' ? <CheckCircle2 className="h-4 w-4"/> : <AlertTriangle className="h-4 w-4"/>}{tr.message(message.text)}</span>}{!message && dirty && <span className="text-amber-600">{tr("มีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก")}</span>}</div><button disabled={!steps.length || !dirty || saving} type={branchChanged ? "submit" : "button"} form={branchChanged ? "memo-type-settings" : undefined} onClick={branchChanged ? undefined : () => void save()} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin"/> : <Save className="h-4 w-4"/>}{saving ? tr("กำลังบันทึก...") : branchChanged ? tr("บันทึกข้อมูลและ Workflow") : tr("บันทึก Workflow และสิทธิ์")}</button></div>
      </div>
    </section>
    </div>
  );
}

function Stat({ icon, label, value, tone = 'blue' }: { icon: ReactNode; label: string; value: number; tone?: 'blue' | 'emerald' | 'indigo' }) {
  const tr = useTranslation();
  const colors = { blue: 'bg-blue-50 text-blue-600 dark:bg-blue-950', emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950', indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950' };
  return <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"><span className={`grid h-11 w-11 place-items-center rounded-xl ${colors[tone]}`}>{icon}</span><div><div className="text-2xl font-extrabold">{value}</div><div className="text-xs font-semibold text-slate-500">{tr(label)}</div></div></div>;
}

function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  const tr = useTranslation();
  return <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">{tr(label)}{required && <span className="ml-1 text-rose-500">*</span>}</span>{children}</label>;
}

function IconButton({ label, disabled, danger, onClick, children }: { label: string; disabled?: boolean; danger?: boolean; onClick: () => void; children: ReactElement<{ className?: string }> }) {
  const tr = useTranslation();
  return <button type="button" aria-label={tr(label)} title={tr(label)} disabled={disabled} onClick={onClick} className={`grid h-9 w-9 place-items-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-30 ${danger ? 'text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950' : 'text-slate-600 hover:bg-white hover:shadow-sm dark:text-slate-300 dark:hover:bg-slate-900'}`}>{children}</button>;
}

const inputClass = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950';
