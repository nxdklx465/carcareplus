import { NextResponse } from 'next/server';
import {
  getAnnouncement,
  getDataMode,
  getPublicShopSettings,
  listClosedDates,
} from '@/lib/data-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [settings, announcement, closedDates] = await Promise.all([
      getPublicShopSettings(),
      getAnnouncement(),
      listClosedDates(),
    ]);

    return NextResponse.json({
      settings,
      announcement,
      closedDates,
      mode: getDataMode(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถโหลดข้อมูลร้านได้';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
