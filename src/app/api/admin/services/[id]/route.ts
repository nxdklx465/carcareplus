import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { deleteService, updateService } from '@/lib/data-store';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบด้วยรหัส PIN' }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;

    const patch: Record<string, unknown> = {};
    if (body.category !== undefined) {
      patch.category = body.category === 'accessories' ? 'accessories' : 'carcare';
    }
    if (body.name !== undefined) patch.name = String(body.name);
    if (body.description !== undefined) patch.description = String(body.description);
    if (body.duration_minutes !== undefined) patch.duration_minutes = Number(body.duration_minutes);
    if (body.features !== undefined) {
      patch.features = Array.isArray(body.features)
        ? body.features.map((f) => String(f))
        : typeof body.features === 'string'
          ? body.features.split('\n')
          : [];
    }
    if (body.price_eco !== undefined) patch.price_eco = Number(body.price_eco);
    if (body.price_sedan !== undefined) patch.price_sedan = Number(body.price_sedan);
    if (body.price_suv !== undefined) patch.price_suv = Number(body.price_suv);
    if (body.price_pickup_van !== undefined) patch.price_pickup_van = Number(body.price_pickup_van);
    if (body.is_active !== undefined) patch.is_active = Boolean(body.is_active);

    const service = await updateService(id, patch);
    return NextResponse.json({ service });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'แก้ไขบริการไม่สำเร็จ';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบด้วยรหัส PIN' }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    await deleteService(id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ลบบริการไม่สำเร็จ';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
