import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { saveWorkflowPosition } from '@/lib/edocuments/admin-service';
import { parseBody, workflowPositionSchema } from '@/lib/edocuments/schemas';
import { eDocumentsErrorResponse } from '@/lib/edocuments/http';

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const input = parseBody(workflowPositionSchema, await request.json().catch(() => null));
    return NextResponse.json(await saveWorkflowPosition(prisma, String(session.id), input));
  } catch (error) {
    return eDocumentsErrorResponse(error);
  }
}
