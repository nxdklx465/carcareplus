'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useShop } from './ShopProvider';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PwaContextValue {
  canInstall: boolean;
  isStandalone: boolean;
  isIos: boolean;
  triggerInstall: () => Promise<void>;
  openIosGuide: () => void;
}

const PwaContext = createContext<PwaContextValue>({
  canInstall: false,
  isStandalone: false,
  isIos: false,
  triggerInstall: async () => {},
  openIosGuide: () => {},
});

const DISMISS_KEY = 'lek_carcare_pwa_banner_dismissed_v1';

export function PwaProvider({ children }: { children: ReactNode }) {
  const { shop } = useShop();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent;
    const iosDevice = /iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream;
    setIsIos(iosDevice);

    // Register Service Worker with basePath support and check for latest deployment
    if ('serviceWorker' in navigator) {
      const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
      navigator.serviceWorker
        .register(`${basePath}/sw.js`)
        .then((reg) => {
          void reg.update();
        })
        .catch(() => {
          // Ignore registration errors in restricted contexts
        });
    }

    const dismissed = window.localStorage.getItem(DISMISS_KEY) === '1';

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (!standalone && !dismissed) {
        setShowBanner(true);
      }
    };

    const onInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
      setShowBanner(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    if (iosDevice && !standalone && !dismissed) {
      const timer = setTimeout(() => setShowBanner(true), 2500);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('beforeinstallprompt', onBeforeInstall);
        window.removeEventListener('appinstalled', onInstalled);
      };
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setShowBanner(false);
        setDeferredPrompt(null);
      }
      return;
    }
    setShowIosGuide(true);
  }, [deferredPrompt]);

  const dismissBanner = () => {
    setShowBanner(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore
    }
  };

  const canInstall = !isStandalone && (Boolean(deferredPrompt) || isIos);

  return (
    <PwaContext.Provider
      value={{
        canInstall,
        isStandalone,
        isIos,
        triggerInstall,
        openIosGuide: () => setShowIosGuide(true),
      }}
    >
      {children}

      {/* Floating Install App Banner (positioned cleanly above Mobile Bottom Nav) */}
      <AnimatePresence>
        {showBanner && !isStandalone && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="fixed bottom-[82px] left-3 right-3 z-40 mx-auto max-w-md md:bottom-5 md:left-auto md:right-5"
          >
            <div className="flex items-center gap-3 rounded-2xl border border-slate-700 bg-[#0F172A] p-3.5 text-white shadow-xl">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-white">
                <Smartphone className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">ติดตั้งแอป {shop.shop_name}</p>
                <p className="text-xs text-slate-300">
                  เปิดจองคิว เช็กสถานะรถสด และรับแจ้งเตือนฟรีไวเหมือนแอปแท้
                </p>
              </div>
              <button
                type="button"
                onClick={() => void triggerInstall()}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-[#1D4ED8] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-blue-600"
              >
                <Download className="h-3.5 w-3.5" />
                <span>ติดตั้ง</span>
              </button>
              <button
                type="button"
                onClick={dismissBanner}
                aria-label="ปิดแถบติดตั้งแอป"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Install Instructions Modal (for iOS Safari & browsers without native prompt) */}
      <AnimatePresence>
        {showIosGuide && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowIosGuide(false)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 backdrop-blur-xs sm:items-center"
          >
            <motion.div
              initial={{ opacity: 0, y: 30, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F172A] text-white">
                    <Smartphone className="h-6 w-6 text-blue-400" />
                  </span>
                  <div>
                    <h3 className="text-lg font-bold text-[#0F172A]">เพิ่มเป็นแอปบนหน้าจอมือถือ</h3>
                    <p className="text-xs text-slate-500">ไม่ต้องโหลดผ่าน Store ใช้งานเต็มหน้าจอทันที</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIosGuide(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ol className="mt-5 space-y-3 text-sm text-slate-700">
                <li className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-xs font-bold text-white">
                    1
                  </span>
                  <div>
                    <p className="font-bold text-[#0F172A]">
                      {isIos ? 'แตะปุ่ม "แชร์" (Share) ที่ด้านล่างจอ Safari' : 'แตะเมนูจุด 3 จุด (⋮) มุมขวาบนของเบราว์เซอร์'}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                      <Share className="h-3.5 w-3.5 text-[#1D4ED8]" />
                      <span>เปิดเมนูตัวเลือกของหน้าเว็บ</span>
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-xs font-bold text-white">
                    2
                  </span>
                  <div>
                    <p className="font-bold text-[#0F172A]">
                      เลือก &quot;เพิ่มไปยังหน้าจอโฮม&quot; (Add to Home Screen)
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                      <PlusSquare className="h-3.5 w-3.5 text-[#1D4ED8]" />
                      <span>แล้วกด &quot;เพิ่ม&quot; ไอคอน {shop.shop_name} จะขึ้นบนหน้าจอมือถือทันที</span>
                    </p>
                  </div>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-[#0F172A] px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
              >
                เข้าใจแล้ว
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </PwaContext.Provider>
  );
}

export function usePwaInstall() {
  return useContext(PwaContext);
}
