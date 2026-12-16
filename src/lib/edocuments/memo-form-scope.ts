type Department = {
  id: string;
  branchId: string | null;
  hodId: string | null;
  branch: { generalManagerId: string | null } | null;
};

type BranchDepartment = {
  branchId: string;
  departmentId: string;
  hodId: string | null;
  skipApprovalHead: boolean;
  branch: { generalManagerId: string | null; name?: string; code?: string };
};

function approvalHead(dept: Department, creatorId: string, config?: BranchDepartment) {
  const hod = config ? config.hodId : dept.hodId;
  const gm = config ? config.branch.generalManagerId : dept.branch?.generalManagerId ?? null;
  const useHod = hod && hod !== creatorId;
  return {
    hodId: useHod ? hod : gm,
    headApproverSource: useHod ? 'HOD' as const : gm ? 'GM_FALLBACK' as const : null,
    skipApprovalHead: config?.skipApprovalHead,
  };
}

// A shared department can have a different HOD in every active branch.
// Additional approval permissions do not change the author's primary branch.
export function memoFormDepartments<T extends Department>(
  departments: T[],
  activeConfigs: BranchDepartment[],
  scope: { creatorId: string; branchId: string | null; allBranches: boolean },
) {
  return departments.map(dept => {
    const branchId = scope.branchId ?? dept.branchId;
    const configs = activeConfigs.filter(config =>
      config.departmentId === dept.id &&
      ((!scope.branchId && scope.allBranches) || config.branchId === branchId)
    );
    return {
      ...dept,
      branchId,
      ...approvalHead(dept, scope.creatorId, configs.find(config => config.branchId === branchId)),
      branchScopes: configs.map(config => ({
        branchId: config.branchId,
        name: config.branch.name,
        code: config.branch.code,
        ...approvalHead(dept, scope.creatorId, config),
      })),
    };
  });
}

export function matchesMemoTypeScope(
  type: { branchId: string | null; departmentId?: string | null },
  department?: { id: string; branchScopes: { branchId: string }[] },
  selectedBranchId?: string,
) {
  if (!department || (type.departmentId && type.departmentId !== department.id)) return false;
  if (selectedBranchId && type.branchId && selectedBranchId !== type.branchId) return false;
  return !type.branchId || department.branchScopes.some(scope => scope.branchId === type.branchId);
}

type Author = { role: string; branchId?: string | null; isAllBranches: boolean; departmentId: string | null };

export function selectsMemoBranch(user: Author) {
  return user.isAllBranches && Boolean(user.departmentId);
}

// Unassigned admins can supply the branch for a shared department and global type.
export function optionalMemoBranch(user: Author) {
  return user.role === 'ADMIN' && user.branchId === null && !user.departmentId;
}

export function canChangeMemoDepartment(user: Author) {
  return user.role === 'ADMIN' && !selectsMemoBranch(user);
}

export function validateMemoBranchChoice(user: Author, departmentId: string, branchId: unknown) {
  if (!canChangeMemoDepartment(user) && (!user.departmentId || departmentId !== user.departmentId)) {
    return 'สร้าง Memo ได้เฉพาะแผนกประจำบัญชี';
  }
  if (selectsMemoBranch(user) || (optionalMemoBranch(user) && branchId != null)) {
    if (typeof branchId !== 'string' || !branchId.trim()) return 'กรุณาเลือกสาขาที่ต้องการสร้าง Memo';
  } else if (branchId != null) {
    return 'ไม่มีสิทธิ์เลือกสาขาสำหรับ Memo';
  }
  return null;
}
