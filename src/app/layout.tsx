import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { ShopProvider } from '@/components/ShopProvider';
import { SiteFooter } from '@/components/SiteFooter';
import { SHOP_INFO } from '@/lib/shop-info';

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
    <html lang="th">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Anuphan:wght@400;500;600;700&display=swap"
        />
      </head>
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
