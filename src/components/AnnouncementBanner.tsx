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
    wrapper: 'border-neutral-300 bg-white text-[#111111]',
    iconBg: 'bg-[#111111] text-[#F97316]',
    label: 'ประกาศจากทางร้าน',
  },
  orange: {
    wrapper: 'border-orange-200 bg-[#FFF7ED] text-[#7C2D12]',
    iconBg: 'bg-[#EA580C] text-white',
    label: 'โปรโมชั่น / แจ้งเตือน',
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
      className={`mb-4 flex items-start gap-3 rounded-2xl border px-3.5 py-3 sm:items-center sm:px-4 ${style.wrapper}`}
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.iconBg}`}
      >
        <ThemeIcon theme={announcement.theme} />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-wide opacity-75">{style.label}</p>
        <p className="mt-0.5 whitespace-pre-line text-sm font-bold leading-snug sm:text-base">
          {message || '(ยังไม่ได้พิมพ์ข้อความประกาศ)'}
        </p>
      </div>
    </div>
  );
}
