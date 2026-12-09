'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Award,
  Ban,
  Banknote,
  Bell,
  BellRing,
  Calendar,
  CalendarClock,
  Camera,
  CarFront,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Droplets,
  Loader2,
  MapPin,
  MessageSquareText,
  Navigation,
  Phone,
  PhoneCall,
  QrCode,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  cancelBookingByCustomer,
  findBookingsByPhoneOrCode,
  getDailyAvailability,
  getLoyaltySummaryByPhone,
  listBookingReviews,
  rescheduleBooking,
  submitBookingPaymentSlip,
  submitBookingReview,
  subscribeBookingsRealtime,
} from '@/lib/client-store';
import {
  checkAndNotifyUpcomingBookings,
  getWebNotificationPermission,
  isIosSafariNotStandalone,
  isWebNotificationEnabled,
  requestWebNotificationPermission,
  sendWebNotification,
  setWebNotificationEnabled,
  subscribeWebPush,
  unsubscribeWebPush,
} from '@/lib/notifications';
import { lookupCustomerWashPasses } from '@/lib/ops-store';
import { verifyPaymentSlip } from '@/lib/slip-verify';
import { listSavedVehicles } from '@/lib/saved-vehicles';
import {
  canCustomerCancelBooking,
  formatCurrency,
  formatPhoneDisplay,
  formatThaiDate,
  getTodayBangkok,
  normalizePhone,
} from '@/lib/date-utils';
import { toTelHref } from '@/lib/shop-info';
import {
  BOOKING_STATUS_META,
  CAR_TYPE_LABELS,
  PAYMENT_STATUS_META,
  type Booking,
  type DailyAvailability,
  type LoyaltySummary,
  type SavedVehicle,
  type WashPass,
} from '@/types/booking';
import { useAuth } from '../AuthProvider';
import { BeforeAfterSlider } from '../BeforeAfterSlider';
import { PromptPayPanel } from '../booking/PromptPayPanel';
import {
  AnimatedCounter,
  LiveRadarDot,
  SILK_SPRING,
  SpecularSheen,
  TiltShineCard,
} from '../MotionPrimitives';
import { ReceiptPreviewModal } from '../ReceiptPreviewModal';
import { useShop } from '../ShopProvider';

const PROGRESS_STEPS = [
  { key: 'pending', label: 'รอรับบริการ', icon: Clock },
  { key: 'washing', label: 'กำลังล้าง', icon: Droplets },
  { key: 'completed', label: 'เสร็จพร้อมรับรถ', icon: CheckCircle2 },
] as const;

function getStepIndex(status: Booking['status']): number {
  if (status === 'pending') return 0;
  if (status === 'washing') return 1;
  if (status === 'completed') return 2;
  return -1;
}

