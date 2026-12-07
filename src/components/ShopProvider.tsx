'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getVerifiedOwnerUser, subscribeOwnerAuth } from '@/lib/admin-auth';
import { getPublicShopSettings } from '@/lib/client-store';
import { DEFAULT_SHOP_SETTINGS } from '@/lib/shop-info';
import type { PublicShopSettings } from '@/types/booking';

interface ShopContextValue {
  shop: PublicShopSettings;
  refreshShop: () => Promise<void>;
  setShopLocal: (next: PublicShopSettings) => void;
}

const ShopContext = createContext<ShopContextValue>({
  shop: DEFAULT_SHOP_SETTINGS,
  refreshShop: async () => {},
  setShopLocal: () => {},
});

export function ShopProvider({ children }: { children: React.ReactNode }) {
  const [shop, setShop] = useState<PublicShopSettings>(DEFAULT_SHOP_SETTINGS);
  const router = useRouter();
  const pathname = usePathname() ?? '/';

  const refreshShop = useCallback(async () => {
    try {
      const latest = await getPublicShopSettings();
      setShop(latest);
    } catch {
      // Keep default settings if network unavailable
    }
  }, []);

  useEffect(() => {
    void refreshShop();
  }, [refreshShop]);

  // If Supabase Auth redirects back to root '/' with #access_token or ?code, route owner to /admin
  useEffect(() => {
    if (typeof window === 'undefined' || pathname.startsWith('/admin')) return;
    const hasAuthCallback =
      window.location.hash.includes('access_token=') ||
      window.location.search.includes('code=') ||
      window.location.search.includes('error_description=');
    if (!hasAuthCallback) return;

    const redirectIfOwner = async () => {
      const owner = await getVerifiedOwnerUser();
      if (owner) {
        router.replace('/admin');
      } else if (window.location.search.includes('error_description=')) {
        router.replace(`/admin${window.location.search}`);
      }
    };

    void redirectIfOwner();
    const unsub = subscribeOwnerAuth((user) => {
      if (user) router.replace('/admin');
    });
    return () => unsub();
  }, [pathname, router]);

  useEffect(() => {
    if (typeof document !== 'undefined' && shop.shop_name) {
      document.title = `${shop.shop_name} | จองคิวล้างรถและประดับยนต์ออนไลน์`;
    }
  }, [shop.shop_name]);

  return (
    <ShopContext.Provider
      value={{
        shop,
        refreshShop,
        setShopLocal: setShop,
      }}
    >
      {children}
    </ShopContext.Provider>
  );
}

export function useShop(): ShopContextValue {
  return useContext(ShopContext);
}
