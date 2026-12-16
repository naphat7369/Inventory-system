export const APPROVAL_SOURCES = ['HOD', 'GM_FALLBACK', 'TEMPLATE', 'USER_ADDED', 'MEMO_TYPE_REQUIRED'] as const;
export type ApprovalSource = (typeof APPROVAL_SOURCES)[number];

export type ApproverCandidate = {
  id: string;
  fullName: string | null;
  position?: string | null;
  branchId: string | null;
  isActive: boolean;
  isApprover: boolean;
  isReviewer?: boolean;
  isAllBranches?: boolean;
  approvalBranchIds?: string[];
};

export function canApproveInBranch(user: Pick<ApproverCandidate, 'branchId' | 'isAllBranches' | 'approvalBranchIds'>, branchId: string | null) {
  return Boolean(user.isAllBranches || (branchId && (user.branchId === branchId || user.approvalBranchIds?.includes(branchId))));
}

export type CandidateWithSource = {
  approver: ApproverCandidate;
  source: ApprovalSource;
  referenceId?: string;
  stepType?: 'APPROVER' | 'REVIEWER';
};

export type ApprovalChainStep = {
  approverId: string;
  approverName: string;
  approverPosition: string | null;
  source: ApprovalSource;
  sources: Array<{ source: ApprovalSource; referenceId?: string }>;
  status: 'PENDING' | 'WAITING' | 'SKIPPED_SELF';
  sortOrder: number;
  stepType: 'APPROVER' | 'REVIEWER';
};

export class ApprovalRuleError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'ApprovalRuleError';
  }
}

export const approvalCandidateSelect = {
  id: true, fullName: true, isActive: true, isApprover: true, isReviewer: true,
  branchId: true, approvalBranchIds: true, isAllBranches: true,
} as const;

type MemoTypeRule = {
  id: string;
  stepType: string;
  approver: ApproverCandidate | null;
  positionId?: string | null;
  position?: { name: string } | null;
};

const missingBranchGm = 'ประเภท Memo นี้ต้องใช้ GM ประจำสาขา กรุณาตรวจสอบการตั้งค่า GM สถานะบัญชี และสิทธิ์อนุมัติของสาขานี้';
const staleBranchGm = 'GM ประจำสาขาเปลี่ยนแล้ว กรุณาแก้ไข Memo แล้วกดโหลดรายชื่อตาม Workflow ใหม่';

export function resolveMemoTypeSteps(
  rules: MemoTypeRule[],
  gm: ApproverCandidate | null,
  branchId: string,
  holders: ReadonlyMap<string, ApproverCandidate> = new Map(),
): CandidateWithSource[] {
  return rules.map<CandidateWithSource>(rule => {
    const isGm = rule.positionId === 'BRANCH_GM';
    const approver = isGm ? gm : rule.positionId ? holders.get(rule.positionId) : rule.approver;
    const stepType = rule.stepType === 'REVIEWER' ? 'REVIEWER' : 'APPROVER';
    if (rule.positionId && (!approver?.isActive || !canApproveInBranch(approver, branchId) ||
        !(stepType === 'REVIEWER' ? approver.isReviewer : approver.isApprover))) {
      if (isGm && stepType === 'APPROVER') throw new ApprovalRuleError('BRANCH_GM_REQUIRED', missingBranchGm);
      throw new ApprovalRuleError('POSITION_REQUIRED',
        `กรุณากำหนดผู้ดำรงตำแหน่ง “${rule.position?.name ?? rule.positionId}” ที่มีสิทธิ์ ${stepType === 'REVIEWER' ? 'Reviewer' : 'Approver'} ของสาขานี้`);
    }
    if (!approver) throw new ApprovalRuleError('APPROVER_NOT_FOUND', 'ไม่พบผู้อนุมัติ');
    return { approver, source: 'MEMO_TYPE_REQUIRED', referenceId: rule.id, stepType };
  });
}

// Keep required signers at their configured position, including after unsigned reviewers.
export function resolveSavedWorkflow(input: {
  rules: MemoTypeRule[];
  gm: ApproverCandidate | null;
  branchId: string;
  creatorId: string;
  hod?: ApproverCandidate | null;
  skipApprovalHead?: boolean;
  holders?: ReadonlyMap<string, ApproverCandidate>;
  signatures: { id: string; role: string; approver: ApproverCandidate | null }[];
}) {
  const required = resolveMemoTypeSteps(input.rules, input.gm, input.branchId, input.holders);
  const signers = new Set(input.signatures.map(signature => signature.approver?.id));
  required.forEach((step, index) => {
    const positionId = input.rules[index].positionId;
    if (positionId && step.stepType === 'APPROVER' && step.approver.id !== input.creatorId && !signers.has(step.approver.id)) {
      if (positionId === 'BRANCH_GM') throw new ApprovalRuleError('BRANCH_GM_CHANGED', staleBranchGm);
      throw new ApprovalRuleError('POSITION_CHANGED', 'ผู้ดำรงตำแหน่งเปลี่ยนแล้ว กรุณาแก้ไข Memo แล้วกดโหลดรายชื่อตาม Workflow ใหม่');
    }
  });
  const requiredIds = new Set(required.map(step => step.approver.id));
  const head = approvalHead({ ...input, gmFallback: input.gm });
  if (head && !input.skipApprovalHead) requiredIds.add(head.approver.id);
  const manual = input.signatures.flatMap<CandidateWithSource>(signature =>
    signature.role === 'นำเสนอโดย' || !signature.approver || requiredIds.has(signature.approver.id)
      ? []
      : [{ approver: signature.approver, source: 'USER_ADDED', referenceId: signature.id }]
  );
  return { required, manual };
}

