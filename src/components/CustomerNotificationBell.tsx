'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Camera,
  CheckCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Droplets,
  MessageSquareText,
  Sparkles,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  findBookingsByPhoneOrCode,
  subscribeBookingsRealtime,
} from '@/lib/client-store';
import { formatCurrency, formatThaiDate } from '@/lib/date-utils';
import {
  checkAndNotifyUpcomingBookings,
  getWebNotificationPermission,
  isWebNotificationEnabled,
  playNotificationChime,
  requestWebNotificationPermission,
  sendWebNotification,
  setWebNotificationEnabled,
} from '@/lib/notifications';
import { listSavedVehicles } from '@/lib/saved-vehicles';
import type { Booking } from '@/types/booking';
import { useAuth } from './AuthProvider';
import { useShop } from './ShopProvider';

type NotifKind = 'washing' | 'completed' | 'payment_paid' | 'payment_rejected' | 'note' | 'photo' | 'booked';

interface CustomerNotifItem {
  id: string;
  bookingCode: string;
  kind: NotifKind;
  title: string;
  body: string;
  createdAt: string;
  href: string;
}

const READ_IDS_KEY = 'lek_carcare_notif_read_ids_v1';
const LAST_TOAST_EMITTED = new Map<string, number>();

function readReadIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(READ_IDS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveReadIds(ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(READ_IDS_KEY, JSON.stringify(Array.from(ids).slice(-200)));
  } catch {
    // ignore
  }
}

function formatRelativeThai(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'เมื่อสักครู่';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} นาทีที่แล้ว`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ชม. ที่แล้ว`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'เมื่อวาน';
  if (days < 7) return `${days} วันที่แล้ว`;
  return formatThaiDate(iso.slice(0, 10), 'short');
}

