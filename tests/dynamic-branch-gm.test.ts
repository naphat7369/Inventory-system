import assert from 'node:assert/strict';
import test from 'node:test';
import { buildApprovalChain, resolveMemoTypeSteps, resolveSavedWorkflow } from '../src/lib/edocuments/chain.ts';
import { requiredApproversSchema } from '../src/lib/edocuments/schemas.ts';
import { validateMemoBranchChoice } from '../src/lib/edocuments/memo-form-scope.ts';
import { switchBranchGm } from '../src/lib/edocuments/branch-gm.ts';

const user = (id: string, branchId: string | null = null) => ({
  id, fullName: id, branchId, isActive: true, isApprover: true, isAllBranches: !branchId,
});
const reviewer = { ...user('review'), isApprover: false, isReviewer: true };
const gmRule = { id: 'gm-rule', positionId: 'BRANCH_GM', stepType: 'APPROVER', approver: null };
const rules = [
  { id: 'review-rule', stepType: 'REVIEWER', approver: reviewer },
  gmRule,
  { id: 'md-rule', stepType: 'APPROVER', approver: user('md') },
];
const creatorId = 'author';

test('one global type resolves the HOD and GM per branch and preserves reviewer order on submit', () => {
  for (const branchId of ['S15', 'S31']) {
    const gm = user('gm-' + branchId, branchId);
    const hod = user('hod-' + branchId, branchId);
    const context = { branchId, creatorId, hod, gmFallback: gm };
    const preview = buildApprovalChain({ ...context, required: resolveMemoTypeSteps(rules, gm, branchId) });
    const signatures = [hod, gm, user('md')].map(approver => ({ id: approver.id, role: 'อนุมัติโดย', approver }));
    const { required, manual } = resolveSavedWorkflow({ branchId, creatorId, signatures, rules, gm });
    const saved = buildApprovalChain({ ...context, required, userAdded: manual });
    assert.deepEqual(saved.map(step => step.approverId), [hod.id, reviewer.id, gm.id, 'md']);
    assert.deepEqual(saved.map(step => step.stepType), ['APPROVER', 'REVIEWER', 'APPROVER', 'APPROVER']);
    assert.deepEqual(saved.map(step => step.approverId), preview.map(step => step.approverId));
  }
});

test('a GM used as fallback or named twice gets one approval and retains both sources', () => {
  const gm = user('gm');
  const required = resolveMemoTypeSteps([gmRule], gm, 'A');
  for (const hod of [null, user(creatorId), gm]) {
    const chain = buildApprovalChain({ branchId: 'A', creatorId, hod, gmFallback: gm, required });
    assert.equal(chain.length, 1);
    assert.equal(chain[0].approverId, gm.id);
    assert.equal(chain[0].sources.length, 2);
  }
});

test('skipping the department head retains an explicit GM step and prevents self approval', () => {
  const gm = user('gm');
  const required = resolveMemoTypeSteps(rules, gm, 'A');
  const chain = buildApprovalChain({ branchId: 'A', creatorId: gm.id, hod: user('hod'), skipApprovalHead: true, required });
  assert.deepEqual(chain.map(step => [step.approverId, step.status]), [
    ['review', 'PENDING'], ['gm', 'SKIPPED_SELF'], ['md', 'WAITING'],
  ]);
});

test('a missing, ineligible, conflicted or changed GM cannot silently receive a memo', () => {
  const gm = user('gm', 'A');
  for (const invalid of [null, { ...gm, isActive: false }, { ...gm, isApprover: false }, user('wrong', 'B')]) {
    assert.throws(() => resolveMemoTypeSteps(rules, invalid, 'A'), { code: 'BRANCH_GM_REQUIRED' });
  }
  assert.throws(() => buildApprovalChain({ branchId: 'A', creatorId, skipApprovalHead: true,
    required: resolveMemoTypeSteps(rules, { ...reviewer, isApprover: true }, 'A'),
  }), { code: 'WORKFLOW_ROLE_CONFLICT' });
  const signatures = [{ id: 'sig', role: 'อนุมัติโดย', approver: user('old-gm') }];
  assert.throws(() => resolveSavedWorkflow({ rules, gm, branchId: 'A', creatorId, signatures }), { code: 'BRANCH_GM_CHANGED' });
  assert.deepEqual(resolveSavedWorkflow({ rules: [], gm: null, branchId: 'A', creatorId, signatures })
    .manual.map(step => step.approver.id), ['old-gm']);
});

test('a dynamic GM is unique and cannot be assigned an explicit user', () => {
  const dynamic = { userId: null, positionId: 'BRANCH_GM', stepType: 'APPROVER' } as const;
  const fixed = { userId: 'gm-A', stepType: 'APPROVER' } as const;
  assert.ok(requiredApproversSchema.safeParse({ steps: [fixed, dynamic] }).success);
  for (const steps of [[dynamic, dynamic], [{ ...dynamic, userId: 'gm-A' }], [{ ...fixed, userId: null }]]) {
    assert.equal(requiredApproversSchema.safeParse({ steps }).success, false);
  }
  const branches = ['A', 'B'].map(id => ({ id, generalManagerId: 'gm-' + id }));
  assert.deepEqual(switchBranchGm([fixed, dynamic], branches, 'A', 'B'), [fixed, dynamic]);
});

test('an unassigned admin can choose the branch of a global type or leave it automatic', () => {
  const admin = { role: 'ADMIN', branchId: null, departmentId: null, isAllBranches: false };
  assert.equal(validateMemoBranchChoice(admin, 'IT', 'S31'), null);
  assert.equal(validateMemoBranchChoice(admin, 'IT', null), null);
  assert.ok(validateMemoBranchChoice({ ...admin, branchId: 'S15' }, 'IT', 'S31'));
  assert.ok(validateMemoBranchChoice({ ...admin, role: 'STAFF', departmentId: 'IT' }, 'IT', 'S31'));
});
