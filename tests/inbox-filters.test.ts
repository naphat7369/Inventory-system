import test from 'node:test';
import assert from 'node:assert/strict';
import { inboxDepartments, type InboxBranch } from '../src/lib/edocuments/inbox-filters.ts';

const it = { id: 'it', name: 'IT' };
const hr = { id: 'hr', name: 'HR' };
const accounts = { id: 'acc', name: 'Accounting' };
const branches: InboxBranch[] = [
  { id: 'a', name: 'A', code: 'A', departmentConfigs: [{ department: it }, { department: hr }] },
  { id: 'b', name: 'B', code: 'B', departmentConfigs: [{ department: it }, { department: accounts }] },
];

test('inbox offers configured departments even before any assignments', () => {
  assert.deepEqual(inboxDepartments(branches, 'a', 'th-TH'), [hr, it]);
  assert.deepEqual(inboxDepartments(branches, 'b', 'en-GB'), [accounts, it]);
});

test('all branches lists a shared department only once', () => {
  assert.deepEqual(inboxDepartments(branches, '', 'en-GB'), [accounts, hr, it]);
});

test('department choices remain within permitted branches', () => {
  assert.deepEqual(inboxDepartments(branches.slice(0, 1), 'b', 'en-GB'), []);
  assert.deepEqual(inboxDepartments([], '', 'th-TH'), []);
});
