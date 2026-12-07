import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { getAnnouncement, updateAnnouncement } from '@/lib/data-store';
import { isValidAnnouncementTheme } from '@/types/booking';

export const dynamic = 'force-dynamic';

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบด้วยรหัส PIN' }, { status: 401 });
  }

  try {
    const announcement = await getAnnouncement();
    return NextResponse.json({ announcement });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'โหลดประกาศไม่สำเร็จ';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบด้วยรหัส PIN' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      message?: string;
      is_active?: boolean;
      theme?: string;
    };

    const rawTheme = String(body.theme ?? 'blue');
    const theme = isValidAnnouncementTheme(rawTheme) ? rawTheme : 'blue';

    const announcement = await updateAnnouncement({
      message: String(body.message ?? ''),
      is_active: Boolean(body.is_active),
      theme,
    });

    return NextResponse.json({ announcement });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'บันทึกประกาศไม่สำเร็จ';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
