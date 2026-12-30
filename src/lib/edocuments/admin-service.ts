import { pdfEmail } from './pdf-email.mjs';
import type { Prisma, PrismaClient } from '@prisma/client';
import { canApproveInBranch } from './chain';
import type { WorkflowStep } from './branch-gm';
import { requireAdmin } from './authorization';
import { EDocumentsError } from './errors';
import { serializeAuditValue } from '../audit';
import { cancelApprovalDigestJobs, ensureApprovalDigestJob, normalizeEmail } from './notification-service';

const json = (value: unknown) => JSON.stringify(value);
async function audit(prisma: Prisma.TransactionClient, actorId: string, action: string, entity: string, entityId: string, oldValue: unknown, newValue: unknown) {
  await prisma.auditLog.create({ data: { module: 'E_DOCUMENTS', userId: actorId, action, entity, entityId, oldValue: serializeAuditValue(oldValue), newValue: serializeAuditValue(newValue) } });
}

export async function createBranch(prisma: PrismaClient, actorId: string, input: { name: string; code: string }) {
  await requireAdmin(prisma, actorId);
  return prisma.$transaction(async (tx) => {
    const branch = await tx.branch.create({ data: { name: input.name, code: input.code.toUpperCase() } });
    const departments = await tx.department.findMany({ where: { isActive: true }, select: { id: true } });
    if (departments.length > 0) {
      await tx.branchDepartment.createMany({
        data: departments.map((department) => ({ branchId: branch.id, departmentId: department.id })),
      });
    }
    await tx.auditLog.create({ data: { module: 'E_DOCUMENTS', userId: actorId, action: 'CREATED', entity: 'BRANCH', entityId: branch.id, oldValue: null, newValue: serializeAuditValue(branch) } });
    return branch;
  });
}

export async function updateBranch(prisma: PrismaClient, actorId: string, branchId: string, input: { name?: string; code?: string; isActive?: boolean; generalManagerId?: string | null; logoAssetId?: string | null }) {
  await requireAdmin(prisma, actorId);
  const existing = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!existing) throw new EDocumentsError('BRANCH_NOT_FOUND', 'ไม่พบสาขา', 404);
  if (input.generalManagerId) {
    const gm = await prisma.user.findUnique({ where: { id: input.generalManagerId } });
    if (!gm?.isActive || !gm.isApprover || !canApproveInBranch(gm, branchId)) throw new EDocumentsError('INVALID_GENERAL_MANAGER', 'GM ต้องเป็น Active Approver ในสาขานี้');
  }
  if (input.logoAssetId && !(await prisma.logoAsset.findUnique({ where: { id: input.logoAssetId }, select: { id: true } }))) {
    throw new EDocumentsError('LOGO_NOT_FOUND', 'ไม่พบไฟล์โลโก้ที่เลือก', 404);
  }
  const branch = await prisma.branch.update({ where: { id: branchId }, data: { ...input, ...(input.code ? { code: input.code.toUpperCase() } : {}) } });
  await audit(prisma, actorId, 'UPDATED', 'BRANCH', branch.id, existing, branch);
  return branch;
}

