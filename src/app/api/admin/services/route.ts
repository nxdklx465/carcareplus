import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { createService, listAllServices } from '@/lib/data-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบด้วยรหัส PIN' }, { status: 401 });
  }

  try {
    const services = await listAllServices();
    return NextResponse.json({ services });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถโหลดบริการได้';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบด้วยรหัส PIN' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const rawFeatures = body.features;
    const features = Array.isArray(rawFeatures)
      ? rawFeatures.map((f) => String(f))
      : typeof rawFeatures === 'string'
        ? rawFeatures.split('\n')
        : [];

    const service = await createService({
      category: body.category === 'accessories' ? 'accessories' : 'carcare',
      name: String(body.name ?? ''),
      description: String(body.description ?? ''),
      duration_minutes: Number(body.duration_minutes ?? 45),
      features,
      price_eco: Number(body.price_eco ?? 0),
      price_sedan: Number(body.price_sedan ?? 0),
      price_suv: Number(body.price_suv ?? 0),
      price_pickup_van: Number(body.price_pickup_van ?? 0),
      is_active: body.is_active === undefined ? true : Boolean(body.is_active),
    });

    return NextResponse.json({ service }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'เพิ่มบริการไม่สำเร็จ';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
