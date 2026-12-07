import { NextRequest, NextResponse } from 'next/server';
import { createBooking } from '@/lib/data-store';
import { isValidDateString, isValidThaiPhone } from '@/lib/date-utils';
import { isValidCarType } from '@/types/booking';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;

    const customerName = String(body.customerName ?? '').trim();
    const customerPhone = String(body.customerPhone ?? '').trim();
    const licensePlate = String(body.licensePlate ?? '').trim();
    const carType = String(body.carType ?? '').trim();
    const serviceId = String(body.serviceId ?? '').trim();
    const bookingDate = String(body.bookingDate ?? '').trim();
    const timeSlot = String(body.timeSlot ?? '').trim();

    if (!isValidCarType(carType)) {
      return NextResponse.json({ error: 'กรุณาเลือกประเภทรถให้ถูกต้อง' }, { status: 400 });
    }
    if (!serviceId) {
      return NextResponse.json({ error: 'กรุณาเลือกแพ็กเกจบริการ' }, { status: 400 });
    }
    if (!isValidDateString(bookingDate)) {
      return NextResponse.json({ error: 'กรุณาเลือกวันที่ให้ถูกต้อง' }, { status: 400 });
    }
    if (!timeSlot) {
      return NextResponse.json({ error: 'กรุณาเลือกเวลาที่ต้องการ' }, { status: 400 });
    }
    if (customerName.length < 1 || customerName.length > 60) {
      return NextResponse.json({ error: 'กรุณากรอกชื่อเล่น (ไม่เกิน 60 ตัวอักษร)' }, { status: 400 });
    }
    if (!isValidThaiPhone(customerPhone)) {
      return NextResponse.json(
        { error: 'กรุณากรอกเบอร์โทรศัพท์ที่ถูกต้อง (9–10 หลัก ขึ้นต้นด้วย 0)' },
        { status: 400 },
      );
    }

    const booking = await createBooking({
      customerName,
      customerPhone,
      licensePlate,
      carType,
      serviceId,
      bookingDate,
      timeSlot,
    });

    return NextResponse.json({ booking }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถสร้างการจองได้';
    const isClientRuleError =
      message.includes('เต็มแล้ว') ||
      message.includes('ปิดให้บริการ') ||
      message.includes('ย้อนหลัง') ||
      message.includes('เลยกำหนด');
    return NextResponse.json({ error: message }, { status: isClientRuleError ? 409 : 400 });
  }
}
