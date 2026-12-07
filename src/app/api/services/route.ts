import { NextResponse } from 'next/server';
import { getDataMode, listActiveServices } from '@/lib/data-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const services = await listActiveServices();
    return NextResponse.json({
      services,
      mode: getDataMode(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'เกิดข้อผิดพลาดในการโหลดบริการ';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
