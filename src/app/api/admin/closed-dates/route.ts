import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { addClosedDate, removeClosedDate } from '@/lib/data-store';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบด้วยรหัส PIN' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { date?: string; reason?: string };
    const date = String(body.date ?? '').trim();
    const reason = String(body.reason ?? '').trim();

    const closedDate = await addClosedDate(date, reason);
    return NextResponse.json({ closedDate }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถบันทึกวันปิดรับคิวได้';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบด้วยรหัส PIN' }, { status: 401 });
  }

  try {
    const date = request.nextUrl.searchParams.get('date') ?? '';
    await removeClosedDate(date);
    return NextResponse.json({ removed: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถเปิดรับคิววันที่เลือกได้';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
