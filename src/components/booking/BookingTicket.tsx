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
  Sparkles,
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
  CelebrationBurst,
  SILK_SPRING,
  SpecularSheen,
  TiltShineCard,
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
    <div className="mx-auto max-w-lg px-4 py-8">
      <div className="mb-6 text-center">
        <div className="mb-3 flex justify-center">
          <CelebrationBurst>
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-emerald-100/80 text-emerald-600 shadow-sm">
              <AnimatedCheckmark className="h-9 w-9" />
            </div>
          </CelebrationBurst>
        </div>
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SILK_SPRING, delay: 0.1 }}
          className="text-2xl font-bold text-[#0F172A]"
        >
          จองคิวสำเร็จเรียบร้อย
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SILK_SPRING, delay: 0.16 }}
          className="mt-1 text-sm text-slate-600"
        >
          กดบันทึกรูปตั๋วคิว (มี QR Code สแกนเช็กสถานะรถได้ทันที) หรือคัดลอกลิงก์เก็บไว้
        </motion.p>
      </div>

      {/* Digital Ticket Card (Apple-Wallet 3D Tilt + Specular Sheen) */}
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ ...SILK_SPRING, delay: 0.18 }}
      >
        <TiltShineCard className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-md">
          <div className="relative overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#1E3A8A] to-[#1D4ED8] px-6 py-5 text-white">
            <SpecularSheen />
            <div className="relative z-10 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-blue-100">{shopSettings.shop_name}</p>
                <p className="mt-0.5 text-lg font-bold">บัตรคิวล้างรถและประดับยนต์</p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                {statusMeta.label}
              </span>
            </div>
          </div>

        <div className="p-6">
          <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 py-3.5 text-center">
            <p className="text-xs font-medium text-slate-500">รหัสคิวของคุณ</p>
            <p className="mt-1 text-2xl font-bold tracking-wide text-[#0F172A] tabular-nums">
              {booking.booking_code}
            </p>
          </div>

          <dl className="mt-5 space-y-3.5 text-sm">
            <div className="flex items-start justify-between gap-4">
              <dt className="flex items-center gap-2 text-slate-500">
                <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
                <span>วันที่นัดหมาย</span>
              </dt>
              <dd className="text-right font-semibold text-[#0F172A]">
                {formatThaiDate(booking.booking_date, 'long')}
              </dd>
            </div>

            <div className="flex items-start justify-between gap-4">
              <dt className="flex items-center gap-2 text-slate-500">
                <Clock className="h-4 w-4 shrink-0 text-slate-400" />
                <span>{timeLabel}</span>
              </dt>
              <dd className="text-right font-semibold text-[#0F172A] tabular-nums">
                {booking.time_slot} น. (~{booking.duration_minutes} นาที)
              </dd>
            </div>

            <div className="flex items-start justify-between gap-4">
              <dt className="flex items-center gap-2 text-slate-500">
                <Sparkles className="h-4 w-4 shrink-0 text-slate-400" />
                <span>บริการที่จอง</span>
              </dt>
              <dd className="text-right font-semibold text-[#0F172A]">{booking.service_name}</dd>
            </div>

            <div className="flex items-start justify-between gap-4">
              <dt className="flex items-center gap-2 text-slate-500">
                <CarFront className="h-4 w-4 shrink-0 text-slate-400" />
                <span>รถยนต์ / ทะเบียน</span>
              </dt>
              <dd className="text-right font-semibold text-[#0F172A]">
                {getReceiptVehicleDisplay(booking)}
              </dd>
            </div>

            <div className="flex items-start justify-between gap-4">
              <dt className="flex items-center gap-2 text-slate-500">
                <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                <span>ผู้ติดต่อ</span>
              </dt>
              <dd className="text-right font-semibold text-[#0F172A] tabular-nums">
                {booking.customer_name} • {formatPhoneDisplay(booking.customer_phone)}
              </dd>
            </div>

            {booking.customer_note?.trim() && (
              <div className="flex items-start justify-between gap-4">
                <dt className="flex items-center gap-2 text-slate-500">
                  <MessageSquareText className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>หมายเหตุ</span>
                </dt>
                <dd className="text-right font-medium text-[#0F172A]">
                  {booking.customer_note}
                </dd>
              </div>
            )}
          </dl>

          <div className="my-5 border-t border-dashed border-slate-300" />

          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">ค่าบริการโดยประมาณ</p>
              <p className="text-xs text-slate-400">ชำระเงินที่หน้าร้านหลังรับบริการ</p>
            </div>
            <p className="text-2xl font-bold text-[#1D4ED8] tabular-nums">
              ฿{formatCurrency(booking.total_price)}
            </p>
          </div>
        </div>
        </TiltShineCard>
      </motion.div>

      {/* 1-Tap Free Background Web Push Card (works even when page is closed!) */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...SILK_SPRING, delay: 0.22 }}
        className={`mt-4 rounded-2xl border p-4 sm:p-5 ${
          pushState === 'enabled'
            ? 'border-emerald-200 bg-emerald-50/90'
            : 'border-blue-200 bg-gradient-to-br from-[#EFF6FF] to-white'
        }`}
      >
        {pushState === 'enabled' ? (
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-emerald-900">
                เปิดแจ้งเตือนคิว {booking.booking_code} แล้ว (ฟรี)
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-emerald-800">
                {pushMsg ?? 'ระบบจะเด้งแจ้งเตือนอัตโนมัติเมื่อรถเข้าล้างและล้างเสร็จพร้อมรับรถ แม้คุณจะปิดหน้าเว็บนี้ไปแล้วครับ'}
              </p>
            </div>
          </div>
        ) : pushState === 'ios_tip' ? (
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-white">
              <BellRing className="h-5 w-5" />
            </span>
            <div className="min-w-0 text-xs leading-relaxed text-slate-700">
              <p className="text-sm font-bold text-[#0F172A]">
                อยากให้เด้งเตือนตอนรถเสร็จบน iPhone (ฟรี)
              </p>
              <p className="mt-1">
                กดปุ่ม <strong className="text-[#1D4ED8]">แชร์ (Share ⬆️)</strong> ด้านล่าง Safari → เลือก{' '}
                <strong className="text-[#0F172A]">เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong>{' '}
                แล้วเปิดจากไอคอนแอปเพื่อกดรับแจ้งเตือนแม้ปิดหน้าเว็บครับ
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-white shadow-xs">
                <BellRing className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#0F172A]">
                  ให้เด้งเตือนตอนรถล้างเสร็จไหม? (ฟรี)
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  กดปุ่มเดียวรับแจ้งเตือนอัตโนมัติ แม้คุณจะปิดหน้าเว็บหรือพับหน้าจอไปแล้ว
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={pushState === 'loading'}
              onClick={() => void handleEnablePushAlert()}
              className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-[#1E40AF] disabled:opacity-60"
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
      </motion.div>

      {/* Location & Directions Card */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...SILK_SPRING, delay: 0.26 }}
        className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
      >
        <div className="flex items-start gap-2.5">
          <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#1D4ED8]" />
          <div className="text-sm">
            <p className="font-bold text-[#0F172A]">{shopSettings.shop_name}</p>
            {shopSettings.shop_address && (
              <p className="mt-0.5 text-slate-600">{shopSettings.shop_address}</p>
            )}
            <p className="mt-1 text-xs font-medium text-slate-500">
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
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF]"
            >
              <Navigation className="h-4 w-4" />
              <span>แผนที่นำทาง</span>
            </a>
          )}

          <a
            href={SHOP_INFO.messengerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-[#EFF6FF] px-3 py-2 text-sm font-semibold text-[#1D4ED8] transition-colors hover:bg-blue-100"
          >
            <MessageCircle className="h-4 w-4 text-[#1877F2]" />
            <span>แชทเพจร้าน</span>
          </a>

          <a
            href={toTelHref(shopSettings.shop_phone)}
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 tabular-nums"
          >
            <PhoneCall className="h-4 w-4 text-emerald-600" />
            <span>โทร {shopSettings.shop_phone}</span>
          </a>
        </div>
      </motion.div>

      {/* Ticket Action Buttons */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...SILK_SPRING, delay: 0.32 }}
        className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        <button
          type="button"
          onClick={() => setShowReceiptModal(true)}
          className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-4 py-3 text-base font-semibold text-white shadow-sm transition-colors hover:bg-[#1E40AF]"
        >
          <Download className="h-5 w-5" />
          <span>บันทึกรูปภาพใบเสร็จ / ใบรับรถ</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadImage}
          disabled={downloading}
          className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-[#1D4ED8] bg-[#EFF6FF] px-4 py-3 text-base font-semibold text-[#1D4ED8] transition-colors hover:bg-blue-100 disabled:opacity-60"
        >
          <Download className="h-5 w-5" />
          <span>{downloading ? 'กำลังสร้างรูป...' : 'บันทึกรูปตั๋วคิว QR'}</span>
        </button>
      </motion.div>

      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <Link
          href={statusRelativeUrl}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-slate-50"
        >
          <SearchCheck className="h-4 w-4 text-[#1D4ED8]" />
          <span>เช็กสถานะรถ</span>
        </Link>

        <button
          type="button"
          onClick={handleCopyLink}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-slate-50"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-600" />
              <span className="text-emerald-700">คัดลอกแล้ว</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4 text-slate-500" />
              <span>คัดลอกลิงก์</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onBookAnother}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-slate-50"
        >
          <Home className="h-4 w-4 text-[#1D4ED8]" />
          <span>กลับหน้าหลัก</span>
        </button>
      </div>

      {/* 1-Tap Add to Mobile Calendar (Remind 30 mins before) */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-200/80 bg-[#EFF6FF]/60 px-4 py-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
          <CalendarPlus className="h-4 w-4 text-[#1D4ED8]" />
          กันลืมนัด! เพิ่มลงปฏิทิน (เตือนก่อน 30 นาที):
        </span>
        <div className="flex items-center gap-2">
          <a
            href={buildGoogleCalendarUrl(booking, shopSettings)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-[#1D4ED8] border border-blue-200 hover:bg-blue-50"
          >
            <span>Google Calendar</span>
          </a>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              downloadBookingIcsFile(booking, shopSettings);
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-3 text-xs font-bold text-white hover:bg-slate-800"
          >
            <span>ปฏิทิน iPhone (.ics)</span>
          </button>
        </div>
      </div>

      {/* 1-Tap Social Share Strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 py-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
          <Share2 className="h-3.5 w-3.5 text-[#1D4ED8]" />
          บอกต่อเพื่อนจองคิวออนไลน์:
        </span>
        <div className="flex items-center gap-2">
          <a
            href={facebookShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#1877F2] px-3 text-xs font-bold text-white hover:bg-[#166FE5]"
          >
            <span>แชร์ลง Facebook</span>
          </a>
          <a
            href={lineShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#06C755] px-3 text-xs font-bold text-white hover:bg-[#05B34C]"
          >
            <span>แชร์ลง LINE</span>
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