export type BuildApprovalChainInput = {
  creatorId: string;
  branchId: string;
  skipApprovalHead?: boolean;
  hod?: ApproverCandidate | null;
  gmFallback?: ApproverCandidate | null;
  template?: CandidateWithSource[];
  userAdded?: CandidateWithSource[];
  required?: CandidateWithSource[];
};

export function resolveApprovalBranchId(input: {
  actorBranchId?: string | null;
  memoTypeBranchId?: string | null;
  departmentBranchId?: string | null;
  workflowUsers?: Array<Pick<ApproverCandidate, 'branchId' | 'isAllBranches' | 'approvalBranchIds'>>;
}) {
  const explicitBranchId = input.actorBranchId ?? input.memoTypeBranchId ?? input.departmentBranchId;
  if (explicitBranchId) return explicitBranchId;

  const scopedUsers = (input.workflowUsers ?? []).filter((user) => !user.isAllBranches);
  const first = scopedUsers[0];
  if (!first) return null;
  const candidates = new Set(first.approvalBranchIds ?? []);
  if (first.branchId) candidates.add(first.branchId);
  const matching = [...candidates].filter((id) => scopedUsers.every((user) => canApproveInBranch(user, id)));
  return matching.length === 1 ? matching[0] : null;
}

function approvalHead(input: BuildApprovalChainInput) {
  if (input.hod && input.hod.id !== input.creatorId) return { approver: input.hod, source: 'HOD' as const };
  return input.gmFallback ? { approver: input.gmFallback, source: 'GM_FALLBACK' as const } : null;
}

/**
 * Canonical chain builder. Candidates are composed in business order and then
 * deduplicated by user id. The first occurrence owns the position/source while
 * every later source is retained in `sources` for audit.
 */
export function buildApprovalChain(input: BuildApprovalChainInput): ApprovalChainStep[] {
  // A memo creator must never approve their own HOD step. When the creator is
  // the configured HOD, promote the branch GM to the head of the chain instead
  // of retaining a cosmetic SKIPPED_SELF HOD step in the document.
  const creatorIsHod = input.hod?.id === input.creatorId;
  const head = approvalHead(input);

  if (!head && !input.skipApprovalHead) {
    if (creatorIsHod) {
      throw new ApprovalRuleError(
        'GM_REQUIRED_FOR_HOD_CREATOR',
        'ผู้สร้าง Memo เป็น HOD กรุณากำหนด GM ของสาขาเพื่อเป็นผู้อนุมัติแทน',
      );
    }
    throw new ApprovalRuleError('APPROVAL_HEAD_MISSING', 'ไม่พบ HOD หรือ GM สำรองของสาขา กรุณาติดต่อ Super Admin');
  }

  const candidates: CandidateWithSource[] = [
    ...(head && !input.skipApprovalHead ? [head] : []),
    ...(input.template ?? []),
    ...(input.userAdded ?? []),
    ...(input.required ?? []),
  ];
  const byUser = new Map<string, ApprovalChainStep>();

  for (const candidate of candidates) {
    const user = candidate.approver;
    if (!user.isActive) {
      throw new ApprovalRuleError('APPROVER_INACTIVE', `ผู้อนุมัติ ${user.fullName ?? user.id} ถูกปิดใช้งาน`);
    }
    const stepType = candidate.stepType ?? 'APPROVER';
    if (stepType === 'REVIEWER' ? !user.isReviewer : !user.isApprover) {
      throw new ApprovalRuleError(
        stepType === 'REVIEWER' ? 'REVIEWER_PERMISSION_REQUIRED' : 'APPROVER_PERMISSION_REQUIRED',
        `ผู้ใช้ ${user.fullName ?? user.id} ไม่มีสิทธิ์ ${stepType === 'REVIEWER' ? 'Reviewer' : 'Approver'}`,
      );
    }
    if (!canApproveInBranch(user, input.branchId)) {
      throw new ApprovalRuleError('APPROVER_WRONG_BRANCH', `ผู้อนุมัติ ${user.fullName ?? user.id} ไม่ได้อยู่ในสาขาเดียวกับ Memo`);
    }

    const auditSource = { source: candidate.source, ...(candidate.referenceId ? { referenceId: candidate.referenceId } : {}) };
    const existing = byUser.get(user.id);
    if (existing) {
      if (existing.stepType !== stepType) {
        throw new ApprovalRuleError('WORKFLOW_ROLE_CONFLICT', 'ผู้ใช้คนเดียวกันเป็นทั้งผู้ตรวจสอบและผู้อนุมัติใน Memo นี้ กรุณาตรวจสอบ Workflow');
      }
      if (!existing.sources.some((item) => item.source === auditSource.source && item.referenceId === auditSource.referenceId)) {
        existing.sources.push(auditSource);
      }
      continue;
    }

    byUser.set(user.id, {
      approverId: user.id,
      approverName: user.fullName ?? user.id,
      approverPosition: user.position ?? null,
      source: candidate.source,
      sources: [auditSource],
      status: user.id === input.creatorId ? 'SKIPPED_SELF' : 'WAITING',
      sortOrder: byUser.size,
      stepType,
    });
  }

  const steps = [...byUser.values()];
  const firstActionable = steps.find((step) => step.status !== 'SKIPPED_SELF');
  if (!firstActionable) {
    throw new ApprovalRuleError('APPROVER_REQUIRED_AFTER_SELF_SKIP', 'ต้องมีผู้อนุมัติอื่นอย่างน้อย 1 คนหลังข้ามผู้สร้าง');
  }
  firstActionable.status = 'PENDING';
  return steps;
}
