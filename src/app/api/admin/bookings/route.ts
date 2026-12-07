import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { getBookingsByDate, getDataMode } from '@/lib/data-store';
import { getTodayBangkok, isValidDateString } from '@/lib/date-utils';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบด้วยรหัส PIN' }, { status: 401 });
  }

  try {
    const dateParam = request.nextUrl.searchParams.get('date') ?? getTodayBangkok();
    if (!isValidDateString(dateParam)) {
      return NextResponse.json({ error: 'รูปแบบวันที่ไม่ถูกต้อง' }, { status: 400 });
    }

    const result = await getBookingsByDate(dateParam);
    return NextResponse.json({
      date: dateParam,
      mode: getDataMode(),
      ...result,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถโหลดรายการคิวได้';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
