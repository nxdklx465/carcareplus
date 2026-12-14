'use client';

import { Clock, Lock, MapPin, Navigation, PhoneCall, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { toTelHref } from '@/lib/shop-info';
import { useShop } from './ShopProvider';

export function SiteFooter() {
  const pathname = usePathname() ?? '/';
  const { shop } = useShop();

  if (pathname.startsWith('/board')) return null;

  return (
    <footer className="border-t border-neutral-200 bg-white py-8 pb-24 text-sm text-neutral-600 lg:pb-8">
      <div className="mx-auto max-w-4xl px-4">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <p className="text-base font-bold text-[#111111]">{shop.shop_name}</p>
            {shop.shop_address && (
              <p className="flex items-start gap-2 text-xs text-neutral-600 sm:text-sm">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                <span>{shop.shop_address}</span>
              </p>
            )}
            <p className="flex items-center gap-2 text-xs text-neutral-600 sm:text-sm">
              <Clock className="h-4 w-4 shrink-0 text-neutral-400" />
              <span>{shop.business_hours_text}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={toTelHref(shop.shop_phone)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-2 text-sm font-bold text-[#111111] transition-colors hover:bg-neutral-100 tabular-nums"
            >
              <PhoneCall className="h-4 w-4 text-[#EA580C]" />
              <span>โทร {shop.shop_phone}</span>
            </a>
            {shop.google_maps_url && (
              <a
                href={shop.google_maps_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-neutral-800"
              >
                <Navigation className="h-4 w-4 text-[#F97316]" />
                <span>เปิดแผนที่ร้าน</span>
              </a>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-4 text-xs text-neutral-400">
          <span>© {new Date().getFullYear()} {shop.shop_name}</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/privacy"
              className="inline-flex items-center gap-1 font-medium text-neutral-500 transition-colors hover:text-[#111111]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>นโยบายความเป็นส่วนตัว</span>
            </Link>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 font-medium text-neutral-400 transition-colors hover:text-[#111111]"
            >
              <Lock className="h-3 w-3" />
              <span>สำหรับเจ้าของร้าน</span>
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
