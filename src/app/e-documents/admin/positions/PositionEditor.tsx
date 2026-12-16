'use client';

import { useState, type FormEvent } from 'react';
import { Plus, Save } from 'lucide-react';
import Link from 'next/link';
import { useTranslation } from '@/i18n/client';
import { canApproveInBranch } from '@/lib/edocuments/chain';

type Position = { id: string; name: string; assignments: { branchId: string; userId: string }[] };
type Branch = { id: string; code: string; name: string; generalManagerId: string | null };
type User = {
  id: string; username: string; fullName: string | null; isReviewer: boolean; isApprover: boolean;
  branchId: string | null; approvalBranchIds: string[]; isAllBranches: boolean;
};
const field = 'w-full rounded-xl border border-slate-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950';
const panel = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900';

export function PositionEditor({ positions, branches, users }: {
  positions: Position[]; branches: Branch[]; users: User[];
}) {
  const tr = useTranslation();
  const [items, setItems] = useState(positions);
  const [selected, setSelected] = useState('BRANCH_GM');
  const position = items.find(item => item.id === selected);
  const isGm = selected === 'BRANCH_GM';
  const [name, setName] = useState('GM');
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const current = (branch: Branch) => isGm ? branch.generalManagerId ?? ''
    : position?.assignments.find(row => row.branchId === branch.id)?.userId ?? '';
  const assignments = branches.flatMap(branch => {
    const userId = changes[branch.id];
    return userId === undefined || userId === current(branch) ? [] : [{ branchId: branch.id, userId: userId || null }];
  });
  const dirty = name !== (position?.name ?? '') || assignments.length > 0;

  function open(item?: Position) {
    if (dirty && !window.confirm(tr('ละทิ้งการเปลี่ยนแปลงที่ยังไม่ได้บันทึกหรือไม่?'))) return;
    setSelected(item?.id ?? '');
    setName(item?.name ?? '');
    setChanges({});
    setMessage(null);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving || isGm || !name.trim()) return;
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch('/api/admin/workflow-positions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selected || undefined, name, assignments }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setItems([...items.filter(item => item.id !== data.id), data]);
      setSelected(data.id);
      setName(data.name);
      setChanges({});
      setMessage({ error: false, text: 'บันทึกตำแหน่งและสาขาแล้ว' });
    } catch (error) {
      setMessage({ error: true, text: error instanceof Error && error.message || 'บันทึกไม่สำเร็จ' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid items-start gap-5 md:grid-cols-[260px_1fr]">
      <aside className={panel}>
        <button type="button" disabled={saving} onClick={() => open()}
          className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 p-3 text-sm font-bold text-white">
          <Plus size={16}/>{tr('เพิ่มตำแหน่ง')}
        </button>
        {items.map(item => (
          <button key={item.id} type="button" disabled={saving} onClick={() => open(item)}
            aria-pressed={selected === item.id}
            className="block w-full break-words rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-slate-100 aria-pressed:bg-blue-50 aria-pressed:text-blue-700 dark:hover:bg-slate-800 dark:aria-pressed:bg-blue-950 dark:aria-pressed:text-blue-200">
            {item.id === 'BRANCH_GM' ? tr('GM ประจำสาขา (อัตโนมัติ)') : item.name}
          </button>
        ))}
      </aside>
      <form className={panel} onSubmit={save}>
        <fieldset disabled={saving}>
          {isGm ? <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold">{tr('GM ประจำสาขา (อัตโนมัติ)')}</h2>
            <Link href="/e-documents/admin/branches" className="text-sm font-semibold text-blue-600">{tr('ตั้งค่า GM ในหน้าสาขา')} →</Link>
          </div> : <label className="block text-sm font-bold">{tr('ชื่อตำแหน่ง')}
            <input name="name" className={field + ' mt-2'} value={name} required maxLength={100} placeholder="HR Manager"
              onChange={event => { setName(event.target.value); setMessage(null); }} />
          </label>}
          <p className="my-4 text-xs text-slate-500">{tr('เลือกได้เฉพาะผู้มีสิทธิ์ในสาขานั้น สาขาที่เว้นว่างจะส่ง Memo ที่ใช้ตำแหน่งนี้ไม่ได้')}</p>
          {branches.map(branch => {
            const options = users.filter(user => canApproveInBranch(user, branch.id));
            const value = changes[branch.id] ?? current(branch);
            return (
              <label key={branch.id} className="grid items-center gap-2 border-t border-slate-100 py-3 text-sm dark:border-slate-700 sm:grid-cols-[35%_1fr]">
                <span className="font-semibold">{branch.name} ({branch.code})</span>
                <select className={field} disabled={isGm} value={value}
                  onChange={event => { setChanges({ ...changes, [branch.id]: event.target.value }); setMessage(null); }}>
                  <option value="">{tr('ยังไม่กำหนด')}</option>
                  {value && !options.some(user => user.id === value) && <option disabled value={value}>{tr('บัญชีเดิมไม่มีสิทธิ์ในสาขานี้')}</option>}
                  {options.map(user => <option key={user.id} value={user.id}>
                    {user.fullName || user.username} (@{user.username}) · {user.isApprover && user.isReviewer ? tr('Approver / Reviewer') : user.isApprover ? tr('Approver') : tr('Reviewer')}
                  </option>)}
                </select>
              </label>
            );
          })}
          {!isGm && <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span role="status" className={message?.error ? 'text-sm text-rose-600' : 'text-sm text-emerald-600'}>{message && tr.message(message.text)}</span>
            <button disabled={!dirty || !name.trim()} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">
              <Save size={16}/>{saving ? tr('กำลังบันทึก...') : tr('บันทึก')}
            </button>
          </div>}
        </fieldset>
      </form>
    </div>
  );
}
