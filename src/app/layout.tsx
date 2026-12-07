import type { Metadata, Viewport } from 'next';
import { Anuphan } from 'next/font/google';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { ShopProvider } from '@/components/ShopProvider';
import { SiteFooter } from '@/components/SiteFooter';
import { SHOP_INFO } from '@/lib/shop-info';

const anuphan = Anuphan({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-anuphan',
  display: 'swap',
});

export const metadata: Metadata = {
  title: `${SHOP_INFO.name} | จองคิวล้างรถและประดับยนต์ออนไลน์`,
  description: `ระบบจองคิวออนไลน์ ${SHOP_INFO.name} จ.นครปฐม (${SHOP_INFO.hoursFull})`,
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#F8FAFC',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={anuphan.variable}>
      <body className="min-h-screen bg-[#F8FAFC] font-sans text-[#0F172A] antialiased flex flex-col">
        <ShopProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </ShopProvider>
      </body>
    </html>
  );
}