export async function updateUserApprovalConfig(prisma: PrismaClient, actorId: string, userId: string, input: {
  branchId?: string | null; departmentId?: string | null; position?: string | null; email?: string | null; isActive?: boolean; isApprover?: boolean; isReviewer?: boolean; isAllBranches?: boolean; approvalBranchIds?: string[];
}) {
  await requireAdmin(prisma, actorId);
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing) throw new EDocumentsError('USER_NOT_FOUND', 'ไม่พบผู้ใช้', 404);
  const branchId = input.isAllBranches ? null : (input.branchId === undefined ? existing.branchId : input.branchId);
  const departmentId = input.departmentId === undefined ? existing.departmentId : input.departmentId;
  if (branchId && !(await prisma.branch.findFirst({ where: { id: branchId, isActive: true } }))) throw new EDocumentsError('BRANCH_NOT_FOUND', 'ไม่พบสาขาที่เปิดใช้งาน');
  if (departmentId) {
    const department = await prisma.department.findFirst({ where: { id: departmentId, isActive: true } });
    const branchDepartment = branchId ? await prisma.branchDepartment.findUnique({ where: { branchId_departmentId: { branchId, departmentId } } }) : null;
    if (!department || (branchId && !branchDepartment?.isActive)) throw new EDocumentsError('DEPARTMENT_WRONG_BRANCH', 'แผนกไม่อยู่ในสาขาที่เลือก');
  }
  const approvalBranchIds = input.approvalBranchIds && [...new Set(input.approvalBranchIds)];
  if (approvalBranchIds?.length && await prisma.branch.count({ where: { id: { in: approvalBranchIds }, isActive: true } }) !== approvalBranchIds.length) {
    throw new EDocumentsError('BRANCH_NOT_FOUND', 'กรุณาเลือกเฉพาะสาขาที่เปิดใช้งาน');
  }
  const normalizedInput = input.isAllBranches
    ? { ...input, email: input.email === undefined ? undefined : normalizeEmail(input.email) || null, branchId: null, approvalBranchIds: [] }
    : { ...input, approvalBranchIds, email: input.email === undefined ? undefined : normalizeEmail(input.email) || null };
  const emailChanged = input.email !== undefined && normalizeEmail(input.email) !== normalizeEmail(existing.email);
  const approvalStateChanged = (input.isActive !== undefined && input.isActive !== existing.isActive)
    || (input.isApprover !== undefined && input.isApprover !== existing.isApprover)
    || (input.isReviewer !== undefined && input.isReviewer !== existing.isReviewer);
  return prisma.$transaction(async tx => {
    if (emailChanged || approvalStateChanged) await cancelApprovalDigestJobs(tx, userId, emailChanged ? 'APPROVER_EMAIL_CHANGED' : 'APPROVER_STATUS_CHANGED');
    const user = await tx.user.update({ where: { id: userId }, data: normalizedInput });
    if ((emailChanged || approvalStateChanged) && user.approvalEmailMode === 'DIGEST') {
      const pending = await tx.memoApprovalStep.count({ where: { approverId: userId, status: 'PENDING' } });
      if (pending > 0) await ensureApprovalDigestJob(tx, user);
    }
    await tx.auditLog.create({ data: { module: 'E_DOCUMENTS', userId: actorId, action: 'UPDATED_APPROVAL_CONFIG', entity: 'USER', entityId: user.id, oldValue: serializeAuditValue(existing), newValue: serializeAuditValue(user) } });
    return user;
  });
}

export async function updateDepartmentApprovalConfig(prisma: PrismaClient, actorId: string, departmentId: string, input: { branchId: string; hodId: string | null; skipApprovalHead?: boolean }) {
  await requireAdmin(prisma, actorId);
  const existing = await prisma.department.findUnique({ where: { id: departmentId } });
  if (!existing) throw new EDocumentsError('DEPARTMENT_NOT_FOUND', 'ไม่พบแผนก', 404);
  const branch = await prisma.branch.findFirst({ where: { id: input.branchId, isActive: true } });
  if (!branch) throw new EDocumentsError('BRANCH_NOT_FOUND', 'ไม่พบสาขาที่เปิดใช้งาน');
  if (input.hodId) {
    const hod = await prisma.user.findUnique({ where: { id: input.hodId } });
    if (!hod?.isActive || !hod.isApprover || !canApproveInBranch(hod, input.branchId)) throw new EDocumentsError('INVALID_HOD', 'HOD ต้องเป็น Active Approver ในสาขานี้');
  }
  const previous = await prisma.branchDepartment.findUnique({ where: { branchId_departmentId: { branchId: input.branchId, departmentId } } });
  const config = await prisma.branchDepartment.upsert({
    where: { branchId_departmentId: { branchId: input.branchId, departmentId } },
    create: { branchId: input.branchId, departmentId, hodId: input.hodId, skipApprovalHead: input.skipApprovalHead, isActive: true },
    update: { hodId: input.hodId, skipApprovalHead: input.skipApprovalHead, isActive: true },
    include: { department: true },
  });
  await audit(prisma, actorId, 'UPDATED_APPROVAL_CONFIG', 'BRANCH_DEPARTMENT', config.id, previous, config);
  return config;
}

