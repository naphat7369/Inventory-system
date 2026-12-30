import test from 'node:test';
import assert from 'node:assert/strict';
import { numberForSubmission } from '../src/lib/edocuments/memo-number.ts';
import { tableBreaks } from '../src/lib/memo-table.ts';

const draft = {
  documentNo: null, sequence: null, buddhistYear: null, documentDate: new Date('2026-12-31T16:59:59Z'),
  departmentId: 'hr-id', department: { code: 'HR' },
};

test('numbers are isolated by branch, department and Bangkok Buddhist year, including after revision', async () => {
  const counters = new Map<string, number>();
  const reserve: Parameters<typeof numberForSubmission>[2] = async scope => {
    const key = [scope.branchId, scope.departmentId, scope.buddhistYear].join('/');
    const lastSequence = (counters.get(key) ?? 0) + 1;
    counters.set(key, lastSequence);
    return { lastSequence };
  };
  counters.set('S31/hr-id/2569', 14);
  const s31 = await numberForSubmission(draft, 'S31', reserve);
  assert.equal(s31.documentNo, 'HR 015/2569');
  assert.equal((await numberForSubmission(draft, 'S15', reserve)).documentNo, 'HR 001/2569');
  const it = { ...draft, departmentId: 'it-id', department: { code: 'IT' } };
  assert.equal((await numberForSubmission(it, 'S31', reserve)).documentNo, 'IT 001/2569');
  const nextYear = { ...draft, documentDate: new Date('2026-12-31T17:00:00Z') };
  assert.deepEqual(await numberForSubmission({ ...nextYear, ...s31 }, 'S31', reserve), s31);
  assert.equal((await numberForSubmission(nextYear, 'S31', reserve)).documentNo, 'HR 001/2570');
  assert.equal((await numberForSubmission(draft, 'S31', reserve)).documentNo, 'HR 016/2569');
});

test('page breaks avoid vertically merged cells, including overlapping spans and rowSpan=0', () => {
  assert.deepEqual(tableBreaks([[1, 1], [1, 1], [1, 1]]), [1, 2]);
  assert.deepEqual(tableBreaks([[2, 1], [2], [1], [1, 1]]), [3]);
  assert.deepEqual(tableBreaks([[1], [0, 1], [1], [1]]), [1]);
  assert.deepEqual(tableBreaks([[3], [], []]), []);
});
