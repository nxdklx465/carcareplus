'use client';

import { CalendarCheck2, SearchCheck, UserCircle2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from './AuthProvider';

export function MobileBottomNav() {
  const pathname = usePathname() ?? '/';
  const { member } = useAuth();

  if (pathname.startsWith('/board') || pathname.startsWith('/admin')) return null;

  const items = [
    {
      href: '/',
      label: 'จองคิว',
      icon: CalendarCheck2,
      active: pathname === '/',
    },
    {
      href: '/status',
      label: 'เช็กคิว',
      icon: SearchCheck,
      active: pathname.startsWith('/status'),
    },
    {
      href: member ? '/account' : '/login',
      label: member ? 'บัญชีฉัน' : 'เข้าสู่ระบบ',
      icon: UserCircle2,
      active: pathname.startsWith('/account') || pathname.startsWith('/login'),
      badge: Boolean(member),
    },
  ];

  return (
    <nav
      aria-label="แถบนำทางหลัก"
      className="gpu-layer fixed bottom-0 left-0 right-0 z-40 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_12px_rgba(0,0,0,0.05)] lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-3 px-2 py-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center transition-colors"
            >
              {item.active && (
                <span className="absolute top-0 h-[3px] w-10 rounded-full bg-[#EA580C]" />
              )}
              <span className="relative flex items-center justify-center">
                <Icon
                  className={`h-5 w-5 ${item.active ? 'text-[#111111]' : 'text-neutral-400'}`}
                />
                {item.badge && (
                  <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full border border-white bg-emerald-500" />
                )}
              </span>
              <span
                className={`text-xs font-bold ${
                  item.active ? 'text-[#111111]' : 'text-neutral-500'
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
