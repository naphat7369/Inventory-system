import { formatInTimeZone } from 'date-fns-tz';

type MemoForNumbering = {
  documentNo: string | null;
  sequence: number | null;
  buddhistYear: number | null;
  documentDate: Date;
  departmentId: string;
  department: { code: string };
};

export async function numberForSubmission(
  memo: MemoForNumbering,
  branchId: string,
  reserve: (scope: { branchId: string; departmentId: string; buddhistYear: number }) => Promise<{ lastSequence: number }>,
) {
  // Revisions keep the issued number, including its original year.
  if (memo.documentNo) {
    return { documentNo: memo.documentNo, sequence: memo.sequence, buddhistYear: memo.buddhistYear };
  }
  const buddhistYear = Number(formatInTimeZone(memo.documentDate, 'Asia/Bangkok', 'yyyy')) + 543;
  const { lastSequence: sequence } = await reserve({ branchId, departmentId: memo.departmentId, buddhistYear });
  const documentNo = `${memo.department.code} ${String(sequence).padStart(3, '0')}/${buddhistYear}`;
  return { documentNo, sequence, buddhistYear };
}