async function validateMemoTypeDepartment(prisma: Prisma.TransactionClient, departmentId?: string | null, branchId?: string | null) {
  if (!departmentId) return;
  if (!(await prisma.department.findFirst({ where: { id: departmentId, isActive: true } }))) throw new EDocumentsError('DEPARTMENT_NOT_FOUND', 'ไม่พบแผนกที่เปิดใช้งาน');
  if (branchId && !(await prisma.branchDepartment.findFirst({ where: { branchId, departmentId, isActive: true } }))) {
    throw new EDocumentsError('DEPARTMENT_WRONG_BRANCH', 'แผนกนี้ไม่ได้เปิดใช้งานในสาขาที่เลือก');
  }
}

const typePermissions = {
  pdfRecipients: { select: { userId: true } },
  accessUsers: { select: { userId: true } },
} as const;

async function validateAccessUsers(tx: Prisma.TransactionClient, ids?: string[] | null) {
  if (ids == null) return;
  if (!ids.length || await tx.user.count({ where: { id: { in: ids }, isActive: true } }) !== ids.length) {
    throw new EDocumentsError('INVALID_ACCESS_USER', 'กรุณาเลือกผู้ใช้งานที่เปิดใช้งานอย่างน้อย 1 คน');
  }
}

async function validatePdfRecipients(tx: Prisma.TransactionClient, ids: string[]) {
  if (!ids.length) return;
  const users = await tx.user.findMany({
    where: { id: { in: ids }, isActive: true }, select: { email: true },
  });
  if (users.length !== ids.length || users.some(user => !pdfEmail(user.email))) {
    throw new EDocumentsError('INVALID_PDF_RECIPIENT', 'กรุณาเลือกผู้รับ PDF ที่เปิดใช้งานและมีอีเมลถูกต้อง');
  }
}

export async function createMemoType(prisma: PrismaClient, actorId: string, input: {
  name: string; code: string; description?: string | null; branchId?: string | null;
  departmentId?: string | null; accessUserIds?: string[] | null; pdfRecipientIds: string[];
}) {
  await requireAdmin(prisma, actorId);
  if (input.branchId && !(await prisma.branch.findUnique({ where: { id: input.branchId } }))) throw new EDocumentsError('BRANCH_NOT_FOUND', 'ไม่พบสาขา');
  await validateMemoTypeDepartment(prisma, input.departmentId, input.branchId);
  const { pdfRecipientIds, accessUserIds, ...fields } = input;
  return prisma.$transaction(async tx => {
    await validatePdfRecipients(tx, pdfRecipientIds);
    await validateAccessUsers(tx, accessUserIds);
    const memoType = await tx.memoType.create({
      data: {
        ...fields, code: fields.code.toUpperCase(),
        pdfRecipients: { create: pdfRecipientIds.map(userId => ({ userId })) },
        accessRestricted: accessUserIds != null,
        accessUsers: { create: accessUserIds?.map(userId => ({ userId })) },
      },
      include: typePermissions,
    });
    await audit(tx, actorId, 'CREATED', 'MEMO_TYPE', memoType.id, null, memoType);
    return memoType;
  });
}

