import type { Metadata, Viewport } from 'next';
import { Anuphan } from 'next/font/google';
import { Clock, MapPin, Navigation, PhoneCall } from 'lucide-react';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { getPublicShopSettings } from '@/lib/data-store';
import { DEFAULT_SHOP_SETTINGS, toTelHref } from '@/lib/shop-info';

export const dynamic = 'force-dynamic';

const anuphan = Anuphan({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-anuphan',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const shop = await getPublicShopSettings().catch(() => DEFAULT_SHOP_SETTINGS);
  return {
    title: `${shop.shop_name} | จองคิวล้างรถและประดับยนต์ออนไลน์`,
    description: `ระบบจองคิวออนไลน์ ${shop.shop_name} (${shop.business_hours_text})`,
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#F8FAFC',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const shop = await getPublicShopSettings().catch(() => DEFAULT_SHOP_SETTINGS);

  return (
    <html lang="th" className={anuphan.variable}>
      <body className="min-h-screen bg-[#F8FAFC] font-sans text-[#0F172A] antialiased flex flex-col">
        <Navbar shop={shop} />
        <main className="flex-1">{children}</main>
        <footer className="border-t border-slate-200 bg-white py-8 text-sm text-slate-600">
          <div className="mx-auto max-w-4xl px-4">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <p className="text-base font-bold text-[#0F172A]">{shop.shop_name}</p>
                {shop.shop_address && (
                  <p className="flex items-start gap-2 text-xs text-slate-600 sm:text-sm">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <span>{shop.shop_address}</span>
                  </p>
                )}
                <p className="flex items-center gap-2 text-xs text-slate-600 sm:text-sm">
                  <Clock className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>{shop.business_hours_text}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={toTelHref(shop.shop_phone)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-2 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 tabular-nums"
                >
                  <PhoneCall className="h-4 w-4 text-[#1D4ED8]" />
                  <span>โทร {shop.shop_phone}</span>
                </a>
                {shop.google_maps_url && (
                  <a
                    href={shop.google_maps_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF]"
                  >
                    <Navigation className="h-4 w-4" />
                    <span>เปิดแผนที่นำทาง</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
