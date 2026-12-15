type Step = { userId: string; stepType: 'APPROVER' | 'REVIEWER' };
type Branch = { id: string; generalManagerId?: string | null };

// Only replace an explicit GM approval. Never drop a step or change a reviewer's role.
export function switchBranchGm(
  steps: Step[], branches: Branch[], previousId: string, nextId: string,
) {
  const nextGm = branches.find(branch => branch.id === nextId)?.generalManagerId;
  if (!nextGm || steps.some(step => step.userId === nextGm)) return steps;
  const previousGm = branches.find(branch => branch.id === previousId)?.generalManagerId;
  const candidates = steps.filter(step => step.stepType === 'APPROVER' && (
    previousGm ? step.userId === previousGm : branches.some(branch => branch.generalManagerId === step.userId)
  ));
  if (candidates.length !== 1) return steps;
  return steps.map(step => step === candidates[0] ? { ...step, userId: nextGm } : step);
}
