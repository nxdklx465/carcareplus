'use client';

import { motion } from 'framer-motion';
import { CalendarCheck2, SearchCheck, ShieldCheck, UserCircle2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from './AuthProvider';

export function MobileBottomNav() {
  const pathname = usePathname() ?? '/';
  const { member } = useAuth();

  if (pathname.startsWith('/board')) return null;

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
      label: member ? 'สมาชิก' : 'เข้าสู่ระบบ',
      icon: UserCircle2,
      active: pathname.startsWith('/account') || pathname.startsWith('/login'),
      badge: Boolean(member),
    },
    {
      href: '/admin',
      label: 'ร้านค้า',
      icon: ShieldCheck,
      active: pathname.startsWith('/admin'),
    },
  ];

  return (
    <nav
      aria-label="แถบนำทางแอปมือถือ"
      className="gpu-layer fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(15,23,42,0.06)] lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-4 px-2 py-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              data-tour-status={item.href === '/status' ? 'true' : undefined}
              className="relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-center transition-colors active:scale-95"
            >
              {item.active && (
                <motion.span
                  layoutId="mobile-bottom-nav-pill"
                  transition={{ type: 'spring', stiffness: 540, damping: 30, mass: 0.56 }}
                  className="absolute inset-x-1.5 inset-y-0.5 rounded-2xl bg-[#EFF6FF]"
                />
              )}
              <motion.span
                animate={item.active ? { scale: 1.08, y: -1 } : { scale: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 520, damping: 24, mass: 0.55 }}
                className="relative z-10 flex items-center justify-center"
              >
                <Icon
                  className={`h-5 w-5 transition-colors ${
                    item.active ? 'text-[#1D4ED8]' : 'text-slate-500'
                  }`}
                />
                {item.badge && (
                  <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full border border-white bg-emerald-500" />
                )}
              </motion.span>
              <span
                className={`relative z-10 text-[11px] font-bold transition-colors ${
                  item.active ? 'text-[#1D4ED8]' : 'text-slate-500'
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