export async function updateMemoType(prisma: PrismaClient, actorId: string, memoTypeId: string, input: {
  name?: string; code?: string; description?: string | null; branchId?: string | null;
  departmentId?: string | null; accessUserIds?: string[] | null; pdfRecipientIds?: string[]; isActive?: boolean;
  workflow?: { steps: WorkflowStep[]; filterUserIds: string[] };
}) {
  await requireAdmin(prisma, actorId);
  const { workflow, pdfRecipientIds, accessUserIds, ...fields } = input;
  return prisma.$transaction(async tx => {
    const existing = await tx.memoType.findUnique({ where: { id: memoTypeId }, include: typePermissions });
    if (!existing) throw new EDocumentsError('MEMO_TYPE_NOT_FOUND', 'ไม่พบ Memo Type', 404);
    const branchId = fields.branchId === undefined ? existing.branchId : fields.branchId;
    if (fields.departmentId !== undefined || fields.branchId !== undefined) {
      await validateMemoTypeDepartment(tx, fields.departmentId === undefined ? existing.departmentId : fields.departmentId, branchId);
    }
    if (branchId && branchId !== existing.branchId) {
      const branch = await tx.branch.findFirst({ where: { id: branchId, isActive: true }, select: { id: true } });
      if (!branch) throw new EDocumentsError('BRANCH_NOT_FOUND', 'ไม่พบสาขาที่เปิดใช้งาน');
    }
    if (pdfRecipientIds) await validatePdfRecipients(tx, pdfRecipientIds);
    await validateAccessUsers(tx, accessUserIds);
    const memoType = await tx.memoType.update({
      where: { id: memoTypeId },
      data: {
        ...fields, ...(fields.code ? { code: fields.code.toUpperCase() } : {}),
        ...(accessUserIds !== undefined ? {
          accessRestricted: accessUserIds !== null,
          accessUsers: { deleteMany: {}, create: accessUserIds?.map(userId => ({ userId })) },
        } : {}),
        ...(pdfRecipientIds ? { sendPdfToIt: false, pdfRecipients: {
          deleteMany: {}, create: pdfRecipientIds.map(userId => ({ userId })),
        } } : {}),
      },
      include: typePermissions,
    });
    if (workflow) {
      await replaceWorkflow(tx, actorId, memoTypeId, workflow.steps, workflow.filterUserIds);
    } else if (branchId && branchId !== existing.branchId) {
      const rules = await tx.memoTypeRequiredApprover.findMany({ where: { memoTypeId }, include: { approver: true } });
      if (rules.some(rule => !rule.positionId && (!rule.approver || !canApproveInBranch(rule.approver, branchId)))) {
        throw new EDocumentsError('INVALID_REQUIRED_APPROVER', 'กรุณาตรวจสอบผู้อนุมัติและผู้ตรวจสอบของสาขาที่เลือก');
      }
    }
    await audit(tx, actorId, 'UPDATED', 'MEMO_TYPE', memoType.id, existing, memoType);
    return memoType;
  });
}

export async function deleteMemoType(prisma: PrismaClient, actorId: string, memoTypeId: string) {
  await requireAdmin(prisma, actorId);
  const existing = await prisma.memoType.findUnique({
    where: { id: memoTypeId },
    include: { _count: { select: { memos: true } } },
  });
  if (!existing) throw new EDocumentsError('MEMO_TYPE_NOT_FOUND', 'ไม่พบ Memo Type', 404);
  if (existing._count.memos > 0) {
    throw new EDocumentsError('MEMO_TYPE_IN_USE', `ไม่สามารถลบได้ เนื่องจากมี Memo อ้างอิงประเภทนี้ ${existing._count.memos} รายการ กรุณาปิดการใช้งานแทน`, 409);
  }

  await prisma.$transaction(async (tx) => {
    await tx.auditLog.create({
      data: {
        userId: actorId,
        module: 'E_DOCUMENTS',
        action: 'DELETED',
        entity: 'MEMO_TYPE',
        entityId: memoTypeId,
        oldValue: json(existing),
        newValue: json({ deleted: true }),
      },
    });
    await tx.memoType.delete({ where: { id: memoTypeId } });
  });
  return { id: memoTypeId, deleted: true };
}

