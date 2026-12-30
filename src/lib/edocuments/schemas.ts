import { z } from 'zod';

const id = z.string().trim().min(1).max(100);
const idempotencyKey = z.string().trim().min(8).max(200);

export const submitMemoSchema = z.object({
  templateId: id.nullish(),
  userAddedApproverIds: z.array(id).max(50).default([]),
  idempotencyKey,
}).strict();

export const approveMemoSchema = z.object({
  signatureId: id.optional(),
  comment: z.string().trim().max(1000).optional(),
  idempotencyKey,
}).strict();

export const requestRevisionSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
  idempotencyKey,
}).strict();

export const reassignApproverSchema = z.object({
  newApproverId: id,
  reason: z.string().trim().min(3).max(1000),
  idempotencyKey,
}).strict();

export const retryJobSchema = z.object({ idempotencyKey }).strict();
export const withdrawMemoSchema = z.object({ idempotencyKey }).strict();

export const createBranchSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(20).regex(/^[A-Za-z0-9_-]+$/),
}).strict();

export const updateBranchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  code: z.string().trim().min(2).max(20).regex(/^[A-Za-z0-9_-]+$/).optional(),
  isActive: z.boolean().optional(),
  generalManagerId: id.nullable().optional(),
  logoAssetId: id.nullable().optional(),
}).strict();

export const userApprovalConfigSchema = z.object({
  branchId: id.nullable().optional(),
  departmentId: id.nullable().optional(),
  position: z.string().trim().max(150).nullable().optional(),
  email: z.string().trim().email().max(254).nullable().optional(),
  isActive: z.boolean().optional(),
  isApprover: z.boolean().optional(),
  isReviewer: z.boolean().optional(),
  approvalBranchIds: z.array(id).optional(),
  isAllBranches: z.boolean().optional(),
}).strict();

export const departmentApprovalConfigSchema = z.object({ branchId: id, hodId: id.nullable(), skipApprovalHead: z.boolean().optional() }).strict();

const pdfRecipientList = z.array(id).refine(ids => new Set(ids).size === ids.length);

export const createMemoTypeSchema = z.object({
  name: z.string().trim().min(2).max(150),
  code: z.string().trim().min(2).max(30).regex(/^[A-Za-z0-9_-]+$/),
  description: z.string().trim().max(1000).nullable().optional(),
  branchId: id.nullable().optional(),
  departmentId: id.nullable().optional(),
  pdfRecipientIds: pdfRecipientList.default([]),
  // null opens the type within scope. An omitted value preserves settings on PATCH.
  accessUserIds: z.array(id).min(1).refine(ids => new Set(ids).size === ids.length).nullable().optional(),
}).strict();

export const workflowPositionSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(1).max(100),
  assignments: z.array(z.object({ branchId: id, userId: id.nullable() }).strict())
    .refine(rows => new Set(rows.map(row => row.branchId)).size === rows.length),
}).strict();

export const requiredApproversSchema = z.object({
  steps: z.array(z.union([
    z.object({ userId: id, stepType: z.enum(['APPROVER', 'REVIEWER']) }).strict(),
    z.object({ userId: z.null(), positionId: id, stepType: z.enum(['APPROVER', 'REVIEWER']) }).strict(),
    // Support forms still open from the original branch GM editor.
    z.object({ userId: z.null(), stepType: z.literal('BRANCH_GM') }).strict()
      .transform(() => ({ userId: null, positionId: 'BRANCH_GM', stepType: 'APPROVER' as const })),
  ])).min(1).max(20)
    .refine((items) => new Set(items.map(item => item.userId === null ? 'p:' + item.positionId : 'u:' + item.userId)).size === items.length, 'Duplicate targets'),
  filterUserIds: z.array(id).max(200).refine((items) => new Set(items).size === items.length, 'Duplicate filter users').default([]),
}).strict();

export const updateMemoTypeSchema = createMemoTypeSchema.partial().extend({
  pdfRecipientIds: pdfRecipientList.optional(),
  isActive: z.boolean().optional(),
  workflow: requiredApproversSchema.optional(),
}).strict();

export const systemSettingsSchema = z.object({
  itEmail: z.string().trim().email().max(254).nullable().optional(),
  attachmentMaxFileMb: z.number().int().min(1).max(100).optional(),
  attachmentMaxTotalMb: z.number().int().min(1).max(500).optional(),
  edocumentsEmailEnabled: z.boolean().optional(),
  edocumentsOfficialPdfAutoSendEnabled: z.boolean().optional(),
  emailAttachmentMaxMb: z.number().int().min(1).max(100).optional(),
}).strict();

export function parseBody<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const error = new Error('ข้อมูลที่ส่งมาไม่ถูกต้อง') as Error & { code: string; fieldErrors: unknown };
    error.code = 'VALIDATION_ERROR';
    error.fieldErrors = z.flattenError(result.error).fieldErrors;
    throw error;
  }
  return result.data;
}
