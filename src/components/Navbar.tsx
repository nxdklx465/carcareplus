'use client';

import {
  CalendarCheck2,
  CarFront,
  LogIn,
  PhoneCall,
  SearchCheck,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { toTelHref } from '@/lib/shop-info';
import { useAuth } from './AuthProvider';
import { useShop } from './ShopProvider';

export function Navbar() {
  const pathname = usePathname() ?? '/';
  const { shop } = useShop();
  const { member } = useAuth();

  if (pathname.startsWith('/board')) return null;

  const navItems = [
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
  ];

  const memberInitial = member?.full_name?.trim().charAt(0).toUpperCase() || 'ส';

  return (
    <header className="gpu-layer sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#111111] text-white">
            <CarFront className="h-5 w-5 text-[#F97316]" />
          </span>
          <div className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-bold tracking-tight text-[#111111] sm:text-base">
              {shop.shop_name}
            </span>
            <span className="hidden truncate text-[11px] font-medium text-neutral-500 sm:block">
              {shop.business_hours_text}
            </span>
          </div>
        </Link>

        {/* Desktop Nav (Clean Customer Navigation — no admin button clutter) */}
        <div className="hidden items-center gap-2 lg:flex">
          <nav className="flex items-center gap-1" aria-label="เมนูหลัก">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold transition-colors ${
                    item.active
                      ? 'bg-[#111111] text-white'
                      : 'text-neutral-600 hover:bg-neutral-100 hover:text-[#111111]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <a
            href={toTelHref(shop.shop_phone)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-bold text-[#111111] transition-colors hover:bg-neutral-100 tabular-nums"
          >
            <PhoneCall className="h-3.5 w-3.5 text-[#EA580C]" />
            <span>{shop.shop_phone}</span>
          </a>

          {member ? (
            <Link
              href="/account"
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                pathname.startsWith('/account')
                  ? 'border-[#111111] bg-neutral-100 text-[#111111]'
                  : 'border-neutral-200 bg-white text-[#111111] hover:border-neutral-300'
              }`}
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#EA580C] text-[11px] font-bold text-white">
                {memberInitial}
              </span>
              <span className="max-w-[96px] truncate">{member.full_name}</span>
            </Link>
          ) : !pathname.startsWith('/admin') ? (
            <Link
              href="/login"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#EA580C] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#C2410C]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>เข้าสู่ระบบ</span>
            </Link>
          ) : null}
        </div>

        {/* Mobile Top Right: Single unmistakable Call button (zero icon clutter) */}
        <div className="flex shrink-0 items-center gap-2 lg:hidden">
          <a
            href={toTelHref(shop.shop_phone)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#111111] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-neutral-800"
          >
            <PhoneCall className="h-3.5 w-3.5 text-[#F97316]" />
            <span>โทรร้าน</span>
          </a>
        </div>
      </div>
    </header>
  );
}