export async function saveWorkflowPosition(prisma: PrismaClient, actorId: string, input: {
  id?: string; name: string; assignments: Array<{ branchId: string; userId: string | null }>;
}) {
  await requireAdmin(prisma, actorId);
  return prisma.$transaction(async tx => {
    if (input.id === 'BRANCH_GM') throw new EDocumentsError('GM_MANAGED_BY_BRANCH', 'ตั้งค่า GM ในหน้าสาขา');
    const before = input.id ? await tx.workflowPosition.findUnique({
      where: { id: input.id }, include: { assignments: true },
    }) : null;
    if (input.id && !before) throw new EDocumentsError('INVALID_POSITION', 'ไม่พบตำแหน่งใน Workflow', 404);
    const duplicate = await tx.workflowPosition.findFirst({
      where: { name: { equals: input.name, mode: 'insensitive' } }, select: { id: true },
    });
    if (duplicate && duplicate.id !== input.id) throw new EDocumentsError('DUPLICATE_POSITION', 'ชื่อตำแหน่งนี้มีอยู่แล้ว');
    const branchIds = input.assignments.map(row => row.branchId);
    const userIds = input.assignments.flatMap(row => row.userId ? [row.userId] : []);
    const branches = await tx.branch.count({ where: { id: { in: branchIds }, isActive: true } });
    const users = await tx.user.findMany({
      where: { id: { in: userIds }, isActive: true, OR: [{ isApprover: true }, { isReviewer: true }] },
      select: { id: true, isAllBranches: true, branchId: true, approvalBranchIds: true },
    });
    const byId = new Map(users.map(user => [user.id, user]));
    if (branches !== branchIds.length || input.assignments.some(row => {
      if (!row.userId) return false;
      const user = byId.get(row.userId);
      return !user || !canApproveInBranch(user, row.branchId);
    })) throw new EDocumentsError('INVALID_ASSIGNMENT', 'กรุณาเลือกผู้อนุมัติหรือผู้ตรวจสอบที่มีสิทธิ์ในสาขาที่เลือก');
    const position = before
      ? await tx.workflowPosition.update({ where: { id: before.id }, data: { name: input.name } })
      : await tx.workflowPosition.create({ data: { name: input.name } });
    // A partial edit must preserve assignments for other branches.
    await tx.workflowAssignment.deleteMany({ where: { positionId: position.id, branchId: { in: branchIds } } });
    const rows = input.assignments.flatMap(row => row.userId
      ? [{ positionId: position.id, branchId: row.branchId, userId: row.userId }] : []);
    if (rows.length) await tx.workflowAssignment.createMany({ data: rows });
    const result = await tx.workflowPosition.findUniqueOrThrow({
      where: { id: position.id }, include: { assignments: true },
    });
    await audit(tx, actorId, before ? 'UPDATED' : 'CREATED', 'WORKFLOW_POSITION', result.id, before, result);
    return result;
  });
}

export async function setRequiredApprovers(prisma: PrismaClient, actorId: string, memoTypeId: string, steps: WorkflowStep[], filterUserIds: string[]) {
  await requireAdmin(prisma, actorId);
  return prisma.$transaction(tx => replaceWorkflow(tx, actorId, memoTypeId, steps, filterUserIds));
}

