import { NextRequest, NextResponse } from 'next/server';
import { getDailyAvailability, listClosedDates } from '@/lib/data-store';
import { getTodayBangkok, isValidDateString } from '@/lib/date-utils';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const dateParam = request.nextUrl.searchParams.get('date') ?? getTodayBangkok();
    if (!isValidDateString(dateParam)) {
      return NextResponse.json({ error: 'รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)' }, { status: 400 });
    }

    const [availability, closedDates] = await Promise.all([
      getDailyAvailability(dateParam),
      listClosedDates(),
    ]);

    return NextResponse.json({
      ...availability,
      closedDates,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถตรวจสอบคิวว่างได้';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
