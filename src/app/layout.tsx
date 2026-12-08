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
const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? 'https://nxdklx465.github.io/carcareplus'
).replace(/\/+$/, '');
const OG_IMAGE_URL = `${SITE_URL}/og-cover-v2.png`;

const LOCAL_BUSINESS_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'AutoWash',
  '@id': `${SITE_URL}/#autowash`,
  name: SHOP_INFO.name,
  alternateName: SHOP_INFO.shortName,
  description: `บริการล้างสี-ดูดฝุ่น-อัดฉีด เริ่มต้น 160 บาท และติดตั้งประดับยนต์ครบวงจร จองคิวออนไลน์ได้ 24 ชม. ไม่ต้องมัดจำ เช็กสถานะรถสดผ่านมือถือ (${SHOP_INFO.hoursFull})`,
  url: `${SITE_URL}/`,
  image: OG_IMAGE_URL,
  logo: `${SITE_URL}/icon-512.png`,
  telephone: '+66-88-187-6998',
  priceRange: '฿฿',
  hasMap: SHOP_INFO.mapsUrl,
  address: {
    '@type': 'PostalAddress',
    streetAddress: '424 หมู่ 6 ต.สามควายเผือก',
    addressLocality: 'อ.เมืองนครปฐม',
    addressRegion: 'นครปฐม',
    postalCode: '73000',
    addressCountry: 'TH',
  },
  openingHoursSpecification: [
    {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      opens: '07:00',
      closes: '17:00',
    },
  ],
  potentialAction: {
    '@type': 'ReserveAction',
    target: {
      '@type': 'EntryPoint',
      urlTemplate: `${SITE_URL}/`,
      inLanguage: 'th',
      actionPlatform: [
        'http://schema.org/DesktopWebPlatform',
        'http://schema.org/MobileWebPlatform',
      ],
    },
    result: {
      '@type': 'Reservation',
      name: 'จองคิวล้างรถและประดับยนต์ออนไลน์',
    },
  },
};

export const metadata: Metadata = {
  metadataBase: new URL(`${SITE_URL}/`),
  title: {
    default: `${SHOP_INFO.name} | จองคิวล้างรถและประดับยนต์ออนไลน์ นครปฐม`,
    template: `%s | ${SHOP_INFO.shortName}`,
  },
  description: `จองคิวล้างรถออนไลน์ ${SHOP_INFO.name} ต.สามควายเผือก จ.นครปฐม ล้างสี-ดูดฝุ่น-อัดฉีด เริ่มต้น 160 บาท ติดตั้งประดับยนต์ครบวงจร ไม่ต้องมัดจำ เช็กสถานะรถสดผ่านมือถือ (${SHOP_INFO.hoursFull})`,
  keywords: [
    'ร้านเล็กคาร์แคร์',
    'ร้านเล็กคาร์แคร์และประดับยนต์',
    'คาร์แคร์ นครปฐม',
    'ล้างรถ นครปฐม',
    'ล้างรถ สามควายเผือก',
    'จองคิวล้างรถออนไลน์',
    'ประดับยนต์ นครปฐม',
    'ล้างสีดูดฝุ่น นครปฐม',
  ],
  alternates: {
    canonical: `${SITE_URL}/`,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  openGraph: {
    type: 'website',
    locale: 'th_TH',
    url: `${SITE_URL}/`,
    siteName: SHOP_INFO.name,
    title: `${SHOP_INFO.name} — จองคิวล้างรถออนไลน์ 24 ชม.`,
    description: `ล้างสี-ดูดฝุ่น-อัดฉีด เริ่มต้น 160 บาท และติดตั้งประดับยนต์ครบวงจร จองคิวออนไลน์ไม่ต้องมัดจำ เช็กสถานะรถสดผ่านมือถือ • ต.สามควายเผือก จ.นครปฐม โทร ${SHOP_INFO.phoneDisplay}`,
    images: [
      {
        url: OG_IMAGE_URL,
        width: 1200,
        height: 630,
        alt: `${SHOP_INFO.name} จองคิวล้างรถและประดับยนต์ออนไลน์ จ.นครปฐม`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SHOP_INFO.name} — จองคิวล้างรถออนไลน์`,
    description: `ล้างสี-ดูดฝุ่น ขัดเคลือบ ประดับยนต์ จ.นครปฐม จองคิวออนไลน์ไม่ต้องมัดจำ • โทร ${SHOP_INFO.phoneDisplay}`,
    images: [OG_IMAGE_URL],
  },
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(LOCAL_BUSINESS_JSON_LD) }}
        />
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
