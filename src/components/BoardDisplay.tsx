'use client';

import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CarFront,
  CheckCircle2,
  Clock,
  Droplets,
  Maximize2,
  Minimize2,
  QrCode,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { useCallback, useEffect, useState } from 'react';
import { subscribeBookingsRealtime } from '@/lib/client-store';
import { formatThaiDate, getTodayBangkok } from '@/lib/date-utils';
import { getPublicQueueBoard } from '@/lib/ops-store';
import { getPublicBookingUrl } from '@/lib/qr-poster';
import { CAR_TYPE_LABELS, type QueueBoardItem } from '@/types/booking';
import { LiveRadarDot } from './MotionPrimitives';
import { useShop } from './ShopProvider';

export function BoardDisplay() {
  const { shop } = useShop();
  const [items, setItems] = useState<QueueBoardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowClock, setNowClock] = useState('');
  const [todayDate, setTodayDate] = useState(() => getTodayBangkok());
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const loadBoard = useCallback(async () => {
    const today = getTodayBangkok();
    setTodayDate(today);
    try {
      const list = await getPublicQueueBoard(today);
      setItems(list);
    } catch {
      // keep previous snapshot
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBoard();
    const unsub = subscribeBookingsRealtime(() => {
      void loadBoard();
    });
    const poll = setInterval(() => {
      void loadBoard();
    }, 10000);
    return () => {
      unsub();
      clearInterval(poll);
    };
  }, [loadBoard]);

  useEffect(() => {
    const updateClock = () => {
      setNowClock(
        new Date().toLocaleTimeString('th-TH', {
          timeZone: 'Asia/Bangkok',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }),
      );
    };
    updateClock();
    const t = setInterval(updateClock, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const url = getPublicBookingUrl();
    if (!url) return;
    void QRCode.toDataURL(url, {
      width: 240,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((data) => setQrDataUrl(data))
      .catch(() => {});
  }, []);

  const toggleFullscreen = () => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().then(() => setIsFullscreen(true));
    } else {
      void document.exitFullscreen?.().then(() => setIsFullscreen(false));
    }
  };

  const washing = items.filter((i) => i.status === 'washing');
  const completed = items.filter((i) => i.status === 'completed');
  const pending = items.filter((i) => i.status === 'pending');

  return (
    <div className="min-h-screen bg-[#070D1A] text-white">
      {/* Top TV Header */}
      <header className="border-b border-white/10 bg-[#0F172A]/90 px-5 py-4 backdrop-blur-md sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1D4ED8] text-white shadow-lg">
              <CarFront className="h-7 w-7" />
            </span>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{shop.shop_name}</h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-0.5 text-xs font-bold text-emerald-300">
                  <LiveRadarDot colorClass="bg-emerald-400" />
                  คิวสดหน้าร้าน
                </span>
              </div>
              <p className="mt-0.5 text-sm text-slate-300">
                {formatThaiDate(todayDate, 'long')} • โทร. {shop.shop_phone}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-right">
              <p className="text-[11px] font-semibold text-slate-400">เวลาปัจจุบัน</p>
              <p className="text-2xl font-bold tracking-wider text-white tabular-nums">
                {nowClock || '--:--:--'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadBoard()}
              title="รีเฟรชคิว"
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-200 hover:bg-white/15"
            >
              <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              title="เต็มหน้าจอทีวี"
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-200 hover:bg-white/15"
            >
              {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
            </button>

            <Link
              href="/admin"
              className="inline-flex h-12 items-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 px-4 text-sm font-bold text-slate-200 hover:bg-white/15"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">กลับหน้าแอดมิน</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main 3-Column TV Signage Grid */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-5 p-5 sm:p-8 lg:grid-cols-12">
        {/* Column 1: Washing Now (5 cols) */}
        <section className="rounded-3xl border border-blue-500/30 bg-[#0F1B33] p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xl font-bold text-blue-300">
              <Droplets className="h-6 w-6 text-blue-400" />
              <span>กำลังล้างอยู่ในช่อง</span>
            </h2>
            <span className="rounded-full bg-blue-500/20 px-3 py-1 text-sm font-bold text-blue-200 tabular-nums">
              {washing.length} คัน
            </span>
          </div>

          {washing.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 text-center text-slate-400">
              <Droplets className="mb-2 h-10 w-10 text-slate-600" />
              <p className="text-base font-semibold">ยังไม่มีรถกำลังล้างในขณะนี้</p>
              <p className="mt-1 text-xs text-slate-500">ช่องบริการพร้อมรับรถได้เลยครับ</p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {washing.map((car) => (
                <motion.div
                  key={car.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-2xl border border-blue-400/40 bg-gradient-to-br from-[#1D4ED8]/35 to-[#0F172A] p-5 shadow-lg"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-blue-500 px-3 py-1 text-sm font-bold text-white">
                      <Wrench className="h-4 w-4" />
                      {car.bay_number ? `ช่องบริการ ${car.bay_number}` : 'กำลังดูแลรถ'}
                    </span>
                    <span className="text-sm font-bold text-blue-200 tabular-nums">
                      รอบ {car.time_slot} น. • {car.booking_code}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
                    <span className="rounded-xl bg-white px-4 py-1.5 text-2xl font-extrabold tracking-wide text-[#0F172A] shadow-sm sm:text-3xl">
                      {car.license_plate?.trim() || car.booking_code}
                    </span>
                    <span className="text-sm font-semibold text-blue-100">
                      {car.car_model || CAR_TYPE_LABELS[car.car_type]}
                    </span>
                  </div>

                  <p className="mt-3 text-base font-bold text-white">{car.service_name}</p>
                  {car.assigned_staff && (
                    <p className="mt-1 text-xs font-semibold text-blue-200">
                      ผู้ดูแล: {car.assigned_staff}
                    </p>
                  )}
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {/* Column 2: Ready for Pickup (4 cols) */}
        <section className="rounded-3xl border border-emerald-500/30 bg-[#0B221D] p-5 lg:col-span-4">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xl font-bold text-emerald-300">
              <CheckCircle2 className="h-6 w-6 text-emerald-400" />
              <span>เสร็จพร้อมรับรถ</span>
            </h2>
            <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-sm font-bold text-emerald-200 tabular-nums">
              {completed.length} คัน
            </span>
          </div>

          {completed.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 text-center text-slate-400">
              <CheckCircle2 className="mb-2 h-10 w-10 text-slate-600" />
              <p className="text-base font-semibold">ยังไม่มีรถที่รอรับ</p>
            </div>
          ) : (
            <div className="space-y-3">
              {completed.slice(0, 6).map((car) => (
                <motion.div
                  key={car.id}
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-xl bg-white px-3.5 py-1 text-xl font-extrabold text-[#0F172A]">
                      {car.license_plate?.trim() || car.booking_code}
                    </span>
                    <span className="rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-bold text-white">
                      รับรถได้เลย!
                    </span>
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-emerald-100">
                    {car.service_name}
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-200/80">
                    {car.car_model || CAR_TYPE_LABELS[car.car_type]} • รอบ {car.time_slot} น.
                  </p>
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {/* Column 3: Waiting Queue + Scan QR (3 cols) */}
        <section className="flex flex-col justify-between gap-5 lg:col-span-3">
          <div className="rounded-3xl border border-white/10 bg-[#0F172A] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-bold text-amber-300">
                <Clock className="h-5 w-5 text-amber-400" />
                <span>คิวถัดไป</span>
              </h2>
              <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-bold text-amber-200 tabular-nums">
                {pending.length} คิว
              </span>
            </div>

            {pending.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">ยังไม่มีคิวรอถัดไป</p>
            ) : (
              <div className="space-y-2">
                {pending.slice(0, 6).map((car) => (
                  <div
                    key={car.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">
                        {car.license_plate?.trim() || car.booking_code}
                      </p>
                      <p className="truncate text-xs text-slate-400">{car.service_name}</p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300 tabular-nums">
                      {car.time_slot} น.
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* QR Code for Waiting Room Guests */}
          <div className="flex flex-col items-center rounded-3xl border border-blue-400/30 bg-white p-5 text-center text-[#0F172A]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#1D4ED8]">
              <QrCode className="h-3.5 w-3.5" />
              สแกนจองคิว & เช็กสถานะ
            </span>
            {qrDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrDataUrl}
                alt="QR จองคิวออนไลน์"
                className="mt-3 h-40 w-40 rounded-xl border border-slate-100"
              />
            )}
            <p className="mt-2 text-xs font-bold text-[#0F172A]">
              รับแจ้งเตือนเมื่อรถเสร็จ + สะสมแต้มล้างฟรี
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
