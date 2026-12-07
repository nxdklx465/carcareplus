'use client';

import { motion } from 'framer-motion';
import {
  CalendarCheck2,
  CarFront,
  Download,
  LogIn,
  PhoneCall,
  SearchCheck,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { toTelHref } from '@/lib/shop-info';
import { useAuth } from './AuthProvider';
import { CustomerNotificationBell } from './CustomerNotificationBell';
import { usePwaInstall } from './PwaManager';
import { useShop } from './ShopProvider';

export function Navbar() {
  const pathname = usePathname() ?? '/';
  const { shop } = useShop();
  const { member } = useAuth();
  const { isStandalone, triggerInstall } = usePwaInstall();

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

  const memberInitial = member?.full_name?.trim().charAt(0).toUpperCase() || 'ส';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-2 px-4">
        <Link href="/" className="group flex min-w-0 items-center gap-2.5">
          <motion.span
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white shadow-sm transition-colors group-hover:bg-[#1D4ED8]"
          >
            <CarFront className="h-5 w-5" />
          </motion.span>
          <div className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-bold tracking-tight text-[#0F172A] sm:text-base">
              {shop.shop_name}
            </span>
            <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
              {shop.business_hours_text}
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <div className="hidden items-center gap-1.5 md:flex">
          <nav className="flex items-center gap-1" aria-label="เมนูหลัก">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                    item.active ? 'text-[#1D4ED8]' : 'text-slate-600 hover:text-[#0F172A]'
                  }`}
                >
                  {item.active && (
                    <motion.span
                      layoutId="desktop-nav-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 23, mass: 0.68 }}
                      className="absolute inset-0 rounded-xl bg-[#EFF6FF]"
                    />
                  )}
                  <Icon className="relative z-10 h-4 w-4 shrink-0" />
                  <span className="relative z-10">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {!isStandalone && (
            <button
              type="button"
              onClick={() => void triggerInstall()}
              title="ติดตั้งแอปลงหน้าจอ"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#0F172A] transition-all hover:border-[#1D4ED8] hover:text-[#1D4ED8] active:scale-95"
            >
              <Download className="h-3.5 w-3.5 text-[#1D4ED8]" />
              <span>ติดตั้งแอป</span>
            </button>
          )}

          <CustomerNotificationBell />

          {member ? (
            <Link
              href="/account"
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                pathname.startsWith('/account')
                  ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-slate-200 bg-white text-[#0F172A] hover:border-slate-300'
              }`}
            >
              <span
                className="flex h-6 w-6 items-center justify-center rounded-lg text-[11px] font-bold text-white"
                style={{ backgroundColor: member.avatar_color || '#1D4ED8' }}
              >
                {memberInitial}
              </span>
              <span className="max-w-[96px] truncate">{member.full_name}</span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#1E40AF] active:scale-95"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>เข้าสู่ระบบ</span>
            </Link>
          )}
        </div>

        {/* Mobile App Top Actions */}
        <div className="flex shrink-0 items-center gap-1.5 md:hidden">
          {!isStandalone && (
            <button
              type="button"
              onClick={() => void triggerInstall()}
              aria-label="ติดตั้งแอปลงมือถือ"
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-2.5 text-xs font-bold text-[#0F172A] active:scale-95"
            >
              <Download className="h-3.5 w-3.5 text-[#1D4ED8]" />
              <span>โหลดแอป</span>
            </button>
          )}

          <CustomerNotificationBell />

          <a
            href={toTelHref(shop.shop_phone)}
            aria-label="โทรติดต่อร้าน"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-[#F8FAFC] text-[#1D4ED8] active:scale-95"
          >
            <PhoneCall className="h-4 w-4" />
          </a>

          {member ? (
            <Link
              href="/account"
              aria-label="บัญชีสมาชิก"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold text-white shadow-sm active:scale-95"
              style={{ backgroundColor: member.avatar_color || '#1D4ED8' }}
            >
              {memberInitial}
            </Link>
          ) : (
            <Link
              href="/login"
              className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#1D4ED8] px-2.5 text-xs font-bold text-white active:scale-95"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>ล็อกอิน</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
