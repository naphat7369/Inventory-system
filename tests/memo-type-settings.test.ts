import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultTypeFilters, filterMemoTypes } from '../src/lib/edocuments/memo-type-list.ts';
import { createMemoTypeSchema, updateMemoTypeSchema } from '../src/lib/edocuments/schemas.ts';
import { pdfEmail } from '../src/lib/edocuments/pdf-email.mjs';
import { queuePdfCopies, canSendPdfCopy } from '../scripts/edocuments-pdf-recipients.mjs';

test('memo type search combines scope, status and words without changing creation order', () => {
  const global = { name: 'ลาพัก', code: 'LEAVE-02', description: null, isActive: true, branchId: null, departmentId: null, branch: null, department: null };
  const local = { ...global, code: 'LEAVE-01', branchId: 'a', departmentId: 'b', isActive: false,
    branch: { name: 'Hotel', code: 'S31' }, department: { name: 'Accounts', code: 'ACC' } };
  const rows = [global, local];
  const filter = (args: Partial<typeof defaultTypeFilters>) => filterMemoTypes(rows, { ...defaultTypeFilters, ...args });
  assert.deepEqual(filter({ query: '  s31 ลาพัก Acc ', status: 'inactive', branch: 'a', department: 'b' }), [local]);
  assert.deepEqual(filter({ query: 'leave', order: 'oldest' }), [local, global]);
  assert.deepEqual(filter({ branch: '*', department: '*' }), [global]);
  assert.deepEqual(filter({ query: 'leave-01', status: 'active' }), []);
  assert.deepEqual(filter({}), [global, local]);
});

test('recipient IDs can be cleared, are unique, and remain untouched during unrelated edits', () => {
  const fields = { name: 'Leave', code: 'LV' };
  assert.deepEqual(createMemoTypeSchema.parse(fields).pdfRecipientIds, []);
  assert.deepEqual(updateMemoTypeSchema.parse({ name: 'Leave' }), { name: 'Leave' });
  assert.deepEqual(updateMemoTypeSchema.parse({ pdfRecipientIds: [] }).pdfRecipientIds, []);
  assert.equal(updateMemoTypeSchema.safeParse({ pdfRecipientIds: ['a', 'a'] }).success, false);
  assert.equal(pdfEmail('x@y.test,second@other.test'), '');
  assert.equal(pdfEmail('a,b@example.test'), '');
  assert.equal(pdfEmail(' USER@Example.test '), 'user@example.test');
});

test('PDF copies use separate idempotent jobs, deduplicate the author and only reach current assignees', async () => {
  const memo = { id: 'memo', memoTypeId: 'type', createdById: 'author', approvalStatus: 'APPROVED' };
  const job = { memoVersionId: 'v1', pdfRecipientIds: ['author', 'a', 'b', 'c', 'd', 'inactive', 'removed'] };
  const recipients = [
    ['author', 'writer@example.test'], ['a', 'A@example.test'], ['b', 'a@EXAMPLE.test'],
    ['c', 'c@example.test'], ['d', 'writer@example.test'], ['later', 'late@example.test'],
    ['inactive', 'disabled@example.test'],
  ].map(([userId, email]) => ({ userId, user: { email, isActive: userId !== 'inactive' } }));
  const deliveries = new Map();
  const db = {
    memoTypePdfRecipient: {
      findMany: ({ where }: { where: { userId: { in: string[] }; user: { isActive: boolean } } }) =>
        recipients.filter(row => where.userId.in.includes(row.userId) && row.user.isActive === where.user.isActive),
      findUnique: () => recipients[1],
    },
    emailDelivery: {
      upsert: ({ create }: { create: { idempotencyKey: string } }) => deliveries.set(create.idempotencyKey, create),
    },
  };
  await queuePdfCopies(db, memo, { memoVersionId: 'old' }, null);
  await queuePdfCopies(db, { ...memo, approvalStatus: 'DRAFT' }, job, null);
  assert.equal(deliveries.size, 0);
  for (let i = 0; i < 2; i++) await queuePdfCopies(db, memo, job, 'writer@example.test');
  const copies = [...deliveries.values()];
  assert.deepEqual(copies.map(d => d.recipient), ['a@example.test', 'c@example.test']);
  assert.ok(copies.every(d => d.template === 'MEMO_OFFICIAL_PDF' && d.memoVersionId === 'v1'));
  assert.ok(await canSendPdfCopy(db, memo, copies[0], 'type'));
  recipients[1].user.email = 'changed@example.test';
  assert.equal(await canSendPdfCopy(db, memo, copies[0], 'type'), false);
});
