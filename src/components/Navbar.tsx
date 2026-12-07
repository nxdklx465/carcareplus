'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarCheck2, CarFront, PhoneCall, SearchCheck, ShieldCheck } from 'lucide-react';
import { toTelHref } from '@/lib/shop-info';
import type { PublicShopSettings } from '@/types/booking';

interface NavbarProps {
  shop: PublicShopSettings;
}

export function Navbar({ shop }: NavbarProps) {
  const pathname = usePathname();

  const navItems = [
    {
      href: '/',
      label: 'จองคิว',
      icon: CalendarCheck2,
      active: pathname === '/',
    },
    {
      href: '/status',
      label: 'เช็กสถานะ',
      icon: SearchCheck,
      active: pathname.startsWith('/status'),
    },
    {
      href: '/admin',
      label: 'เจ้าของร้าน',
      icon: ShieldCheck,
      active: pathname.startsWith('/admin'),
    },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-2 px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2.5 group">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-white transition-colors group-hover:bg-[#1E40AF]">
            <CarFront className="h-5 w-5" />
          </span>
          <div className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-bold tracking-tight text-[#0F172A] sm:text-base">
              {shop.shop_name}
            </span>
            <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
              {shop.business_hours_text}
            </span>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <a
            href={toTelHref(shop.shop_phone)}
            className="hidden min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 md:inline-flex tabular-nums"
          >
            <PhoneCall className="h-3.5 w-3.5 text-[#1D4ED8]" />
            <span>{shop.shop_phone}</span>
          </a>

          <nav className="flex items-center gap-1 sm:gap-1.5" aria-label="เมนูหลัก">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors sm:px-3 sm:text-sm ${
                    item.active
                      ? 'bg-blue-50 text-[#1D4ED8]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
}
