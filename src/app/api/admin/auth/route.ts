import { NextRequest, NextResponse } from 'next/server';
import {
  clearAdminCookie,
  isAdminAuthenticated,
  setAdminCookie,
  verifyAdminPin,
} from '@/lib/admin-auth';
import { getDataMode } from '@/lib/data-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  return NextResponse.json({
    authenticated,
    mode: getDataMode(),
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { pin?: string };
    const pin = String(body.pin ?? '');

    if (!pin || !(await verifyAdminPin(pin))) {
      return NextResponse.json({ error: 'รหัส PIN ไม่ถูกต้อง กรุณาลองใหม่' }, { status: 401 });
    }

    await setAdminCookie();
    return NextResponse.json({ authenticated: true, mode: getDataMode() });
  } catch {
    return NextResponse.json({ error: 'ข้อมูลไม่ถูกต้อง' }, { status: 400 });
  }
}

export async function DELETE() {
  await clearAdminCookie();
  return NextResponse.json({ authenticated: false });
}
