import type { Prisma, User } from '@prisma/client';

type Account = Pick<User, 'id' | 'role' | 'isActive'>;
type Viewer = Account & Pick<User, 'departmentId' | 'branchId'>;
type Database = Pick<Prisma.TransactionClient, 'user' | 'memo'>;

export function memoTypeAccess(user: Account): Prisma.MemoTypeWhereInput {
  if (!user.isActive) return { id: { in: [] } };
  if (user.role === 'ADMIN') return {};
  return { OR: [{ accessRestricted: false }, { accessUsers: { some: { userId: user.id } } }] };
}

// Re-evaluate the current type permissions even for archived documents and their authors.
function permittedTypes(user: Account): Prisma.MemoWhereInput {
  if (!user.isActive) return { id: { in: [] } };
  if (user.role === 'ADMIN') return {};
  return { OR: [{ memoTypeId: null }, { memoType: { is: memoTypeAccess(user) } }] };
}

export function memoListWhere(user: Viewer): Prisma.MemoWhereInput {
  if (user.role === 'ADMIN' && user.isActive) return { deletedAt: null };
  const audience: Prisma.MemoWhereInput[] = [{ createdById: user.id }];
  // Approval branches and the ability to author in all branches never grant list access.
  if (user.branchId && user.departmentId) {
    audience.push({
      departmentId: user.departmentId, branchId: user.branchId, status: { not: 'DRAFT' },
    });
  }
  return { deletedAt: null, AND: [permittedTypes(user), { OR: audience }] };
}

// Each endpoint retains its original workflow participation check, independent of list access.
export async function canReadMemo(db: Database, user: Viewer, id: string, participates: boolean) {
  if (!user.isActive) return false;
  if (participates || user.role === 'ADMIN') return true;
  return Boolean(await db.memo.findUnique({ where: { ...memoListWhere(user), id }, select: { id: true } }));
}

export function managedMemoWhere(user: Account): Prisma.MemoWhereInput {
  return {
    deletedAt: null,
    ...(user.role === 'ADMIN' ? {} : { createdById: user.id }),
    ...permittedTypes(user),
  };
}

export async function managedMemo(db: Database, userId: string, id: string): Promise<Prisma.MemoWhereUniqueInput> {
  const user = await db.user.findUnique({
    where: { id: userId }, select: { id: true, role: true, isActive: true },
  });
  return { id, AND: user ? managedMemoWhere(user) : { OR: [] } };
}
