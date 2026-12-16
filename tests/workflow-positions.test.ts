import assert from 'node:assert/strict';
import test from 'node:test';
import { buildApprovalChain, resolveMemoTypeSteps, resolveSavedWorkflow } from '../src/lib/edocuments/chain.ts';
import { requiredApproversSchema, workflowPositionSchema } from '../src/lib/edocuments/schemas.ts';

const person = (id: string, branchId: string) => ({
  id, fullName: id, isActive: true, isApprover: true, branchId, isReviewer: false,
});
const hr = { id: 'hr-rule', positionId: 'hr', position: { name: 'HR Manager' }, stepType: 'REVIEWER', approver: null };
const gm = { id: 'gm-rule', positionId: 'BRANCH_GM', stepType: 'APPROVER', approver: null };
const md = { id: 'md-rule', stepType: 'APPROVER', approver: { ...person('MD', 'A'), isAllBranches: true } };
const rules = [hr, gm, md];

test('position reviewers and GM follow the branch while a named MD stays fixed', () => {
  for (const branchId of ['A', 'B']) {
    const reviewer = { ...person('HR-' + branchId, branchId), isReviewer: true, isApprover: false };
    const manager = person('GM-' + branchId, branchId);
    const holders = new Map([['hr', reviewer]]);
    const required = resolveMemoTypeSteps(rules, manager, branchId, holders);
    const context = { branchId, creatorId: 'author', hod: person('HOD-' + branchId, branchId) };
    const chain = buildApprovalChain({ ...context, required });
    assert.deepEqual(chain.map(row => row.approverId), [context.hod.id, reviewer.id, manager.id, 'MD']);
    assert.equal(chain[1].stepType, 'REVIEWER');
    const signatures = [context.hod, manager, md.approver].map(approver => ({ id: approver.id, approver, role: 'อนุมัติโดย' }));
    const saved = resolveSavedWorkflow({ ...context, rules, gm: manager, holders, signatures });
    assert.deepEqual(buildApprovalChain({ ...context, required: saved.required, userAdded: saved.manual }), chain);
  }
});

test('a multi-branch holder can serve in both branches and a stale signer is rejected', () => {
  const manager = { ...person('controller', 'A'), approvalBranchIds: ['B'] };
  const holders = new Map([['hr', manager]]);
  const rule = { ...hr, stepType: 'APPROVER' };
  for (const id of ['A', 'B']) assert.equal(resolveMemoTypeSteps([rule], null, id, holders)[0].approver.id, manager.id);
  assert.throws(() => resolveSavedWorkflow({
    branchId: 'A', creatorId: 'author', rules: [rule], gm: null, holders,
    signatures: [{ id: 'sig', role: 'อนุมัติโดย', approver: person('old', 'A') }],
  }), { code: 'POSITION_CHANGED' });
});

test('missing, inactive, wrong-role or out-of-scope holders never fall back to the GM', () => {
  const reviewer = { ...person('hr', 'A'), isReviewer: true };
  for (const user of [null, { ...reviewer, isActive: false }, { ...reviewer, isReviewer: false }, { ...reviewer, branchId: 'C' }]) {
    assert.throws(() => resolveMemoTypeSteps([hr], person('GM', 'A'), 'A', new Map(user ? [['hr', user]] : [])), { code: 'POSITION_REQUIRED' });
  }
});

test('workflow steps accept one target only and assignments are unique per branch', () => {
  const step = { userId: null, positionId: 'hr', stepType: 'REVIEWER' };
  const manager = { userId: null, positionId: 'BRANCH_GM', stepType: 'APPROVER' };
  assert.ok(requiredApproversSchema.safeParse({ steps: [step, manager] }).success);
  assert.deepEqual(requiredApproversSchema.parse({ steps: [{ userId: null, stepType: 'BRANCH_GM' }] }).steps, [manager]);
  for (const steps of [[step, step], [{ ...step, userId: 'both' }], [{ ...step, positionId: '' }]]) {
    assert.equal(requiredApproversSchema.safeParse({ steps }).success, false);
  }
  const row = { branchId: 'A', userId: 'person' };
  assert.equal(workflowPositionSchema.safeParse({ name: 'HR', assignments: [row, row] }).success, false);
});
