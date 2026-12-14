export type InboxBranch = {
  id: string;
  code: string;
  name: string;
  departmentConfigs: { department: { id: string; name: string } }[];
};

// The server supplies only active branches and departments in the user's scope.
export function inboxDepartments(branches: InboxBranch[], branchId: string, locale: string) {
  const departments = new Map<string, { id: string; name: string }>();
  for (const branch of branches) {
    if (branchId && branch.id !== branchId) continue;
    for (const { department } of branch.departmentConfigs) {
      departments.set(department.id, department);
    }
  }
  return [...departments.values()].sort((a, b) => a.name.localeCompare(b.name, locale));
}
