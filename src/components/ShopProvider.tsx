'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getAdminSessionInfo, subscribeAdminAuth } from '@/lib/admin-auth';
import { getPublicShopSettings } from '@/lib/client-store';
import { DEFAULT_SHOP_SETTINGS } from '@/lib/shop-info';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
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

  // If Supabase Auth redirects back to root '/' with #access_token or ?code,
  // route shop operators to /admin and Google customers to /login (never interrupt /login or /account!)
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      pathname.startsWith('/admin') ||
      pathname.startsWith('/login') ||
      pathname.startsWith('/account')
    ) {
      return;
    }
    const hasAuthCallback =
      window.location.hash.includes('access_token=') ||
      window.location.search.includes('code=') ||
      window.location.search.includes('error_description=');
    if (!hasAuthCallback) return;

    let routed = false;
    const handleRootAuthCallback = async () => {
      if (routed) return;
      const adminInfo = await getAdminSessionInfo();
      if (adminInfo) {
        routed = true;
        router.replace('/admin');
        return;
      }

      if (isSupabaseConfigured()) {
        const sb = getSupabaseClient();
        const { data } = await sb.auth.getSession();
        const user = data.session?.user;
        const provider = String(user?.app_metadata?.provider ?? '');
        const providers = Array.isArray(user?.app_metadata?.providers)
          ? (user.app_metadata.providers as string[])
          : [];
        if (user && (provider === 'google' || providers.includes('google'))) {
          routed = true;
          router.replace('/login');
          return;
        }
      }

      if (window.location.search.includes('error_description=')) {
        routed = true;
        router.replace(`/login${window.location.search}`);
      }
    };

    void handleRootAuthCallback();
    const unsub = subscribeAdminAuth((info) => {
      if (!routed && info) {
        routed = true;
        router.replace('/admin');
      }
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
