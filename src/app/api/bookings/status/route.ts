import { NextRequest, NextResponse } from 'next/server';
import { findBookingsByPhoneOrCode } from '@/lib/data-store';
import { normalizePhone } from '@/lib/date-utils';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const phone = request.nextUrl.searchParams.get('phone') ?? '';
    const code = request.nextUrl.searchParams.get('code') ?? '';

    const cleanPhone = normalizePhone(phone);
    const cleanCode = code.trim();

    if (!cleanPhone && !cleanCode) {
      return NextResponse.json(
        { error: 'กรุณากรอกเบอร์โทรศัพท์หรือรหัสคิวเพื่อตรวจสอบสถานะ' },
        { status: 400 },
      );
    }

    const bookings = await findBookingsByPhoneOrCode({
      phone: cleanPhone || undefined,
      code: cleanCode || undefined,
    });

    return NextResponse.json({ bookings });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถค้นหาสถานะคิวได้';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
