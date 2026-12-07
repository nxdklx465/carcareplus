import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated, setAdminCookie, verifyAdminPin } from '@/lib/admin-auth';
import { updateAdminPin } from '@/lib/data-store';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบด้วยรหัส PIN' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      currentPin?: string;
      newPin?: string;
    };

    const currentPin = String(body.currentPin ?? '').trim();
    const newPin = String(body.newPin ?? '').trim();

    if (!currentPin || !(await verifyAdminPin(currentPin))) {
      return NextResponse.json({ error: 'รหัส PIN ปัจจุบันไม่ถูกต้อง' }, { status: 400 });
    }

    await updateAdminPin(newPin);
    await setAdminCookie();

    return NextResponse.json({ updated: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'เปลี่ยนรหัส PIN ไม่สำเร็จ';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