export function StatusChecker() {
  const { shop } = useShop();
  const { member } = useAuth();
  const searchParams = useSearchParams();
  const initialPhone = searchParams.get('phone') ?? '';
  const initialCode = searchParams.get('code') ?? '';

  const [queryInput, setQueryInput] = useState(initialPhone || initialCode);
  const [activeQuery, setActiveQuery] = useState(initialPhone || initialCode);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loyalty, setLoyalty] = useState<LoyaltySummary | null>(null);
  const [washPasses, setWashPasses] = useState<WashPass[]>([]);
  const [savedVehicles, setSavedVehicles] = useState<SavedVehicle[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [liveUpdatedAt, setLiveUpdatedAt] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [payOpenId, setPayOpenId] = useState<string | null>(null);
  const [slipDrafts, setSlipDrafts] = useState<Record<string, string>>({});
  const [uploadingSlipId, setUploadingSlipId] = useState<string | null>(null);

  // Reschedule state
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>(getTodayBangkok());
  const [rescheduleSlot, setRescheduleSlot] = useState<string>('');
  const [rescheduleAvail, setRescheduleAvail] = useState<DailyAvailability | null>(null);
  const [loadingRescheduleSlots, setLoadingRescheduleSlots] = useState(false);
  const [savingReschedule, setSavingReschedule] = useState(false);

  // Browser notification state
  const [notifEnabled, setNotifEnabled] = useState(false);
  const prevSnapshotRef = useRef<
    Record<string, { status: Booking['status']; payment_status: string; admin_note: string }>
  >({});

  // Customer review state
  const [reviewedCodes, setReviewedCodes] = useState<Set<string>>(new Set());
  const [reviewRatingDrafts, setReviewRatingDrafts] = useState<Record<string, number>>({});
  const [reviewCommentDrafts, setReviewCommentDrafts] = useState<Record<string, string>>({});
  const [submittingReviewCode, setSubmittingReviewCode] = useState<string | null>(null);

  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receiptBooking, setReceiptBooking] = useState<Booking | null>(null);

  useEffect(() => {
    setNotifEnabled(isWebNotificationEnabled());
    void listBookingReviews({ includeHidden: true })
      .then((list) => {
        setReviewedCodes(new Set(list.map((r) => r.booking_code)));
      })
      .catch(() => { });
  }, []);

  const handleToggleBrowserNotif = async () => {
    if (isIosSafariNotStandalone()) {
      setErrorMsg(
        'บน iPhone: กรุณากดปุ่ม แชร์ (Share ⬆️) → "เพิ่มไปยังหน้าจอโฮม" แล้วเปิดจากไอคอนแอปก่อนกดเปิดแจ้งเตือน เพื่อให้เด้งเตือนตอนปิดหน้าเว็บได้ครับ',
      );
      return;
    }
    const perm = getWebNotificationPermission();
    if (perm === 'unsupported') {
      setErrorMsg('เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือนผ่านเว็บ');
      return;
    }
    if (notifEnabled) {
      setWebNotificationEnabled(false);
      setNotifEnabled(false);
      void unsubscribeWebPush();
      setNoticeMsg('ปิดการแจ้งเตือนผ่านเว็บชั่วคราวแล้ว');
      return;
    }
    if (perm === 'denied') {
      setErrorMsg('คุณปิดสิทธิ์การแจ้งเตือนไว้ กรุณาเปิดอนุญาตการแจ้งเตือนในตั้งค่าเบราว์เซอร์');
      return;
    }
    const nextPerm = perm === 'granted' ? 'granted' : await requestWebNotificationPermission();
    if (nextPerm === 'granted') {
      setWebNotificationEnabled(true);
      setNotifEnabled(true);
      const firstBooking = bookings[0];
      const pushRes = await subscribeWebPush({
        publicKey: shop.web_push_public_key,
        role: 'customer',
        customerPhone: firstBooking?.customer_phone || member?.phone || activeQuery,
        bookingCode: firstBooking?.booking_code || '',
      });
      setNoticeMsg(
        pushRes.subscribed
          ? 'เปิดแจ้งเตือนสำเร็จ! ระบบจะเด้งแจ้งเตือนฟรีทันทีเมื่อรถล้างเสร็จ แม้คุณจะปิดหน้าเว็บไปแล้วครับ'
          : 'เปิดแจ้งเตือนผ่านเว็บสำเร็จ! เว็บจะเด้งแจ้งเตือนเมื่อถึงเวลานัด, กำลังล้าง, หรือล้างเสร็จครับ',
      );
      void sendWebNotification({
        title: `🔔 เปิดแจ้งเตือนสำเร็จ — ${shop.shop_name}`,
        body: 'ระบบจะแจ้งเตือนคุณผ่านเว็บทันทีเมื่อสถานะรถเปลี่ยนแปลงหรือใกล้ถึงเวลานัด',
        tag: 'customer-notify-test',
        url: '/status/',
      });
    } else {
      setErrorMsg('ยังไม่ได้รับอนุญาตให้แจ้งเตือน');
    }
  };

  const notifyStatusTransition = useCallback(
    async (booking: Booking, reason: 'status' | 'payment' | 'note') => {
      if (!notifEnabled) return;

      let title = `อัปเดตคิว ${booking.booking_code}`;
      let body = `${booking.service_name} — ${shop.shop_name}`;
      let tone: 'soft' | 'alert' = 'soft';

      if (reason === 'status') {
        title =
          booking.status === 'completed'
            ? `✅ รถเสร็จพร้อมรับแล้ว! (${booking.booking_code})`
            : `🚿 กำลังดูแลรถของคุณ (${booking.booking_code})`;
        body = `${booking.service_name}${booking.bay_number ? ` • ช่อง ${booking.bay_number}` : ''} — ${shop.shop_name}`;
        tone = booking.status === 'completed' ? 'alert' : 'soft';
      } else if (reason === 'payment') {
        title =
          booking.payment_status === 'paid'
            ? `💳 ยืนยันรับชำระเงินแล้ว (${booking.booking_code})`
            : `⚠️ สลิปไม่ผ่านการตรวจสอบ (${booking.booking_code})`;
        body =
          booking.payment_status === 'paid'
            ? `ทางร้านยืนยันยอดชำระ ฿${formatCurrency(booking.total_price)} เรียบร้อยแล้ว`
            : 'กรุณาตรวจสอบและแนบสลิปโอนเงินใหม่อีกครั้ง';
        tone = 'alert';
      } else if (reason === 'note' && booking.admin_note) {
        title = `💬 ข้อความจากร้าน (${booking.booking_code})`;
        body = booking.admin_note;
      }

      await sendWebNotification({
        title,
        body,
        tag: `booking-${booking.id}-${reason}-${booking.status}-${booking.payment_status ?? 'unpaid'}`,
        url: `/status/?code=${encodeURIComponent(booking.booking_code)}`,
        tone,
      });
    },
    [notifEnabled, shop.shop_name],
  );

  useEffect(() => {
    setSavedVehicles(listSavedVehicles());
  }, []);

  const runSearch = useCallback(async (rawValue: string, silent = false) => {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      setErrorMsg('กรุณากรอกเบอร์โทรศัพท์หรือรหัสคิวของคุณ');
      return;
    }

    if (!silent) {
      setLoading(true);
      setNoticeMsg(null);
    }
    setErrorMsg(null);

    try {
      const isCode = trimmed.toUpperCase().startsWith('CC-');
      const phoneLookup = isCode ? undefined : normalizePhone(trimmed) || trimmed;

      const results = await findBookingsByPhoneOrCode(
        isCode ? { code: trimmed.toUpperCase() } : { phone: phoneLookup },
      );

      if (silent && Object.keys(prevSnapshotRef.current).length > 0) {
        for (const item of results) {
          const prev = prevSnapshotRef.current[item.id];
          if (!prev) continue;
          if (prev.status !== item.status && (item.status === 'washing' || item.status === 'completed')) {
            void notifyStatusTransition(item, 'status');
          } else if (
            prev.payment_status !== (item.payment_status ?? 'unpaid') &&
            (item.payment_status === 'paid' || item.payment_status === 'rejected')
          ) {
            void notifyStatusTransition(item, 'payment');
          } else if (prev.admin_note !== (item.admin_note ?? '') && item.admin_note) {
            void notifyStatusTransition(item, 'note');
          }
        }
      }
      const nextMap: Record<
        string,
        { status: Booking['status']; payment_status: string; admin_note: string }
      > = {};
      for (const item of results) {
        nextMap[item.id] = {
          status: item.status,
          payment_status: item.payment_status ?? 'unpaid',
          admin_note: item.admin_note ?? '',
        };
      }
      prevSnapshotRef.current = nextMap;

      setBookings(results);
      setActiveQuery(trimmed);
      setSearched(true);
      if (!silent && isWebNotificationEnabled() && results.length > 0 && shop.web_push_public_key) {
        void subscribeWebPush({
          publicKey: shop.web_push_public_key,
          role: 'customer',
          customerPhone: results[0].customer_phone,
          bookingCode: results[0].booking_code,
        });
      }
      setLiveUpdatedAt(
        new Date().toLocaleTimeString('th-TH', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }),
      );

      const resolvedPhone = phoneLookup || results[0]?.customer_phone;
      if (resolvedPhone) {
        const [loyaltyData, passList] = await Promise.all([
          getLoyaltySummaryByPhone(resolvedPhone),
          lookupCustomerWashPasses(resolvedPhone).catch(() => [] as WashPass[]),
        ]);
        setLoyalty(loyaltyData);
        setWashPasses(passList);
      } else {
        setLoyalty(null);
        setWashPasses([]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการค้นหา');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [notifyStatusTransition]);

  useEffect(() => {
    if (initialPhone || initialCode) {
      void runSearch(initialPhone || initialCode);
    } else if (member && !searched) {
      setQueryInput(member.phone);
      void runSearch(member.phone);
    }
  }, [initialPhone, initialCode, member, searched, runSearch]);

  useEffect(() => {
    if (!searched || !activeQuery.trim()) return;

    const unsubscribe = subscribeBookingsRealtime(() => {
      void runSearch(activeQuery, true);
    });

    const hasActive = bookings.some((b) => b.status === 'pending' || b.status === 'washing');
    if (hasActive && notifEnabled) {
      void checkAndNotifyUpcomingBookings(bookings, shop.shop_name);
    }
    const timer = hasActive
      ? setInterval(() => {
        void runSearch(activeQuery, true);
        if (notifEnabled) {
          void checkAndNotifyUpcomingBookings(bookings, shop.shop_name);
        }
      }, 25000)
      : null;

    return () => {
      unsubscribe();
      if (timer) clearInterval(timer);
    };
  }, [searched, activeQuery, bookings, runSearch, notifEnabled, shop.shop_name]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(queryInput);
  };

  const handleSelfCancel = async (booking: Booking) => {
    setCancellingId(booking.id);
    setConfirmCancelId(null);
    setErrorMsg(null);
    setNoticeMsg(null);

    try {
      await cancelBookingByCustomer(booking.id, booking.customer_phone);
      setNoticeMsg(`ยกเลิกคิว ${booking.booking_code} เรียบร้อยแล้ว`);
      await runSearch(queryInput, true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ยกเลิกคิวไม่สำเร็จ');
    } finally {
      setCancellingId(null);
    }
  };

  const handleSubmitSlip = async (booking: Booking) => {
    const slip = slipDrafts[booking.id];
    if (!slip) {
      setErrorMsg('กรุณาเลือกรูปสลิปโอนเงินก่อนกดส่ง');
      return;
    }
    setUploadingSlipId(booking.id);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const verification = await verifyPaymentSlip({
        slipSource: slip,
        expectedAmount: booking.total_price,
        bookingCode: booking.booking_code,
      });
      await submitBookingPaymentSlip(booking.id, slip, {
        bookingCode: booking.booking_code,
        customerPhone: booking.customer_phone,
        verification,
      });
      setPayOpenId(null);
      setNoticeMsg(`ส่งสลิปโอนเงินสำหรับคิว ${booking.booking_code} เรียบร้อยแล้ว รอทางร้านตรวจสอบครับ`);
      await runSearch(activeQuery || queryInput, true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ส่งสลิปไม่สำเร็จ');
    } finally {
      setUploadingSlipId(null);
    }
  };

  const handleSubmitReview = async (booking: Booking) => {
    const rating = reviewRatingDrafts[booking.booking_code] ?? 5;
    const comment = reviewCommentDrafts[booking.booking_code] ?? '';
    setSubmittingReviewCode(booking.booking_code);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await submitBookingReview({ booking, rating, comment });
      setReviewedCodes((prev) => new Set(prev).add(booking.booking_code));
      setNoticeMsg('ขอบคุณสำหรับรีวิวและคะแนนครับ! ความเห็นของคุณช่วยให้เราบริการได้ดียิ่งขึ้น');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ส่งรีวิวไม่สำเร็จ');
    } finally {
      setSubmittingReviewCode(null);
    }
  };

  const loadRescheduleAvailability = useCallback(async (dateStr: string, durationMins: number) => {
    setLoadingRescheduleSlots(true);
    try {
      const avail = await getDailyAvailability(dateStr, durationMins);
      setRescheduleAvail(avail);
    } catch {
      setRescheduleAvail(null);
    } finally {
      setLoadingRescheduleSlots(false);
    }
  }, []);

  const handleOpenReschedule = (booking: Booking) => {
    if (rescheduleId === booking.id) {
      setRescheduleId(null);
      return;
    }
    setRescheduleId(booking.id);
    setRescheduleDate(booking.booking_date);
    setRescheduleSlot(booking.time_slot);
    void loadRescheduleAvailability(booking.booking_date, booking.duration_minutes);
  };

  const handleConfirmReschedule = async (booking: Booking) => {
    if (!rescheduleDate || !rescheduleSlot) {
      setErrorMsg('กรุณาเลือกวันและเวลาใหม่');
      return;
    }
    setSavingReschedule(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await rescheduleBooking({
        bookingId: booking.id,
        bookingCode: booking.booking_code,
        customerPhone: booking.customer_phone,
        newDate: rescheduleDate,
        newTimeSlot: rescheduleSlot,
        actor: `${booking.customer_name} (${booking.customer_phone})`,
      });
      setRescheduleId(null);
      setNoticeMsg(`เลื่อนคิว ${booking.booking_code} เป็น ${formatThaiDate(rescheduleDate, 'short')} เวลา ${rescheduleSlot} น. เรียบร้อยแล้ว`);
      await runSearch(activeQuery || queryInput, true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เลื่อนคิวไม่สำเร็จ');
    } finally {
      setSavingReschedule(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          เช็กสถานะคิวล้างรถ
        </h1>
        <p className="mt-1.5 text-base text-slate-600">
          กรอกเบอร์โทรศัพท์ที่ใช้จอง (หรือรหัสคิว เช่น CC-8824) เพื่อดูสถานะรถและประวัติบริการแบบ Real-time
        </p>
      </div>

      {/* Search Box */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
      >
        <label htmlFor="statusQuery" className="mb-2 block text-sm font-semibold text-[#0F172A]">
          เบอร์โทรศัพท์ หรือ รหัสคิว
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              id="statusQuery"
              type="text"
              inputMode="tel"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="เช่น 0812345678"
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-4 text-base tabular-nums text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Search className="h-5 w-5" />
            )}
            <span>ตรวจสอบสถานะ</span>
          </button>
        </div>

        {savedVehicles.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="font-semibold text-slate-500">รถของคุณในเครื่องนี้:</span>
            {savedVehicles.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  setQueryInput(v.phone);
                  void runSearch(v.phone);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-[#EFF6FF] px-2.5 py-1 font-semibold text-[#1D4ED8] hover:bg-blue-100 tabular-nums"
              >
                <CarFront className="h-3.5 w-3.5" />
                <span>{v.license_plate || v.car_model || v.nickname}</span>
                <span className="text-blue-600/80">({formatPhoneDisplay(v.phone)})</span>
              </button>
            ))}
          </div>
        )}
      </form>

      {noticeMsg && (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm font-medium text-rose-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Digital Loyalty Stamp Card (disabled per shop policy) */}
      {searched && loyalty && shop.loyalty_enabled && Boolean(0) && (
        <section className="mt-6 rounded-2xl border border-blue-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                <Award className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  บัตรสะสมแต้มออนไลน์ ({formatPhoneDisplay(loyalty.phone)})
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  รับบริการครบ {loyalty.target} ครั้ง ฟรี 1 ครั้ง (สะสมทั้งหมดแล้ว{' '}
                  {loyalty.completedCount} ครั้ง)
                </p>
              </div>
            </div>

            {loyalty.availableFreeWashes > 0 && (
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 tabular-nums">
                พร้อมแลกล้างฟรี {loyalty.availableFreeWashes} สิทธิ์!
              </span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10">
            {Array.from({ length: loyalty.target }, (_, idx) => {
              const filled = idx < loyalty.currentStamps;
              return (
                <motion.div
                  key={idx}
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: idx * 0.03 }}
                  className={`flex h-10 items-center justify-center rounded-xl border text-xs font-bold tabular-nums ${filled
                    ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                    : 'border-dashed border-slate-300 bg-[#F8FAFC] text-slate-400'
                    }`}
                >
                  {filled ? <Check className="h-4 w-4" /> : idx + 1}
                </motion.div>
              );
            })}
          </div>

          <p className="mt-3 text-xs font-medium text-slate-600 tabular-nums">
            รอบปัจจุบันสะสมแล้ว {loyalty.currentStamps} / {loyalty.target} แต้ม (อีก{' '}
            {loyalty.remainingForFree} ครั้งรับสิทธิ์ฟรี)
          </p>
        </section>
      )}

      {/* Active Wash Pass Cards (if customer holds prepaid wash packages) */}
      {washPasses.length > 0 && (
        <section className="mt-4 space-y-3">
          {washPasses.map((pass) => {
            const remaining = Math.max(0, pass.total_credits - pass.used_credits);
            const ratio = Math.min(1, Math.max(0, remaining / Math.max(1, pass.total_credits)));
            return (
              <TiltShineCard
                key={pass.id}
                className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#172554] to-[#1D4ED8] p-5 text-white shadow-md"
              >
                <SpecularSheen />
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                      <Sparkles className="h-3 w-3" /> บัตรแพ็กเกจเหมาของคุณ
                    </span>
                    <h3 className="mt-1.5 text-base font-bold">{pass.package_name}</h3>
                    {pass.license_plate && (
                      <p className="mt-0.5 text-xs text-blue-200">ทะเบียน: {pass.license_plate}</p>
                    )}
                  </div>
                  <div className="rounded-2xl bg-white/10 px-4 py-2 text-right backdrop-blur-xs">
                    <p className="text-[11px] text-blue-200">คงเหลือ</p>
                    <p className="text-2xl font-extrabold tabular-nums">
                      <AnimatedCounter value={remaining} />{' '}
                      <span className="text-sm font-semibold text-blue-200">
                        / {pass.total_credits} ครั้ง
                      </span>
                    </p>
                  </div>
                </div>
                <div className="relative z-10 mt-3 h-2 overflow-hidden rounded-full bg-white/15">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: ratio }}
                    transition={SILK_SPRING}
                    style={{ transformOrigin: 'left center' }}
                    className="h-full w-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-400"
                  />
                </div>
              </TiltShineCard>
            );
          })}
        </section>
      )}

      {/* Results */}
      {searched && !loading && bookings.length === 0 && (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-base font-bold text-[#0F172A]">ไม่พบรายการจองคิว</p>
          <p className="mt-1 text-sm text-slate-500">
            กรุณาตรวจสอบเบอร์โทรศัพท์หรือรหัสคิวอีกครั้ง หรือจองคิวใหม่ได้เลย
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#1D4ED8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
          >
            จองคิวล้างรถ
          </Link>
        </div>
      )}

      {bookings.length > 0 && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-slate-600">
                พบรายการจอง {bookings.length} รายการ
              </p>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                <LiveRadarDot colorClass="bg-emerald-500" />
                <span>อัปเดตสด (Real-time){liveUpdatedAt ? ` • ${liveUpdatedAt}` : ''}</span>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleToggleBrowserNotif()}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-bold transition-colors ${notifEnabled
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-blue-200 bg-blue-50 text-[#1D4ED8] hover:bg-blue-100'
                  }`}
              >
                <Bell className="h-3.5 w-3.5" />
                <span>{notifEnabled ? 'แจ้งเตือนเมื่อรถเสร็จ: เปิดอยู่' : 'เปิดแจ้งเตือนเมื่อรถเสร็จ'}</span>
              </button>
              <button
                type="button"
                onClick={() => void runSearch(activeQuery || queryInput)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                รีเฟรชสถานะ
              </button>
            </div>
          </div>

          {bookings.map((booking) => {
            const meta = BOOKING_STATUS_META[booking.status];
            const currentStep = getStepIndex(booking.status);
            const canCancel =
              booking.status === 'pending' &&
              canCustomerCancelBooking(booking.booking_date, booking.time_slot);
            const isConfirming = confirmCancelId === booking.id;
            const isCancelling = cancellingId === booking.id;

            return (
              <motion.article
                key={booking.id}
                initial={{ opacity: 0, y: 14, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={SILK_SPRING}
                className="contain-card rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold text-slate-500 tabular-nums">
                      รหัสคิว: {booking.booking_code}
                    </span>
                    <h2 className="mt-0.5 text-lg font-bold text-[#0F172A]">
                      {booking.service_name}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {booking.bay_number && booking.status !== 'cancelled' && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#0F172A] px-3 py-1.5 text-xs font-bold text-white tabular-nums">
                        <Wrench className="h-3.5 w-3.5 text-blue-300" />
                        <span>ช่องบริการที่ {booking.bay_number}</span>
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold ${meta.badgeClass}`}
                    >
                      <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                      {meta.label}
                    </span>
                  </div>
                </div>

                {booking.status === 'cancelled' ? (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
                    <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
                    <span>{meta.description}</span>
                  </div>
                ) : (
                  <div className="mt-5 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-4">
                    <div className="relative grid grid-cols-3 gap-2">
                      {/* Animated Progress Track (pure GPU scaleX + flowing water shimmer while washing) */}
                      <div className="pointer-events-none absolute left-[16%] right-[16%] top-5 h-1.5 overflow-hidden rounded-full bg-slate-200">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{
                            scaleX: currentStep <= 0 ? 0 : currentStep === 1 ? 0.5 : 1,
                          }}
                          transition={{ type: 'spring', stiffness: 300, damping: 28, mass: 0.7 }}
                          style={{ transformOrigin: 'left center' }}
                          className={`h-full w-full rounded-full ${currentStep === 2
                            ? 'bg-emerald-600'
                            : currentStep === 1
                              ? 'animate-water-flow bg-gradient-to-r from-[#1D4ED8] via-[#60A5FA] to-[#1D4ED8]'
                              : 'bg-[#1D4ED8]'
                            }`}
                        />
                      </div>

                      {PROGRESS_STEPS.map((st, idx) => {
                        const Icon = st.icon;
                        const reached = idx <= currentStep;
                        const isActive = idx === currentStep;
                        return (
                          <div key={st.key} className="relative z-10 flex flex-col items-center text-center">
                            <motion.div
                              animate={isActive ? { scale: [1, 1.06, 1] } : { scale: 1 }}
                              transition={
                                isActive ? { duration: 2, repeat: Infinity, ease: 'easeInOut' } : {}
                              }
                              className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${isActive
                                ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white shadow-sm ring-4 ring-blue-100'
                                : reached
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-200 bg-white text-slate-400'
                                }`}
                            >
                              <Icon className="h-5 w-5" />
                            </motion.div>
                            <span
                              className={`mt-2 text-xs font-semibold sm:text-sm ${reached ? 'text-[#0F172A]' : 'text-slate-400'
                                }`}
                            >
                              {st.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <p className="mt-3 border-t border-slate-200/70 pt-3 text-center text-xs font-medium text-slate-600">
                      {meta.description}
                    </p>
                  </div>
                )}

                <dl className="mt-4 grid grid-cols-1 gap-2.5 text-sm sm:grid-cols-2">
                  <div className="flex items-center gap-2 text-slate-600">
                    <Calendar className="h-4 w-4 text-slate-400" />
                    <span>{formatThaiDate(booking.booking_date, 'short')}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600 tabular-nums">
                    <Clock className="h-4 w-4 text-slate-400" />
                    <span>
                      เวลา {booking.time_slot} น. (~{booking.duration_minutes} นาที)
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600">
                    <CarFront className="h-4 w-4 text-slate-400" />
                    <span>
                      {CAR_TYPE_LABELS[booking.car_type]}
                      {booking.car_model ? ` • ${booking.car_model}` : ''}
                      {booking.license_plate ? ` • ${booking.license_plate}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-semibold text-[#1D4ED8] tabular-nums">
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {booking.customer_name} ({formatPhoneDisplay(booking.customer_phone)}) • ฿
                      {formatCurrency(booking.total_price)}
                      {booking.discount_amount && booking.discount_amount > 0
                        ? ` (ลด ฿${formatCurrency(booking.discount_amount)})`
                        : ''}
                    </span>
                  </div>
                </dl>

                {booking.assigned_staff?.trim() && (
                  <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                    <Wrench className="h-3.5 w-3.5 text-[#1D4ED8]" />
                    <span>ช่างผู้ดูแล: {booking.assigned_staff}</span>
                  </p>
                )}

                {booking.admin_note?.trim() && (
                  <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-blue-200 bg-[#EFF6FF] px-3.5 py-3 text-sm text-[#0F172A]">
                    <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                    <div>
                      <p className="text-xs font-bold text-[#1D4ED8]">ข้อความแจ้งจากทางร้าน</p>
                      <p className="mt-0.5 font-medium text-[#0F172A]">{booking.admin_note}</p>
                    </div>
                  </div>
                )}

                {booking.customer_note?.trim() && (
                  <p className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>หมายเหตุจากคุณ: {booking.customer_note}</span>
                  </p>
                )}

                {/* Payment Status & Online PromptPay Slip Drawer */}
                {booking.status !== 'cancelled' && (
                  <div className="mt-4 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 font-bold text-[#0F172A]">
                          {booking.payment_method === 'promptpay' ? (
                            <QrCode className="h-3.5 w-3.5 text-[#1D4ED8]" />
                          ) : (
                            <Banknote className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                          {booking.payment_method === 'promptpay' ? 'PromptPay QR' : 'เงินสดหน้าร้าน'}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${PAYMENT_STATUS_META[booking.payment_status ?? 'unpaid'].badgeClass
                            }`}
                        >
                          {PAYMENT_STATUS_META[booking.payment_status ?? 'unpaid'].label}
                        </span>
                      </div>

                      {shop.promptpay_enabled &&
                        shop.promptpay_id &&
                        booking.payment_status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() =>
                              setPayOpenId((prev) => (prev === booking.id ? null : booking.id))
                            }
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1E40AF]"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            <span>
                              {payOpenId === booking.id
                                ? 'ซ่อน QR'
                                : booking.payment_status === 'slip_uploaded'
                                  ? 'ดู QR / แนบสลิปใหม่'
                                  : 'สแกนจ่าย PromptPay'}
                            </span>
                          </button>
                        )}
                    </div>

                    {payOpenId === booking.id && shop.promptpay_id && (
                      <div className="mt-3 space-y-3">
                        <PromptPayPanel
                          compact
                          promptpayId={shop.promptpay_id}
                          promptpayName={shop.promptpay_name || shop.shop_name}
                          amount={booking.total_price}
                          slipDataUrl={slipDrafts[booking.id] ?? booking.payment_slip_data ?? ''}
                          onSlipChange={(next) =>
                            setSlipDrafts((prev) => ({ ...prev, [booking.id]: next }))
                          }
                          onError={(msg) => setErrorMsg(msg)}
                        />
                        {slipDrafts[booking.id] && (
                          <button
                            type="button"
                            disabled={uploadingSlipId === booking.id}
                            onClick={() => void handleSubmitSlip(booking)}
                            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                          >
                            {uploadingSlipId === booking.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-4 w-4" />
                            )}
                            <span>ยืนยันส่งสลิปโอนเงินให้ร้านตรวจ</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {(canCancel || booking.payment_status === 'paid' || booking.status === 'completed') && (
                  <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {booking.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => setReceiptBooking(booking)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-blue-200 bg-[#EFF6FF] px-3.5 py-1.5 text-xs font-bold text-[#1D4ED8] hover:bg-blue-100"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>
                            {booking.payment_status === 'paid'
                              ? 'ดู / บันทึกรูปภาพใบเสร็จ'
                              : 'ดูใบยืนยันการจอง / ใบรับรถ'}
                          </span>
                        </button>
                      )}

                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => handleOpenReschedule(booking)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50"
                        >
                          <CalendarClock className="h-3.5 w-3.5 text-[#1D4ED8]" />
                          <span>{rescheduleId === booking.id ? 'ปิดหน้าต่างเลื่อนคิว' : 'เลื่อนวัน / เวลา'}</span>
                        </button>
                      )}

                      {canCancel && !isConfirming && (
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(booking.id)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          <span>ยกเลิกคิวนี้ (ล่วงหน้า 2 ชม.)</span>
                        </button>
                      )}
                    </div>

                    {canCancel && isConfirming && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-rose-700">
                          ยืนยันยกเลิกคิวนี้หรือไม่?
                        </span>
                        <button
                          type="button"
                          disabled={isCancelling}
                          onClick={() => void handleSelfCancel(booking)}
                          className="min-h-[38px] rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                        >
                          {isCancelling ? 'กำลังยกเลิก...' : 'ยืนยันยกเลิก'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="min-h-[38px] rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"
                        >
                          ไม่ยกเลิก
                        </button>
                      </div>
                    )}

                    {rescheduleId === booking.id && (
                      <div className="rounded-2xl border border-blue-200 bg-[#EFF6FF]/60 p-4 space-y-3">
                        <p className="text-sm font-bold text-[#0F172A]">เลือกวันและเวลาใหม่</p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-600">วันที่ใหม่</label>
                            <input
                              type="date"
                              min={getTodayBangkok()}
                              value={rescheduleDate}
                              onChange={(e) => {
                                const nextDate = e.target.value;
                                setRescheduleDate(nextDate);
                                setRescheduleSlot('');
                                void loadRescheduleAvailability(nextDate, booking.duration_minutes);
                              }}
                              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-600">รอบเวลาที่ว่าง</label>
                            {loadingRescheduleSlots ? (
                              <div className="flex min-h-[44px] items-center gap-2 text-xs text-slate-500">
                                <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" />
                                กำลังโหลดรอบว่าง...
                              </div>
                            ) : rescheduleAvail?.isClosed ? (
                              <p className="text-xs font-semibold text-rose-600">
                                วันที่เลือกปิดให้บริการ ({rescheduleAvail.closedReason})
                              </p>
                            ) : (
                              <select
                                value={rescheduleSlot}
                                onChange={(e) => setRescheduleSlot(e.target.value)}
                                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                              >
                                <option value="">-- เลือกรอบเวลา --</option>
                                {(rescheduleAvail?.slots ?? [])
                                  .filter((s) => s.status === 'available')
                                  .map((s) => (
                                    <option key={s.time} value={s.time}>
                                      {s.time} น. (ว่าง {s.remaining} ช่อง)
                                    </option>
                                  ))}
                              </select>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={savingReschedule || !rescheduleSlot}
                          onClick={() => void handleConfirmReschedule(booking)}
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-bold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                        >
                          {savingReschedule ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                          <span>ยืนยันเลื่อนคิว</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* On-site Extra Items breakdown */}
                {booking.extra_items && booking.extra_items.length > 0 && (
                  <div className="mt-4 rounded-2xl border border-blue-200/80 bg-[#EFF6FF]/60 p-3.5">
                    <p className="text-xs font-bold text-[#0F172A]">
                      รายการเสริม / อะไหล่เพิ่มเติมหน้างาน
                    </p>
                    <div className="mt-2 space-y-1">
                      {booking.extra_items.map((ex) => (
                        <div key={ex.id} className="flex items-center justify-between text-xs">
                          <span className="text-slate-700">+ {ex.name}</span>
                          <span className="font-bold text-[#1D4ED8] tabular-nums">
                            ฿{formatCurrency(ex.price)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Vehicle Inspection Photos (Before / After + Interactive 120fps Swipe Slider!) */}
                {booking.inspection_photos && booking.inspection_photos.length > 0 && (() => {
                  const firstBefore = booking.inspection_photos.find((p) => p.stage === 'before');
                  const firstAfter = booking.inspection_photos.find((p) => p.stage === 'after');
                  return (
                    <div className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                      <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                        <Camera className="h-3.5 w-3.5 text-[#1D4ED8]" />
                        รูปตรวจสภาพรถ ก่อน-หลังรับบริการ ({booking.inspection_photos.length})
                      </p>

                      {firstBefore && firstAfter && (
                        <BeforeAfterSlider
                          beforeUrl={firstBefore.url}
                          afterUrl={firstAfter.url}
                          alt={`เทียบก่อน-หลังล้าง ${booking.license_plate || booking.car_model || 'รถของคุณ'}`}
                          className="aspect-[16/10]"
                        />
                      )}

                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {booking.inspection_photos.map((photo) => (
                          <a
                            key={photo.id}
                            href={photo.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={photo.url}
                              alt={photo.note || photo.stage}
                              className="h-28 w-full object-cover transition group-hover:scale-105"
                            />
                            <span
                              className={`absolute left-1.5 top-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white ${photo.stage === 'before' ? 'bg-amber-600' : 'bg-emerald-600'
                                }`}
                            >
                              {photo.stage === 'before' ? 'ก่อนล้าง' : 'หลังล้าง'}
                            </span>
                            {photo.note && (
                              <p className="truncate px-2 py-1 text-[11px] text-slate-600">
                                {photo.note}
                              </p>
                            )}
                          </a>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Customer Review Form for Completed Bookings */}
                {booking.status === 'completed' && (
                  <div className="mt-4 overflow-hidden rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/80 via-white to-orange-50/50 p-4 shadow-xs">
                    {reviewedCodes.has(booking.booking_code) ? (
                      <motion.div
                        initial={{ scale: 0.95, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="space-y-2.5"
                      >
                        <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                          <span>ขอบคุณสำหรับรีวิวและคะแนนครับ! ความเห็นของคุณขึ้นแสดงหน้าแรกเรียบร้อยแล้ว</span>
                        </div>
                        {shop.google_maps_url && (
                          <a
                            href={shop.google_maps_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 text-xs font-bold text-[#1D4ED8] shadow-2xs hover:bg-blue-50"
                          >
                            <MapPin className="h-4 w-4 text-rose-500" />
                            <span>ช่วยกดให้ 5 ดาวร้านบน Google Maps ด้วยนะครับ ⭐</span>
                          </a>
                        )}
                      </motion.div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex flex-col items-center text-center">
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                            <Sparkles className="h-3 w-3" />
                            รีวิวบริการครั้งนี้
                          </span>
                          <p className="mt-1.5 text-base font-bold text-[#0F172A]">
                            รถสะอาดถูกใจแค่ไหนครับ?
                          </p>

                          <div className="mt-2 flex items-center gap-1.5">
                            {[1, 2, 3, 4, 5].map((star) => {
                              const current = reviewRatingDrafts[booking.booking_code] ?? 5;
                              return (
                                <motion.button
                                  key={star}
                                  type="button"
                                  whileHover={{ scale: 1.18 }}
                                  whileTap={{ scale: 0.88 }}
                                  onClick={() =>
                                    setReviewRatingDrafts((prev) => ({
                                      ...prev,
                                      [booking.booking_code]: star,
                                    }))
                                  }
                                  className="p-1"
                                  aria-label={`ให้ ${star} ดาว`}
                                >
                                  <Star
                                    className={`h-8 w-8 transition-colors ${
                                      star <= current
                                        ? 'fill-amber-400 text-amber-400 drop-shadow-[0_2px_6px_rgba(251,191,36,0.5)]'
                                        : 'text-slate-300'
                                    }`}
                                  />
                                </motion.button>
                              );
                            })}
                          </div>

                          <p className="mt-1 text-xs font-bold text-amber-700">
                            {(() => {
                              const r = reviewRatingDrafts[booking.booking_code] ?? 5;
                              if (r === 5) return 'ประทับใจมาก! ยอดเยี่ยมเลย ✨';
                              if (r === 4) return 'ดีมากครับ สะอาดเรียบร้อย 👍';
                              if (r === 3) return 'ดีครับ พอใจกับบริการ';
                              if (r === 2) return 'พอใช้ มีจุดให้ปรับปรุง';
                              return 'ควรปรับปรุงเพิ่มเติม';
                            })()}
                          </p>
                        </div>

                        {/* 1-Tap Quick Praise Chips */}
                        <div className="flex flex-wrap justify-center gap-1.5">
                          {[
                            'ล้างสะอาดมาก',
                            'เคลือบสีเงาฉ่ำ',
                            'ตรงเวลา ไม่รอนาน',
                            'ช่างบริการดี',
                            'คุ้มราคา',
                          ].map((tag) => {
                            const currentText = reviewCommentDrafts[booking.booking_code] ?? '';
                            const active = currentText.includes(tag);
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() =>
                                  setReviewCommentDrafts((prev) => {
                                    const cur = (prev[booking.booking_code] ?? '').trim();
                                    if (cur.includes(tag)) return prev;
                                    return {
                                      ...prev,
                                      [booking.booking_code]: cur ? `${cur} ${tag}` : tag,
                                    };
                                  })
                                }
                                className={`rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                                  active
                                    ? 'border-amber-400 bg-amber-100 text-amber-900'
                                    : 'border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:bg-amber-50'
                                }`}
                              >
                                + {tag}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            value={reviewCommentDrafts[booking.booking_code] ?? ''}
                            onChange={(e) =>
                              setReviewCommentDrafts((prev) => ({
                                ...prev,
                                [booking.booking_code]: e.target.value,
                              }))
                            }
                            placeholder="เขียนความประทับใจเพิ่มเติม (หรือแตะปุ่มด้านบนได้เลย)"
                            className="min-h-[44px] flex-1 rounded-xl border border-amber-200 bg-white px-3.5 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={submittingReviewCode === booking.booking_code}
                            onClick={() => void handleSubmitReview(booking)}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0F172A] to-[#1D4ED8] px-5 text-sm font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
                          >
                            {submittingReviewCode === booking.booking_code ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                            )}
                            <span>ส่งรีวิว</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}

      <ReceiptPreviewModal
        booking={receiptBooking}
        shop={shop}
        onClose={() => setReceiptBooking(null)}
      />
    </div>
  );
}
