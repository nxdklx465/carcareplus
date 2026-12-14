'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import {
  BellRing,
  Calendar,
  CalendarPlus,
  CarFront,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Droplets,
  Home,
  Loader2,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Navigation,
  Phone,
  PhoneCall,
  SearchCheck,
  Share2,
} from 'lucide-react';
import { buildGoogleCalendarUrl, downloadBookingIcsFile } from '@/lib/calendar-export';
import { formatCurrency, formatPhoneDisplay, formatThaiDate } from '@/lib/date-utils';
import {
  getWebNotificationPermission,
  isIosSafariNotStandalone,
  isWebNotificationEnabled,
  requestWebNotificationPermission,
  sendWebNotification,
  setWebNotificationEnabled,
  subscribeWebPush,
} from '@/lib/notifications';
import { getReceiptTimeRow, getReceiptVehicleDisplay } from '@/lib/receipt-image';
import { SHOP_INFO, toTelHref } from '@/lib/shop-info';
import { downloadBookingTicketPng } from '@/lib/ticket-image';
import {
  AnimatedCheckmark,
  SILK_SPRING,
  triggerHaptic,
} from '../MotionPrimitives';
import { ReceiptPreviewModal } from '../ReceiptPreviewModal';
import {
  BOOKING_STATUS_META,
  type Booking,
  type PublicShopSettings,
} from '@/types/booking';

interface BookingTicketProps {
  booking: Booking;
  shopSettings: PublicShopSettings;
  onBookAnother: () => void;
}

