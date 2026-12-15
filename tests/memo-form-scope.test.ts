import test from 'node:test';
import assert from 'node:assert/strict';
import { canChangeMemoDepartment, matchesMemoTypeScope, memoFormDepartments, selectsMemoBranch, validateMemoBranchChoice } from '../src/lib/edocuments/memo-form-scope.ts';
import { switchBranchGm } from '../src/lib/edocuments/branch-gm.ts';

const departments = ['IT', 'HR', 'AC'].map(id => ({ id, branchId: null, hodId: null, branch: null }));
const configs = departments.flatMap(({ id }) =>
  (id === 'AC' ? ['S31'] : ['S31', 'S15']).map(branchId => ({
    departmentId: id, branchId, hodId: id + branchId, skipApprovalHead: false,
    branch: { generalManagerId: 'gm-' + branchId },
  }))
);
const allS31 = { branchId: 'S31', departmentId: null };
const allS15 = { branchId: 'S15', departmentId: null };

test('all-branch authors choose a branch but cannot switch their home department', () => {
  for (const role of ['STAFF', 'ADMIN']) {
    const user = { role, departmentId: 'IT', isAllBranches: true };
    assert.ok(selectsMemoBranch(user));
    assert.equal(canChangeMemoDepartment(user), false);
    assert.equal(validateMemoBranchChoice(user, 'IT', 'S31'), null);
    assert.equal(validateMemoBranchChoice(user, 'IT', 'S15'), null);
    assert.ok(validateMemoBranchChoice(user, 'HR', 'S31'));
    assert.ok(validateMemoBranchChoice(user, 'IT', null));
    assert.ok(validateMemoBranchChoice({ ...user, isAllBranches: false }, 'IT', 'S15'));
  }
  assert.ok(canChangeMemoDepartment({ role: 'ADMIN', departmentId: null, isAllBranches: true }));
});

test('choosing a branch limits fixed types and keeps global types', () => {
  const [it] = memoFormDepartments(departments, configs, {
    creatorId: 'author', branchId: null, allBranches: true,
  });
  assert.ok(matchesMemoTypeScope(allS15, it, 'S15'));
  assert.equal(matchesMemoTypeScope(allS31, it, 'S15'), false);
  assert.ok(matchesMemoTypeScope({ branchId: null, departmentId: 'IT' }, it, 'S15'));
});

test('a branch without its own HOD uses its GM instead of the legacy department head', () => {
  const [it] = memoFormDepartments(
    [{ ...departments[0], hodId: 'old-hod', branch: { generalManagerId: 'old-gm' } }],
    [{ ...configs[0], hodId: null }],
    { creatorId: 'author', branchId: 'S31', allBranches: false },
  );
  assert.equal(it.hodId, 'gm-S31');
  assert.equal(it.headApproverSource, 'GM_FALLBACK');
});

test('branch changes replace only the previous GM approval, in the same position', () => {
  const branches = [{ id: 'a', generalManagerId: 'gm1' }, { id: 'b', generalManagerId: 'gm2' }];
  const steps = [
    { userId: 'reviewer', stepType: 'REVIEWER' as const },
    { userId: 'gm1', stepType: 'APPROVER' as const },
    { userId: 'director', stepType: 'APPROVER' as const },
  ];
  const changed = switchBranchGm(steps, branches, 'a', 'b');
  assert.deepEqual(changed, [steps[0], { userId: 'gm2', stepType: 'APPROVER' }, steps[2]]);
  assert.deepEqual(switchBranchGm(changed, branches, 'b', 'a'), steps);
  assert.deepEqual(switchBranchGm(steps, branches, 'a', ''), steps);
  const duplicate = [...steps, changed[1]];
  assert.deepEqual(switchBranchGm(duplicate, branches, 'a', 'b'), duplicate);
  const reviewer = [{ userId: 'gm1', stepType: 'REVIEWER' as const }];
  assert.deepEqual(switchBranchGm(reviewer, branches, 'a', 'b'), reviewer);
});

test('a fixed branch with all departments is visible in every linked department', () => {
  const options = memoFormDepartments(departments, configs, {
    creatorId: 'author', branchId: 'S31', allBranches: false,
  });
  for (const dept of options) {
    assert.equal(matchesMemoTypeScope(allS31, dept), true);
    assert.equal(matchesMemoTypeScope(allS15, dept), false);
    assert.equal(matchesMemoTypeScope({ ...allS31, departmentId: 'HR' }, dept), dept.id === 'HR');
  }
});

test('an admin without a primary branch can select a fixed type for a shared department', () => {
  const [it, hr, ac] = memoFormDepartments(departments, configs, {
    creatorId: 'HRS31', branchId: null, allBranches: true,
  });
  assert.ok(matchesMemoTypeScope(allS31, it) && matchesMemoTypeScope(allS31, hr));
  assert.ok(matchesMemoTypeScope(allS15, hr));
  assert.equal(matchesMemoTypeScope(allS15, ac), false);
  assert.equal(hr.branchScopes.find(s => s.branchId === 'S31')?.hodId, 'gm-S31');
  assert.equal(hr.branchScopes.find(s => s.branchId === 'S15')?.hodId, 'HRS15');
});

test('a saved memo branch takes precedence when editing as an administrator', () => {
  const [it] = memoFormDepartments(departments, configs, {
    creatorId: 'author', branchId: 'S15', allBranches: true,
  });
  assert.equal(matchesMemoTypeScope(allS31, it), false);
  assert.equal(matchesMemoTypeScope(allS15, it), true);
  assert.equal(matchesMemoTypeScope({ branchId: null, departmentId: 'IT' }, it), true);
});

test('an unassigned staff account does not inherit every branch of a shared department', () => {
  const [it] = memoFormDepartments(departments, configs, {
    creatorId: 'author', branchId: null, allBranches: false,
  });
  assert.equal(matchesMemoTypeScope(allS31, it), false);
  assert.equal(matchesMemoTypeScope({ branchId: null, departmentId: null }, it), true);
});
