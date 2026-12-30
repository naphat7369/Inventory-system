'use client';

import { Mail, X } from 'lucide-react';
import { SearchableSelect, type SearchableSelectOption } from '@/app/memos/components/SearchableSelect';
import { pdfEmail } from '@/lib/edocuments/pdf-email.mjs';
import { useTranslation } from '@/i18n/client';

export type PdfUser = { id: string; fullName: string | null; username: string; email: string | null };
type PickerProps = {
  ids: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  saved?: { userId: string; user: { username: string } }[];
};

export function UserPicker({ ids, onChange, options, placeholder, saved, disabled }: PickerProps & {
  options: SearchableSelectOption[]; placeholder: string;
}) {
  const tr = useTranslation();
  const selected = new Set(ids);
  const labels = new Map(options.map(option => [option.value, option.label]));
  return (
    <div className="space-y-2">
      <SearchableSelect value="" options={options.filter(option => !selected.has(option.value))}
        ariaLabel={placeholder} placeholder={placeholder} disabled={disabled} emptyText={tr('ไม่พบผู้ใช้ที่เลือกได้')}
        onChange={id => { if (id && !selected.has(id)) onChange([...ids, id]); }} />
      {!!ids.length && <div className="flex flex-wrap gap-2">
        {ids.map(id => {
          const name = labels.get(id);
          const text = name ?? tr('บัญชีที่ใช้ไม่ได้ · {0}', saved?.find(row => row.userId === id)?.user.username ?? id);
          return (
            <button key={id} type="button" disabled={disabled} aria-label={tr('นำ {0} ออก', text)}
              onClick={() => onChange(ids.filter(value => value !== id))}
              className={'inline-flex max-w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium ' +
                (name ? 'bg-blue-50 text-blue-800 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-200' : 'bg-amber-50 text-amber-800')}>
              <span className="break-all">{text}</span><X size={14} className="shrink-0"/>
            </button>
          );
        })}
      </div>}
    </div>
  );
}

export type AccessUser = PdfUser & {
  branch: { code: string } | null;
  department: { code: string } | null;
};

export function MemoAccessPicker({ users, ids, onChange, saved, disabled }: {
  users: AccessUser[];
  ids: string[] | null;
  onChange: (ids: string[] | null) => void;
  saved?: PickerProps['saved'];
  disabled: boolean;
}) {
  const tr = useTranslation();
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-3 rounded-xl border border-slate-200 p-4 sm:col-span-2 lg:col-span-full dark:border-slate-700">
      <legend className="px-1 text-sm font-semibold">{tr('สิทธิ์สร้างและดูรายการ Memo')}</legend>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <input type="radio" name="access" checked={ids === null} onChange={() => onChange(null)} className="accent-blue-600"/>
          {tr('ทุกคนตามขอบเขตสาขาและแผนก')}
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="access" checked={ids !== null} onChange={() => onChange(saved?.map(row => row.userId) ?? [])} className="accent-blue-600"/>
          {tr('เฉพาะผู้ใช้ที่เลือก')}{ids && ' (' + ids.length + ')'}
        </label>
      </div>
      {ids && <>
        <UserPicker ids={ids} onChange={onChange} saved={saved} disabled={disabled}
          options={users.map(user => ({
            value: user.id,
            label: [user.fullName, '@' + user.username, user.department?.code, user.branch?.code].filter(Boolean).join(' · '),
            searchText: user.email ?? '',
          }))}
          placeholder={tr('ค้นหาด้วยชื่อ ชื่อผู้ใช้ แผนก หรือสาขา')}/>
        {!ids.length && <p role="alert" className="text-xs text-amber-700 dark:text-amber-300">{tr('กรุณาเลือกผู้ใช้งานที่เปิดใช้งานอย่างน้อย 1 คน')}</p>}
      </>}
      <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
        {tr('มีผลกับเอกสารเก่าและใหม่ ผู้มีสิทธิ์เห็นเอกสารของตนทุกสาขา และเอกสารที่ส่งแล้วของแผนกและสาขาหลักเดียวกัน')}
        {' '}{tr('ไม่เปลี่ยนสิทธิ์ Admin การอนุมัติ หรือผู้รับ PDF อัตโนมัติ')}
      </p>
    </fieldset>
  );
}

export function PdfRecipients({ users, ...props }: PickerProps & { users: PdfUser[] }) {
  const tr = useTranslation();
  const options = users.flatMap(user => {
    const email = pdfEmail(user.email);
    return email ? [{ value: user.id, label: (user.fullName || user.username) + ' · ' + email, searchText: user.username }] : [];
  });
  return (
    <div className="min-w-0 sm:col-span-2">
      <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <Mail size={16} className="text-blue-600"/>{tr('ผู้รับ PDF อัตโนมัติเพิ่มเติม')} ({props.ids.length})
      </h3>
      <p className="mb-2 text-xs text-slate-500">{tr('ส่งแยกให้แต่ละคนเมื่ออนุมัติครบและ PDF พร้อม ผู้จัดทำยังได้รับตามปกติ เลือกได้หลายบัญชีที่มีอีเมล')}</p>
      <UserPicker {...props} options={options} placeholder={tr('ค้นหาผู้รับด้วยชื่อ ชื่อผู้ใช้ หรืออีเมล')} />
    </div>
  );
}
