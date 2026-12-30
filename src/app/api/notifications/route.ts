import { memoListWhere } from '@/lib/edocuments/memo-access';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import prisma from '@/lib/prisma';

export async function GET() {
  const session = await getSession();
  if (!session?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = String(session.id);
  const actor = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, departmentId: true, branchId: true, role: true, isActive: true },
  });
  if (!actor?.isActive) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const where = {
    userId, type: { not: 'APPROVAL_PENDING' },
    OR: [
      { memoId: null },
      { memo: { is: memoListWhere(actor) } },
      { memo: { approvalRounds: { some: { steps: { some: { approverId: userId } } } } } },
    ],
  };
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where, orderBy: { createdAt: 'desc' }, take: 20,
      include: { memo: { select: { id: true, documentNo: true, subject: true } } },
    }),
    prisma.notification.count({ where: { ...where, readAt: null } }),
  ]);
  return NextResponse.json({ items, unreadCount });
}
