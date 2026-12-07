import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { updateBookingStatus } from '@/lib/data-store';
import { isValidBookingStatus } from '@/types/booking';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบด้วยรหัส PIN' }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as { status?: string };
    const status = String(body.status ?? '');

    if (!isValidBookingStatus(status)) {
      return NextResponse.json({ error: 'สถานะที่ระบุไม่ถูกต้อง' }, { status: 400 });
    }

    const booking = await updateBookingStatus(id, status);
    return NextResponse.json({ booking });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'อัปเดตสถานะไม่สำเร็จ';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
