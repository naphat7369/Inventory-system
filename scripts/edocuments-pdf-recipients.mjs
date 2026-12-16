import { createHash } from 'node:crypto';
import { pdfEmail } from '../src/lib/edocuments/pdf-email.mjs';

// Additional recipients get separate messages, never a shared To/CC list.
export async function queuePdfCopies(tx, memo, payload, creatorEmail) {
  const ids = payload.pdfRecipientIds;
  if (!memo.memoTypeId || !Array.isArray(ids) || !ids.length || memo.approvalStatus !== 'APPROVED' || memo.deletedAt) return;
  const rows = await tx.memoTypePdfRecipient.findMany({
    where: { memoTypeId: memo.memoTypeId, userId: { in: ids }, user: { isActive: true } },
    select: { userId: true, user: { select: { email: true } } },
    orderBy: { userId: 'asc' },
  });
  const { memoVersionId } = payload;
  const seen = new Set([pdfEmail(creatorEmail)]);
  for (const { userId, user } of rows) {
    const recipient = pdfEmail(user.email);
    if (!recipient || seen.has(recipient) || userId === memo.createdById) continue;
    seen.add(recipient);
    const key = 'AUTO:' + createHash('sha256').update(`official:${memo.id}:${memoVersionId}:${userId}`).digest('hex');
    await tx.emailDelivery.upsert({
      where: { idempotencyKey: key }, update: {},
      create: {
        memoId: memo.id, memoVersionId, recipientUserId: userId, recipient,
        template: 'MEMO_OFFICIAL_PDF', idempotencyKey: key, maxAttempts: 3,
        payload: JSON.stringify({ pdfCopyTypeId: memo.memoTypeId, documentNo: memo.documentNo, subject: memo.subject }),
      },
    });
  }
}

// A queued email may be retried after the admin removes a user or changes an address.
export async function canSendPdfCopy(db, memo, delivery, typeId) {
  if (memo.approvalStatus !== 'APPROVED' || memo.deletedAt || memo.memoTypeId !== typeId || !delivery.recipientUserId) return false;
  const row = await db.memoTypePdfRecipient.findUnique({
    where: { memoTypeId_userId: { memoTypeId: typeId, userId: delivery.recipientUserId } },
    select: { user: { select: { isActive: true, email: true } } },
  });
  return Boolean(row?.user.isActive && delivery.recipient && pdfEmail(row.user.email) === delivery.recipient);
}
