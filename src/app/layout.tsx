import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/components/AuthProvider';
import { MobileBottomNav } from '@/components/MobileBottomNav';
import { AppMotionProvider, PageTransition } from '@/components/MotionPrimitives';
import { Navbar } from '@/components/Navbar';
import { PwaProvider } from '@/components/PwaManager';
import { ShopProvider } from '@/components/ShopProvider';
import { SiteFooter } from '@/components/SiteFooter';
import { SHOP_INFO } from '@/lib/shop-info';

const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');

export const metadata: Metadata = {
  title: `${SHOP_INFO.name} | แอปจองคิวล้างรถและประดับยนต์ออนไลน์`,
  description: `แอปจองคิวออนไลน์ ${SHOP_INFO.name} จ.นครปฐม (${SHOP_INFO.hoursFull})`,
  manifest: `${basePath}/manifest.webmanifest`,
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'เล็กคาร์แคร์+',
  },
  icons: {
    icon: `${basePath}/icon-192.png`,
    apple: `${basePath}/apple-touch-icon.png`,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#0F172A',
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
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body className="flex min-h-screen flex-col bg-[#F8FAFC] font-sans text-[#0F172A] antialiased">
        <AppMotionProvider>
          <ShopProvider>
            <AuthProvider>
              <PwaProvider>
                <Navbar />
                <main className="flex flex-1 flex-col">
                  <PageTransition>{children}</PageTransition>
                </main>
                <div className="pb-20 lg:pb-0">
                  <SiteFooter />
                </div>
                <MobileBottomNav />
              </PwaProvider>
            </AuthProvider>
          </ShopProvider>
        </AppMotionProvider>
      </body>
    </html>
  );
}