export function BookingTicket({ booking, shopSettings, onBookAnother }: BookingTicketProps) {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [pushState, setPushState] = useState<'idle' | 'loading' | 'enabled' | 'ios_tip' | 'error'>('idle');
  const [pushMsg, setPushMsg] = useState<string | null>(null);
  const [timeLabel] = getReceiptTimeRow(booking);

  useEffect(() => {
    triggerHaptic('success');
    if (isIosSafariNotStandalone()) {
      setPushState('ios_tip');
      return;
    }
    // If customer already allowed notifications before, silently link this new booking to Web Push!
    if (isWebNotificationEnabled()) {
      setPushState('enabled');
      void subscribeWebPush({
        publicKey: shopSettings.web_push_public_key,
        role: 'customer',
        customerPhone: booking.customer_phone,
        bookingCode: booking.booking_code,
      });
    }
  }, [booking.booking_code, booking.customer_phone, shopSettings.web_push_public_key]);

  const handleEnablePushAlert = async () => {
    triggerHaptic('medium');
    setPushMsg(null);
    if (isIosSafariNotStandalone()) {
      setPushState('ios_tip');
      return;
    }
    const perm = getWebNotificationPermission();
    if (perm === 'unsupported') {
      setPushState('error');
      setPushMsg('เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือนอัตโนมัติ คุณสามารถเช็กสถานะสดผ่านลิงก์ด้านล่างแทนได้ครับ');
      return;
    }
    if (perm === 'denied') {
      setPushState('error');
      setPushMsg('เบราว์เซอร์ปิดสิทธิ์แจ้งเตือนไว้ กรุณาเปิดอนุญาตการแจ้งเตือนในตั้งค่าเบราว์เซอร์ก่อนครับ');
      return;
    }

    setPushState('loading');
    try {
      const result = perm === 'granted' ? 'granted' : await requestWebNotificationPermission();
      if (result !== 'granted') {
        setPushState('error');
        setPushMsg('ยังไม่ได้รับอนุญาตให้แจ้งเตือน กดลองอีกครั้งได้ตลอดครับ');
        return;
      }
      setWebNotificationEnabled(true);
      const subRes = await subscribeWebPush({
        publicKey: shopSettings.web_push_public_key,
        role: 'customer',
        customerPhone: booking.customer_phone,
        bookingCode: booking.booking_code,
      });
      setPushState('enabled');
      setPushMsg(
        subRes.subscribed
          ? 'ระบบจะเด้งแจ้งเตือนฟรีทันทีเมื่อรถกำลังล้างหรือล้างเสร็จ แม้คุณปิดหน้าเว็บไปแล้วครับ'
          : 'เปิดแจ้งเตือนเรียบร้อยแล้วครับ',
      );
      void sendWebNotification({
        title: `🔔 เปิดแจ้งเตือนคิว ${booking.booking_code} สำเร็จ`,
        body: `เมื่อรถของคุณล้างเสร็จพร้อมรับรถ ${shopSettings.shop_name} จะเด้งแจ้งเตือนทันทีครับ`,
        tag: `ticket-push-${booking.booking_code}`,
        url: `/status/?code=${encodeURIComponent(booking.booking_code)}`,
      });
    } catch {
      setPushState('error');
      setPushMsg('เปิดแจ้งเตือนไม่สำเร็จ กรุณาลองใหม่อีกครั้งครับ');
    }
  };

  const statusMeta = BOOKING_STATUS_META[booking.status];
  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
  const statusRelativeUrl = `/status?phone=${encodeURIComponent(booking.customer_phone)}&code=${encodeURIComponent(booking.booking_code)}`;
  const publicBookingUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${basePath}/`
      : 'https://nxdklx465.github.io/carcareplus/';
  const facebookShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(publicBookingUrl)}`;
  const lineShareUrl = `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(publicBookingUrl)}`;

  const handleCopyLink = async () => {
    try {
      const fullUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}${basePath}/status/?phone=${encodeURIComponent(booking.customer_phone)}&code=${encodeURIComponent(booking.booking_code)}`
          : statusRelativeUrl;
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback if clipboard API blocked
    }
  };

  const handleDownloadImage = async () => {
    setDownloading(true);
    try {
      await downloadBookingTicketPng(booking, shopSettings);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-7">
      <div className="mb-5 text-center">
        <div className="mb-3 flex justify-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-600">
            <AnimatedCheckmark className="h-8 w-8" />
          </div>
        </div>
        <h1 className="text-2xl font-bold text-[#111111]">จองคิวสำเร็จแล้ว</h1>
        <p className="mt-1 text-sm text-neutral-600">
          บันทึกรูปบัตรคิวหรือเปิดแจ้งเตือนไว้ได้เลยครับ
        </p>
      </div>

      {/* Digital Ticket Card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SILK_SPRING}
        className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm"
      >
        <div className="bg-[#111111] px-5 py-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-neutral-400">{shopSettings.shop_name}</p>
              <p className="mt-0.5 text-lg font-bold">บัตรคิวล้างรถและประดับยนต์</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">
              <span className="h-2 w-2 rounded-full bg-[#F97316]" />
              {statusMeta.label}
            </span>
          </div>
        </div>

        <div className="p-5">
          <div className="rounded-xl border border-neutral-200 bg-[#F5F5F4] px-4 py-3 text-center">
            <p className="text-xs font-medium text-neutral-500">รหัสคิวของคุณ</p>
            <p className="mt-0.5 text-2xl font-bold tracking-wide text-[#111111] tabular-nums">
              {booking.booking_code}
            </p>
          </div>

          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex items-start justify-between gap-4">
              <dt className="flex items-center gap-2 text-neutral-500">
                <Calendar className="h-4 w-4 shrink-0 text-neutral-400" />
                <span>วันที่นัดหมาย</span>
              </dt>
              <dd className="text-right font-semibold text-[#111111]">
                {formatThaiDate(booking.booking_date, 'long')}
              </dd>
            </div>

            <div className="flex items-start justify-between gap-4">
              <dt className="flex items-center gap-2 text-neutral-500">
                <Clock className="h-4 w-4 shrink-0 text-neutral-400" />
                <span>{timeLabel}</span>
              </dt>
              <dd className="text-right font-semibold text-[#111111] tabular-nums">
                {booking.time_slot} น. (~{booking.duration_minutes} นาที)
              </dd>
            </div>

            <div className="flex items-start justify-between gap-4">
              <dt className="flex items-center gap-2 text-neutral-500">
                <Droplets className="h-4 w-4 shrink-0 text-neutral-400" />
                <span>บริการที่จอง</span>
              </dt>
              <dd className="text-right font-semibold text-[#111111]">{booking.service_name}</dd>
            </div>

            <div className="flex items-start justify-between gap-4">
              <dt className="flex items-center gap-2 text-neutral-500">
                <CarFront className="h-4 w-4 shrink-0 text-neutral-400" />
                <span>รถยนต์ / ทะเบียน</span>
              </dt>
              <dd className="text-right font-semibold text-[#111111]">
                {getReceiptVehicleDisplay(booking)}
              </dd>
            </div>

            <div className="flex items-start justify-between gap-4">
              <dt className="flex items-center gap-2 text-neutral-500">
                <Phone className="h-4 w-4 shrink-0 text-neutral-400" />
                <span>ผู้ติดต่อ</span>
              </dt>
              <dd className="text-right font-semibold text-[#111111] tabular-nums">
                {booking.customer_name} • {formatPhoneDisplay(booking.customer_phone)}
              </dd>
            </div>

            {booking.customer_note?.trim() && (
              <div className="flex items-start justify-between gap-4">
                <dt className="flex items-center gap-2 text-neutral-500">
                  <MessageSquareText className="h-4 w-4 shrink-0 text-neutral-400" />
                  <span>หมายเหตุ</span>
                </dt>
                <dd className="text-right font-medium text-[#111111]">
                  {booking.customer_note}
                </dd>
              </div>
            )}
          </dl>

          <div className="my-4 border-t border-dashed border-neutral-300" />

          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-neutral-500">ค่าบริการโดยประมาณ</p>
              <p className="text-xs text-neutral-400">ชำระเงินที่หน้าร้านหลังรับบริการ</p>
            </div>
            <p className="text-2xl font-bold text-[#EA580C] tabular-nums">
              ฿{formatCurrency(booking.total_price)}
            </p>
          </div>
        </div>
      </motion.div>

      {/* 1-Tap Free Background Web Push Card */}
      <div
        className={`mt-4 rounded-2xl border p-4 ${
          pushState === 'enabled'
            ? 'border-emerald-200 bg-emerald-50/90'
            : 'border-orange-200 bg-[#FFF7ED]'
        }`}
      >
        {pushState === 'enabled' ? (
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-emerald-900">
                เปิดแจ้งเตือนคิว {booking.booking_code} แล้ว
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-emerald-800">
                {pushMsg ?? 'ระบบจะเด้งแจ้งเตือนอัตโนมัติเมื่อรถเข้าล้างและล้างเสร็จพร้อมรับรถ แม้คุณจะปิดหน้าเว็บนี้ไปแล้วครับ'}
              </p>
            </div>
          </div>
        ) : pushState === 'ios_tip' ? (
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#111111] text-[#F97316]">
              <BellRing className="h-5 w-5" />
            </span>
            <div className="min-w-0 text-xs leading-relaxed text-neutral-700">
              <p className="text-sm font-bold text-[#111111]">
                ให้เด้งเตือนตอนรถเสร็จบน iPhone
              </p>
              <p className="mt-1">
                กดปุ่ม <strong className="text-[#EA580C]">แชร์ (Share ⬆️)</strong> ด้านล่าง Safari → เลือก{' '}
                <strong className="text-[#111111]">เพิ่มไปยังหน้าจอโฮม</strong>{' '}
                แล้วเปิดจากไอคอนหน้าจอเพื่อรับแจ้งเตือนตอนรถเสร็จครับ
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#111111] text-[#F97316]">
                <BellRing className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#111111]">
                  ให้เด้งเตือนตอนรถล้างเสร็จไหม?
                </p>
                <p className="mt-0.5 text-xs text-neutral-600">
                  แจ้งเตือนฟรี แม้คุณจะปิดหน้าเว็บหรือพับหน้าจอไปแล้ว
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={pushState === 'loading'}
              onClick={() => void handleEnablePushAlert()}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#C2410C] disabled:opacity-60"
            >
              {pushState === 'loading' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <BellRing className="h-4 w-4" />
              )}
              <span>เปิดแจ้งเตือนรถเสร็จ</span>
            </button>
          </div>
        )}
        {pushState === 'error' && pushMsg && (
          <p className="mt-2 text-xs font-semibold text-rose-600">{pushMsg}</p>
        )}
      </div>

      {/* Ticket Action Buttons */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setShowReceiptModal(true)}
          className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-neutral-800"
        >
          <Download className="h-4 w-4 text-[#F97316]" />
          <span>บันทึกรูปใบรับรถ / ใบเสร็จ</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadImage}
          disabled={downloading}
          className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm font-bold text-[#111111] transition-colors hover:bg-neutral-50 disabled:opacity-60"
        >
          <Download className="h-4 w-4 text-[#EA580C]" />
          <span>{downloading ? 'กำลังสร้างรูป...' : 'บันทึกรูปตั๋วคิว QR'}</span>
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-2">
        <Link
          href={statusRelativeUrl}
          className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-2.5 py-2 text-xs font-bold text-[#111111] transition-colors hover:bg-neutral-50 sm:text-sm"
        >
          <SearchCheck className="h-4 w-4 text-[#EA580C]" />
          <span>เช็กคิว</span>
        </Link>

        <button
          type="button"
          onClick={handleCopyLink}
          className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-2.5 py-2 text-xs font-bold text-[#111111] transition-colors hover:bg-neutral-50 sm:text-sm"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-600" />
              <span className="text-emerald-700">คัดลอกแล้ว</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4 text-neutral-500" />
              <span>คัดลอกลิงก์</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onBookAnother}
          className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-2.5 py-2 text-xs font-bold text-[#111111] transition-colors hover:bg-neutral-50 sm:text-sm"
        >
          <Home className="h-4 w-4 text-neutral-500" />
          <span>หน้าหลัก</span>
        </button>
      </div>

      {/* Location & Directions Card */}
      <div className="mt-4 rounded-2xl border border-neutral-200 bg-white p-4">
        <div className="flex items-start gap-2.5">
          <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#EA580C]" />
          <div className="text-sm">
            <p className="font-bold text-[#111111]">{shopSettings.shop_name}</p>
            {shopSettings.shop_address && (
              <p className="mt-0.5 text-neutral-600">{shopSettings.shop_address}</p>
            )}
            <p className="mt-1 text-xs font-medium text-neutral-500">
              {shopSettings.business_hours_text}
            </p>
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {shopSettings.google_maps_url && (
            <a
              href={shopSettings.google_maps_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#111111] px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-neutral-800"
            >
              <Navigation className="h-4 w-4 text-[#F97316]" />
              <span>แผนที่นำทาง</span>
            </a>
          )}

          <a
            href={SHOP_INFO.messengerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-[#FAFAF9] px-3 py-2 text-sm font-semibold text-[#111111] transition-colors hover:bg-neutral-100"
          >
            <MessageCircle className="h-4 w-4 text-[#1877F2]" />
            <span>แชทเพจร้าน</span>
          </a>

          <a
            href={toTelHref(shopSettings.shop_phone)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-[#FAFAF9] px-3 py-2 text-sm font-semibold text-[#111111] transition-colors hover:bg-neutral-100 tabular-nums"
          >
            <PhoneCall className="h-4 w-4 text-emerald-600" />
            <span>โทร {shopSettings.shop_phone}</span>
          </a>
        </div>
      </div>

      {/* Add to Calendar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-neutral-200 bg-white px-4 py-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111111]">
          <CalendarPlus className="h-4 w-4 text-[#EA580C]" />
          เพิ่มลงปฏิทิน (เตือนก่อน 30 นาที):
        </span>
        <div className="flex items-center gap-2">
          <a
            href={buildGoogleCalendarUrl(booking, shopSettings)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3 text-xs font-bold text-[#111111] hover:bg-neutral-50"
          >
            <span>Google Calendar</span>
          </a>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              downloadBookingIcsFile(booking, shopSettings);
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#111111] px-3 text-xs font-bold text-white hover:bg-neutral-800"
          >
            <span>ปฏิทิน iPhone (.ics)</span>
          </button>
        </div>
      </div>

      {/* Social Share Strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-neutral-200 bg-white px-4 py-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-600">
          <Share2 className="h-3.5 w-3.5 text-neutral-500" />
          แชร์ลิงก์จองคิวให้เพื่อน:
        </span>
        <div className="flex items-center gap-2">
          <a
            href={facebookShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#1877F2] px-3 text-xs font-bold text-white hover:bg-[#166FE5]"
          >
            <span>Facebook</span>
          </a>
          <a
            href={lineShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#06C755] px-3 text-xs font-bold text-white hover:bg-[#05B34C]"
          >
            <span>LINE</span>
          </a>
        </div>
      </div>

      <ReceiptPreviewModal
        booking={showReceiptModal ? booking : null}
        shop={shopSettings}
        onClose={() => setShowReceiptModal(false)}
      />
    </div>
  );
}
