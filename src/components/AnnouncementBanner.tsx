'use client';

import { AlertTriangle, Ban, Megaphone } from 'lucide-react';
import type { AnnouncementTheme, StoreAnnouncement } from '@/types/booking';

interface AnnouncementBannerProps {
  announcement: StoreAnnouncement;
  forcePreview?: boolean;
}

const THEME_STYLES: Record<
  AnnouncementTheme,
  {
    wrapper: string;
    iconBg: string;
    label: string;
  }
> = {
  blue: {
    wrapper: 'border-blue-200 bg-[#EFF6FF] text-[#1E3A8A]',
    iconBg: 'bg-[#1D4ED8] text-white',
    label: 'ประกาศจากทางร้าน',
  },
  orange: {
    wrapper: 'border-amber-300 bg-amber-50 text-amber-950',
    iconBg: 'bg-amber-600 text-white',
    label: 'แจ้งเตือน / โปรโมชั่น',
  },
  red: {
    wrapper: 'border-rose-300 bg-rose-50 text-rose-950',
    iconBg: 'bg-rose-600 text-white',
    label: 'ประกาศสำคัญ / แจ้งปิดร้าน',
  },
};

function ThemeIcon({ theme }: { theme: AnnouncementTheme }) {
  switch (theme) {
    case 'orange':
      return <AlertTriangle className="h-5 w-5" />;
    case 'red':
      return <Ban className="h-5 w-5" />;
    default:
      return <Megaphone className="h-5 w-5" />;
  }
}

export function AnnouncementBanner({
  announcement,
  forcePreview = false,
}: AnnouncementBannerProps) {
  const message = announcement.message.trim();
  if (!forcePreview && (!announcement.is_active || !message)) {
    return null;
  }

  const style = THEME_STYLES[announcement.theme] ?? THEME_STYLES.blue;

  return (
    <div
      role="status"
      className={`mb-5 flex items-start gap-3.5 rounded-2xl border p-4 sm:items-center sm:px-5 sm:py-4 ${style.wrapper}`}
    >
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${style.iconBg}`}
      >
        <ThemeIcon theme={announcement.theme} />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase tracking-wide opacity-80">{style.label}</p>
        <p className="mt-0.5 whitespace-pre-line text-base font-bold leading-snug sm:text-lg">
          {message || '(ยังไม่ได้พิมพ์ข้อความประกาศ)'}
        </p>
      </div>
    </div>
  );
}
