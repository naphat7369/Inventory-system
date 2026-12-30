import assert from 'node:assert/strict';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import { canReadMemo, managedMemoWhere, memoListWhere, memoTypeAccess } from '../src/lib/edocuments/memo-access.ts';
import { createMemoTypeSchema, updateMemoTypeSchema } from '../src/lib/edocuments/schemas.ts';

test('type access is explicit, distinct from approval filters, and preserved on unrelated edits', () => {
  const create = { name: 'Payroll', code: '005' };
  assert.equal(createMemoTypeSchema.safeParse({ ...create, accessUserIds: [] }).success, false);
  assert.equal(updateMemoTypeSchema.safeParse({ accessUserIds: ['a', 'a'] }).success, false);
  assert.equal(updateMemoTypeSchema.parse({ name: 'Renamed' }).accessUserIds, undefined);
  assert.equal(updateMemoTypeSchema.parse({ accessUserIds: null }).accessUserIds, null);
  assert.deepEqual(createMemoTypeSchema.parse({ ...create, accessUserIds: ['a', 'b'] }).accessUserIds, ['a', 'b']);
});

test('no branch or department never grants peer access, even for multi-branch approvers', () => {
  const actor = { id: 'author', isActive: true, role: 'STAFF', approvalBranchIds: ['S15'], isAllBranches: true };
  const noDept = memoListWhere({ ...actor, departmentId: null, branchId: 'S31' });
  const noBranch = memoListWhere({ ...actor, departmentId: 'HR', branchId: null });
  assert.deepEqual(noDept, noBranch);
  assert.deepEqual((noDept.AND as unknown[])[1], { OR: [{ createdById: actor.id }] });
});

// Run against a migrated, disposable PostgreSQL database. All fixtures are rolled back.
test('payroll, same-branch sharing, private drafts, revocation and workflow access', {
  skip: !process.env.MEMO_TEST_DATABASE_URL,
}, async () => {
  const db = new PrismaClient({ datasourceUrl: process.env.MEMO_TEST_DATABASE_URL });
  const rollback = new Error('rollback');
  try {
    await assert.rejects(db.$transaction(async tx => {
      const key = crypto.randomUUID();
      const hr = await tx.department.create({ data: { code: key, name: 'HR' } });
      const s31 = await tx.branch.create({ data: { code: key, name: 'S31' } });
      const s15 = await tx.branch.create({ data: { code: key + 'b', name: 'S15' } });
      const account = (username: string, branchId: string) => tx.user.create({ data: {
        username: key + username, passwordHash: 'unused', branchId, departmentId: hr.id,
      } });
      const author = await account('payroll', s31.id);
      const peer = await account('hr', s31.id);
      const other = await account('hr15', s15.id);
      const type = await tx.memoType.create({ data: { name: 'Payroll', code: key } });
      const common = { documentDate: new Date(), departmentId: hr.id, branchId: s31.id,
        createdById: author.id, recipient: 'To', sender: 'From', content: 'test', status: 'APPROVED', approvalStatus: 'APPROVED' };
      const salary = await tx.memo.create({ data: { ...common, subject: 'Salary', memoTypeId: type.id } });
      await tx.memo.createMany({ data: [
        { ...common, subject: 'Draft', status: 'DRAFT', approvalStatus: 'DRAFT' },
        { ...common, subject: 'Team' },
        { ...common, subject: 'Other', branchId: s15.id, memoTypeId: type.id },
        { ...common, subject: 'Deleted', deletedAt: new Date() },
      ] });
      const list = async (viewer: typeof author) => (await tx.memo.findMany({
        where: { AND: [memoListWhere(viewer), { departmentId: hr.id }] },
        select: { subject: true },
      })).map(row => row.subject).sort();
      assert.deepEqual(await list(peer), ['Salary', 'Team']);
      await tx.memoType.update({ where: { id: type.id }, data: { accessRestricted: true,
        accessUsers: { create: [author, other].map(user => ({ userId: user.id })) } } });
      assert.deepEqual(await list(peer), ['Team']);
      assert.deepEqual(await list(other), ['Other']);
      assert.deepEqual(await list({ ...author, isAllBranches: true }), ['Draft', 'Other', 'Salary', 'Team']);
      assert.deepEqual(await list({ ...peer, departmentId: 'IT' }), []);
      assert.deepEqual(await list({ ...peer, role: 'ADMIN' }), ['Draft', 'Other', 'Salary', 'Team']);
      assert.equal(await tx.memoType.count({ where: { id: type.id, ...memoTypeAccess(peer) } }), 0);
      assert.equal(await canReadMemo(tx, peer, salary.id, false), false);
      assert.equal(await canReadMemo(tx, peer, salary.id, true), true);
      await tx.memoTypeAccess.create({ data: { memoTypeId: type.id, userId: peer.id } });
      assert.equal(await canReadMemo(tx, peer, salary.id, false), true);
      assert.equal(await tx.memo.count({ where: { id: salary.id, AND: managedMemoWhere(peer) } }), 0);
      await tx.memoTypeAccess.deleteMany({ where: { memoTypeId: type.id } });
      assert.deepEqual(await list(author), ['Draft', 'Team']);
      assert.equal(await canReadMemo(tx, author, salary.id, false), false);
      throw rollback;
    }, { timeout: 15000 }), error => error === rollback);
  } finally {
    await db.$disconnect();
  }
});