async function replaceWorkflow(prisma: Prisma.TransactionClient, actorId: string, memoTypeId: string, steps: WorkflowStep[], filterUserIds: string[]) {
  const memoType = await prisma.memoType.findUnique({ where: { id: memoTypeId } });
  if (!memoType) throw new EDocumentsError('MEMO_TYPE_NOT_FOUND', 'ไม่พบ Memo Type', 404);
  const positions = steps.flatMap(step => step.positionId ? [step.positionId] : []);
  if (positions.length && await prisma.workflowPosition.count({ where: { id: { in: positions } } }) !== positions.length) {
    throw new EDocumentsError('INVALID_POSITION', 'ไม่พบตำแหน่งใน Workflow');
  }
  const stepUserIds = steps.flatMap(step => step.userId ? [step.userId] : []);
  const users = await prisma.user.findMany({ where: { id: { in: stepUserIds } } });
  const userMap = new Map(users.map((user) => [user.id, user]));
  const invalidStep = steps.find((step) => {
    if (step.userId === null) return false;
    const user = userMap.get(step.userId);
    return !user || !user.isActive || (step.stepType === 'REVIEWER' ? !user.isReviewer : !user.isApprover)
      || (memoType.branchId && !canApproveInBranch(user, memoType.branchId));
  });
  if (invalidStep) {
    throw new EDocumentsError('INVALID_REQUIRED_APPROVER', 'ผู้อนุมัติต้องมีสิทธิ์ Approver ผู้ตรวจสอบต้องมีสิทธิ์ Reviewer และทุกคนต้องอยู่ในขอบเขตสาขาที่ถูกต้อง');
  }
  const filterUsers = await prisma.user.count({ where: { id: { in: filterUserIds }, isActive: true, OR: [{ isApprover: true }, { isReviewer: true }] } });
  if (filterUsers !== filterUserIds.length) throw new EDocumentsError('INVALID_FILTER_USER', 'ผู้ใช้ที่ได้รับสิทธิ์กรองต้อง Active และมีสิทธิ์ Approver หรือ Reviewer');
  const oldValue = await prisma.memoType.findUnique({ where: { id: memoTypeId }, include: { requiredApprovers: true, filterPermissions: true } });
  await prisma.memoTypeRequiredApprover.deleteMany({ where: { memoTypeId } });
  await prisma.memoTypeFilterPermission.deleteMany({ where: { memoTypeId } });
  await prisma.memoTypeRequiredApprover.createMany({ data: steps.map((step, sortOrder) => ({ memoTypeId, approverId: step.userId, positionId: step.positionId ?? null, stepType: step.stepType, sortOrder })) });
  if (filterUserIds.length) await prisma.memoTypeFilterPermission.createMany({ data: filterUserIds.map((userId) => ({ memoTypeId, userId })) });
  const result = await prisma.memoType.findUnique({ where: { id: memoTypeId }, include: {
    requiredApprovers: { orderBy: { sortOrder: 'asc' }, include: { approver: true } },
    filterPermissions: { include: { user: true } },
  } });
  await audit(prisma, actorId, 'UPDATED_MEMO_TYPE_WORKFLOW', 'MEMO_TYPE', memoTypeId, oldValue, result);
  return result;
}

export async function updateSystemSettings(prisma: PrismaClient, actorId: string, values: Record<string, unknown>) {
  await requireAdmin(prisma, actorId);
  const allowed = Object.entries(values).filter(([, value]) => value !== undefined);
  const results = [];
  for (const [key, value] of allowed) {
    const setting = await prisma.systemSetting.upsert({ where: { key }, update: { value: json(value), updatedById: actorId }, create: { key, value: json(value), updatedById: actorId } });
    await audit(prisma, actorId, 'UPDATED', 'SYSTEM_SETTING', key, null, setting);
    results.push(setting);
  }
  if (values.edocumentsEmailEnabled === true) {
    await prisma.emailDelivery.updateMany({
      where: { status: 'PAUSED', lastErrorCode: 'FEATURE_DISABLED' },
      data: { status: 'PENDING', availableAt: new Date(), completedAt: null, lastErrorCode: null },
    });
    await prisma.backgroundJob.updateMany({
      where: { type: 'SEND_APPROVAL_DIGEST', status: 'PAUSED', lastErrorCode: 'FEATURE_DISABLED' },
      data: { status: 'PENDING', availableAt: new Date(), completedAt: null, lastErrorCode: null },
    });
  }
  return results;
}
