import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import {
  getDataMode,
  getPublicShopSettings,
  listClosedDates,
  updateShopSettings,
  type ShopSettingsUpdateInput,
} from '@/lib/data-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบด้วยรหัส PIN' }, { status: 401 });
  }

  try {
    const [settings, closedDates] = await Promise.all([
      getPublicShopSettings(),
      listClosedDates(),
    ]);
    return NextResponse.json({
      settings,
      closedDates,
      mode: getDataMode(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถโหลดการตั้งค่าได้';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบด้วยรหัส PIN' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const patch: ShopSettingsUpdateInput = {};

    if (body.shop_name !== undefined) patch.shop_name = String(body.shop_name);
    if (body.shop_address !== undefined) patch.shop_address = String(body.shop_address);
    if (body.shop_phone !== undefined) patch.shop_phone = String(body.shop_phone);
    if (body.google_maps_url !== undefined) patch.google_maps_url = String(body.google_maps_url);
    if (body.business_hours_text !== undefined) {
      patch.business_hours_text = String(body.business_hours_text);
    }
    if (body.open_time !== undefined) patch.open_time = String(body.open_time);
    if (body.close_time !== undefined) patch.close_time = String(body.close_time);
    if (body.slot_start_time !== undefined) patch.slot_start_time = String(body.slot_start_time);
    if (body.slot_end_time !== undefined) patch.slot_end_time = String(body.slot_end_time);
    if (body.slot_interval_minutes !== undefined) {
      patch.slot_interval_minutes = Number(body.slot_interval_minutes) === 30 ? 30 : 60;
    }
    if (body.capacity_per_slot !== undefined) {
      patch.capacity_per_slot = Number(body.capacity_per_slot);
    }
    if (Array.isArray(body.closed_weekdays)) {
      patch.closed_weekdays = body.closed_weekdays.map((n) => Number(n));
    }

    const settings = await updateShopSettings(patch);
    return NextResponse.json({ settings });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'บันทึกการตั้งค่าไม่สำเร็จ';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