function deriveNotificationsFromBookings(bookings: Booking[]): CustomerNotifItem[] {
  const items: CustomerNotifItem[] = [];

  for (const b of bookings.slice(0, 12)) {
    const href = `/status/?code=${encodeURIComponent(b.booking_code)}`;
    const ts = b.updated_at || b.created_at;

    if (b.status === 'completed') {
      items.push({
        id: `${b.id}:completed`,
        bookingCode: b.booking_code,
        kind: 'completed',
        title: 'รถเสร็จพร้อมรับแล้ว!',
        body: `คิว ${b.booking_code} (${b.service_name}) เสร็จเรียบร้อย สามารถมารับรถได้เลยครับ`,
        createdAt: ts,
        href,
      });
    } else if (b.status === 'washing') {
      items.push({
        id: `${b.id}:washing`,
        bookingCode: b.booking_code,
        kind: 'washing',
        title: 'กำลังดูแลรถของคุณ',
        body: `คิว ${b.booking_code} กำลังล้าง${b.bay_number ? ` ที่ช่อง ${b.bay_number}` : ''}${b.assigned_staff ? ` โดย ${b.assigned_staff}` : ''}`,
        createdAt: ts,
        href,
      });
    } else if (b.status === 'pending') {
      items.push({
        id: `${b.id}:booked`,
        bookingCode: b.booking_code,
        kind: 'booked',
        title: 'ยืนยันคิวจองแล้ว',
        body: `คิว ${b.booking_code} วันที่ ${formatThaiDate(b.booking_date, 'short')} เวลา ${b.time_slot} น. (${b.service_name})`,
        createdAt: b.created_at,
        href,
      });
    }

    if (b.payment_status === 'paid') {
      items.push({
        id: `${b.id}:paid`,
        bookingCode: b.booking_code,
        kind: 'payment_paid',
        title: 'ยืนยันชำระเงินเรียบร้อย',
        body: `รับชำระยอด ฿${formatCurrency(b.total_price)} สำหรับคิว ${b.booking_code} แล้ว`,
        createdAt: b.paid_at || ts,
        href,
      });
    } else if (b.payment_status === 'rejected') {
      items.push({
        id: `${b.id}:rejected`,
        bookingCode: b.booking_code,
        kind: 'payment_rejected',
        title: 'สลิปไม่ผ่านการตรวจสอบ',
        body: `คิว ${b.booking_code} กรุณาตรวจสอบและแนบสลิปโอนเงินใหม่อีกครั้ง`,
        createdAt: ts,
        href,
      });
    }

    if (b.admin_note?.trim()) {
      items.push({
        id: `${b.id}:note:${b.admin_note.trim().slice(0, 24)}`,
        bookingCode: b.booking_code,
        kind: 'note',
        title: 'ข้อความใหม่จากทางร้าน',
        body: `“${b.admin_note.trim()}” (${b.booking_code})`,
        createdAt: ts,
        href,
      });
    }

    if (b.inspection_photos && b.inspection_photos.length > 0) {
      const latestPhoto = b.inspection_photos[b.inspection_photos.length - 1];
      items.push({
        id: `${b.id}:photo:${latestPhoto.id}`,
        bookingCode: b.booking_code,
        kind: 'photo',
        title:
          latestPhoto.stage === 'after'
            ? 'อัปโหลดรูปหลังล้างเสร็จแล้ว'
            : 'อัปโหลดรูปตรวจสภาพก่อนล้าง',
        body: `คิว ${b.booking_code} มีรูปตรวจสภาพรถ ${b.inspection_photos.length} รูป กดเพื่อดู`,
        createdAt: latestPhoto.created_at || ts,
        href,
      });
    }
  }

  return items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

function getKindMeta(kind: NotifKind) {
  switch (kind) {
    case 'completed':
      return { icon: CheckCircle2, bg: 'bg-emerald-500', ring: 'ring-emerald-100' };
    case 'washing':
      return { icon: Droplets, bg: 'bg-[#1D4ED8]', ring: 'ring-blue-100' };
    case 'payment_paid':
      return { icon: CreditCard, bg: 'bg-emerald-600', ring: 'ring-emerald-100' };
    case 'payment_rejected':
      return { icon: AlertTriangle, bg: 'bg-rose-500', ring: 'ring-rose-100' };
    case 'note':
      return { icon: MessageSquareText, bg: 'bg-violet-600', ring: 'ring-violet-100' };
    case 'photo':
      return { icon: Camera, bg: 'bg-amber-500', ring: 'ring-amber-100' };
    default:
      return { icon: Clock, bg: 'bg-slate-700', ring: 'ring-slate-100' };
  }
}

export function CustomerNotificationBell() {
  const router = useRouter();
  const { member } = useAuth();
  const { shop } = useShop();

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CustomerNotifItem[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [floatingToast, setFloatingToast] = useState<CustomerNotifItem | null>(null);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [trackedPhone, setTrackedPhone] = useState<string>('');

  const knownIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setReadIds(readReadIds());
    setPushEnabled(isWebNotificationEnabled());
  }, []);

  // Resolve tracked customer phone (logged-in member > latest saved vehicle)
  useEffect(() => {
    if (member?.phone) {
      setTrackedPhone(member.phone);
      return;
    }
    const saved = listSavedVehicles();
    if (saved.length > 0 && saved[0].phone) {
      setTrackedPhone(saved[0].phone);
    } else {
      setTrackedPhone('');
    }
  }, [member]);

  const showIgToast = useCallback((notif: CustomerNotifItem) => {
    setFloatingToast(notif);
    playNotificationChime(notif.kind === 'completed' || notif.kind === 'payment_rejected' ? 'alert' : 'soft');
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setFloatingToast(null);
    }, 6500);
  }, []);

  const syncNotifications = useCallback(
    async (phone: string, allowAlerts: boolean) => {
      if (!phone) {
        setItems([]);
        return;
      }
      try {
        const bookings = await findBookingsByPhoneOrCode({ phone });
        const derived = deriveNotificationsFromBookings(bookings);

        if (allowAlerts && initializedRef.current) {
          const newlyArrived = derived.filter((item) => !knownIdsRef.current.has(item.id));
          for (const item of newlyArrived.slice(0, 3)) {
            const lastAt = LAST_TOAST_EMITTED.get(item.id) ?? 0;
            if (Date.now() - lastAt < 4000) continue;
            LAST_TOAST_EMITTED.set(item.id, Date.now());
            showIgToast(item);
            void sendWebNotification({
              title: `${item.title} — ${shop.shop_name}`,
              body: item.body,
              tag: item.id,
              url: item.href,
              playSound: false, // already played chime via showIgToast
            });
          }
        }

        knownIdsRef.current = new Set(derived.map((d) => d.id));
        initializedRef.current = true;
        setItems(derived);

        // Also check upcoming appointment reminders
        if (bookings.some((b) => b.status === 'pending')) {
          void checkAndNotifyUpcomingBookings(bookings, shop.shop_name);
        }
      } catch {
        // silent background sync
      }
    },
    [shop.shop_name, showIgToast],
  );

  useEffect(() => {
    initializedRef.current = false;
    knownIdsRef.current = new Set();
    if (!trackedPhone) {
      setItems([]);
      return;
    }

    void syncNotifications(trackedPhone, false);
    const unsub = subscribeBookingsRealtime(() => {
      void syncNotifications(trackedPhone, true);
    });
    const timer = setInterval(() => {
      void syncNotifications(trackedPhone, true);
    }, 10000);

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncNotifications(trackedPhone, true);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      unsub();
      clearInterval(timer);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [trackedPhone, syncNotifications]);

  // Close popover when clicking outside
  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const unreadItems = useMemo(
    () => items.filter((item) => !readIds.has(item.id)),
    [items, readIds],
  );
  const readItems = useMemo(
    () => items.filter((item) => readIds.has(item.id)),
    [items, readIds],
  );
  const unreadCount = unreadItems.length;

  const markRead = (id: string) => {
    const next = new Set(readIds);
    next.add(id);
    setReadIds(next);
    saveReadIds(next);
  };

  const markAllRead = () => {
    const next = new Set(readIds);
    for (const item of items) next.add(item.id);
    setReadIds(next);
    saveReadIds(next);
  };

  const handleTogglePush = async () => {
    if (pushEnabled) {
      setWebNotificationEnabled(false);
      setPushEnabled(false);
      return;
    }
    const perm = getWebNotificationPermission();
    const res = perm === 'granted' ? 'granted' : await requestWebNotificationPermission();
    if (res === 'granted') {
      setWebNotificationEnabled(true);
      setPushEnabled(true);
      void sendWebNotification({
        title: `🔔 เปิดแจ้งเตือนแล้ว — ${shop.shop_name}`,
        body: 'เราจะแจ้งเตือนคุณทันทีเมื่อรถกำลังล้างหรือล้างเสร็จพร้อมรับครับ',
        tag: 'ig-bell-test',
        url: '/status/',
      });
    }
  };

  const handleItemClick = (item: CustomerNotifItem) => {
    markRead(item.id);
    setOpen(false);
    setFloatingToast(null);
    router.push(item.href);
  };

  return (
    <>
      {/* Instagram-style Floating Top Banner Toast */}
      <AnimatePresence>
        {floatingToast && (
          <motion.div
            initial={{ opacity: 0, y: -32, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -24, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="fixed left-1/2 top-4 z-[70] w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2"
          >
            <div className="flex items-start gap-3 rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-xl backdrop-blur-md">
              {(() => {
                const meta = getKindMeta(floatingToast.kind);
                const Icon = meta.icon;
                return (
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white ring-4 ${meta.bg} ${meta.ring}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                );
              })()}
              <button
                type="button"
                onClick={() => handleItemClick(floatingToast)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-bold text-[#0F172A]">
                    {floatingToast.title}
                  </p>
                  <span className="shrink-0 text-[11px] font-medium text-slate-400">
                    เมื่อสักครู่
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                  {floatingToast.body}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setFloatingToast(null)}
                aria-label="ปิดการแจ้งเตือน"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bell Button + Instagram-style Dropdown Feed */}
      <div ref={containerRef} data-tour-bell="true" className="relative">
        <motion.button
          type="button"
          whileHover={{ scale: 1.07 }}
          whileTap={{ scale: 0.9 }}
          transition={{ type: 'spring', stiffness: 500, damping: 20 }}
          onClick={() => setOpen((v) => !v)}
          aria-label="การแจ้งเตือนของฉัน"
          className={`relative flex h-9 w-9 items-center justify-center rounded-xl border transition-colors md:h-10 md:w-10 ${
            open
              ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
              : 'border-slate-200 bg-[#F8FAFC] text-[#0F172A] hover:border-slate-300'
          }`}
        >
          {unreadCount > 0 ? (
            <BellRing className="animate-bell-wiggle h-4 w-4 text-[#1D4ED8] md:h-[18px] md:w-[18px]" />
          ) : (
            <Bell className="h-4 w-4 md:h-[18px] md:w-[18px]" />
          )}

          {unreadCount > 0 && (
            <motion.span
              key={unreadCount}
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 560, damping: 18 }}
              className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow-xs ring-2 ring-white"
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </motion.span>
          )}
        </motion.button>

        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.93 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 440, damping: 24, mass: 0.72 }}
              className="fixed right-3 top-[68px] z-50 w-[calc(100vw-1.5rem)] max-w-sm origin-top-right overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl sm:absolute sm:right-0 sm:top-12 sm:w-96"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[#0F172A]">การแจ้งเตือน</h3>
                  {unreadCount > 0 && (
                    <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                      {unreadCount} ใหม่
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#1D4ED8] hover:underline"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>อ่านทั้งหมด</span>
                  </button>
                )}
              </div>

              {/* Browser Push Toggle Banner */}
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-[#F8FAFC] px-4 py-2.5">
                <span className="text-xs font-semibold text-slate-600">
                  {pushEnabled
                    ? '🔔 แจ้งเตือนเด้งบนเครื่องเปิดอยู่'
                    : 'เปิดแจ้งเตือนเด้งแม้พับหน้าจอ'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleTogglePush()}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    pushEnabled
                      ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                      : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                  }`}
                >
                  {pushEnabled ? 'เปิดอยู่' : 'เปิดแจ้งเตือน'}
                </button>
              </div>

              {/* Feed List */}
              <div className="max-h-[65vh] overflow-y-auto">
                {!trackedPhone ? (
                  <div className="px-5 py-8 text-center">
                    <Sparkles className="mx-auto h-8 w-8 text-blue-400" />
                    <p className="mt-2 text-sm font-bold text-[#0F172A]">
                      เข้าสู่ระบบเพื่อรับแจ้งเตือนแบบเรียลไทม์
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      แจ้งเตือนทันทีเมื่อรถกำลังล้าง ล้างเสร็จแล้ว หรือมีข้อความจากร้าน
                    </p>
                    <Link
                      href="/login"
                      onClick={() => setOpen(false)}
                      className="mt-4 inline-flex items-center justify-center rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E40AF]"
                    >
                      เข้าสู่ระบบ / สมัครสมาชิก
                    </Link>
                  </div>
                ) : items.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <Bell className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-semibold text-slate-600">
                      ยังไม่มีการแจ้งเตือนใหม่
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      เมื่อคุณจองคิวหรือสถานะรถอัปเดต จะเด้งแจ้งเตือนที่นี่ทันที
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {unreadItems.length > 0 && (
                      <div>
                        <p className="px-4 pb-1 pt-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          ใหม่
                        </p>
                        {unreadItems.map((item) => {
                          const meta = getKindMeta(item.kind);
                          const Icon = meta.icon;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleItemClick(item)}
                              className="flex w-full items-start gap-3 bg-blue-50/50 px-4 py-3 text-left transition hover:bg-blue-50"
                            >
                              <span
                                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white ring-4 ${meta.bg} ${meta.ring}`}
                              >
                                <Icon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-[#0F172A]">{item.title}</p>
                                <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                                  {item.body}
                                </p>
                                <p className="mt-1 text-[11px] font-semibold text-[#1D4ED8]">
                                  {formatRelativeThai(item.createdAt)}
                                </p>
                              </div>
                              <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-[#1D4ED8]" />
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {readItems.length > 0 && (
                      <div>
                        <p className="px-4 pb-1 pt-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          ก่อนหน้า
                        </p>
                        {readItems.map((item) => {
                          const meta = getKindMeta(item.kind);
                          const Icon = meta.icon;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleItemClick(item)}
                              className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50"
                            >
                              <span
                                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white opacity-85 ${meta.bg}`}
                              >
                                <Icon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-[#0F172A]">{item.title}</p>
                                <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                                  {item.body}
                                </p>
                                <p className="mt-1 text-[11px] text-slate-400">
                                  {formatRelativeThai(item.createdAt)}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
