'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  BellRing,
  CarFront,
  CheckCircle2,
  Clock,
  Droplets,
  Maximize2,
  Minimize2,
  QrCode,
  RefreshCw,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeBookingsRealtime } from '@/lib/client-store';
import { formatThaiDate, getTodayBangkok } from '@/lib/date-utils';
import { getPublicQueueBoard } from '@/lib/ops-store';
import { getPublicBookingUrl } from '@/lib/qr-poster';
import { announceCarReadyThai, announceVoiceTest } from '@/lib/voice-announcer';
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
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [voiceUnlocked, setVoiceUnlocked] = useState(false);
  const [announcedCar, setAnnouncedCar] = useState<QueueBoardItem | null>(null);
  const [recentCompletedIds, setRecentCompletedIds] = useState<Set<string>>(new Set());

  const knownCompletedRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const soundEnabledRef = useRef(true);
  const announceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const triggerPickupCallout = useCallback((car: QueueBoardItem) => {
    setAnnouncedCar(car);
    setRecentCompletedIds((prev) => {
      const next = new Set(prev);
      next.add(car.id);
      return next;
    });

    if (soundEnabledRef.current) {
      announceCarReadyThai({
        licensePlate: car.license_plate,
        bookingCode: car.booking_code,
        carModel: car.car_model,
        bayNumber: car.bay_number,
      });
    }

    if (announceTimerRef.current) clearTimeout(announceTimerRef.current);
    announceTimerRef.current = setTimeout(() => {
      setAnnouncedCar(null);
    }, 12000);
  }, []);

  const loadBoard = useCallback(async () => {
    const today = getTodayBangkok();
    setTodayDate(today);
    try {
      const list = await getPublicQueueBoard(today);
      const completedNow = list.filter((i) => i.status === 'completed');

      if (initializedRef.current) {
        const newlyFinished = completedNow.filter((c) => !knownCompletedRef.current.has(c.id));
        if (newlyFinished.length > 0) {
          triggerPickupCallout(newlyFinished[0]);
        }
      }

      knownCompletedRef.current = new Set(completedNow.map((c) => c.id));
      initializedRef.current = true;
      setItems(list);
    } catch {
      // keep previous snapshot
    } finally {
      setLoading(false);
    }
  }, [triggerPickupCallout]);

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
      if (announceTimerRef.current) clearTimeout(announceTimerRef.current);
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
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const url = getPublicBookingUrl();
    if (!url) return;
    void QRCode.toDataURL(url, {
      width: 300,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((data) => setQrDataUrl(data))
      .catch(() => {});
  }, []);

  const toggleFullscreen = () => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      // Preload available Thai neural voices
      window.speechSynthesis.getVoices();
      const onVoices = () => window.speechSynthesis.getVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
      return () => window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
    }
    return undefined;
  }, []);

  const handleToggleSound = () => {
    if (!voiceUnlocked) {
      setVoiceUnlocked(true);
      setSoundEnabled(true);
      announceVoiceTest(shop.shop_name);
      return;
    }
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) {
      announceVoiceTest(shop.shop_name);
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const washing = items.filter((i) => i.status === 'washing');
  const completed = items.filter((i) => i.status === 'completed');
  const pending = items.filter((i) => i.status === 'pending');

  return (
    <div className="flex min-h-screen flex-col bg-[#0A0A0A] text-white">
      {/* Top Full-Width TV Header */}
      <header className="border-b border-white/10 bg-[#111111]/95 px-5 py-4 backdrop-blur-md sm:px-8 xl:px-10">
        <div className="mx-auto flex w-full max-w-[1800px] flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="flex h-13 w-13 items-center justify-center rounded-2xl bg-[#EA580C] text-white shadow-lg sm:h-14 sm:w-14">
              <CarFront className="h-7 w-7 sm:h-8 sm:w-8" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl xl:text-4xl">
                  {shop.shop_name}
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-1 text-xs font-bold text-emerald-300 sm:text-sm">
                  <LiveRadarDot colorClass="bg-emerald-400" />
                  คิวสดหน้าร้าน
                </span>
              </div>
              <p className="mt-0.5 text-sm text-neutral-400 sm:text-base">
                {formatThaiDate(todayDate, 'long')} • โทร. {shop.shop_phone}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-2 text-right">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                เวลาปัจจุบัน
              </p>
              <p className="text-2xl font-extrabold tracking-wider text-white tabular-nums sm:text-3xl xl:text-4xl">
                {nowClock || '--:--:--'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleToggleSound}
              title={
                !voiceUnlocked
                  ? 'แตะ 1 ครั้งเพื่อปลดล็อกเสียงพูดเรียกคิวภาษาไทย'
                  : soundEnabled
                    ? 'เสียงพูดประกาศเปิดอยู่ (คลิกเพื่อปิด)'
                    : 'เสียงพูดประกาศปิดอยู่ (คลิกเพื่อเปิด)'
              }
              className={`inline-flex h-12 items-center gap-2 rounded-2xl border px-3.5 text-xs font-bold transition sm:h-13 sm:text-sm ${
                !voiceUnlocked
                  ? 'animate-pulse border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                  : soundEnabled
                    ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/15'
              }`}
            >
              {soundEnabled ? <Volume2 className="h-5 w-5 shrink-0" /> : <VolumeX className="h-5 w-5 shrink-0" />}
              <span className="hidden sm:inline">
                {!voiceUnlocked ? 'เปิดเสียงพูด' : soundEnabled ? 'เสียงประกาศเปิด' : 'ปิดเสียง'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void loadBoard()}
              title="รีเฟรชคิว"
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-200 hover:bg-white/15 sm:h-13 sm:w-13"
            >
              <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'ออกจากเต็มหน้าจอ' : 'เต็มหน้าจอทีวี (ซ่อนปุ่มแอดมิน)'}
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-200 hover:bg-white/15 sm:h-13 sm:w-13"
            >
              {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
            </button>

            {!isFullscreen && (
              <Link
                href="/admin"
                title="กลับหน้าแอดมิน"
                className="inline-flex h-12 items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 text-xs font-semibold text-slate-400 transition hover:bg-white/10 hover:text-white sm:h-13"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden md:inline">แอดมิน</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Live Pickup Callout Banner when a car finishes */}
      <AnimatePresence>
        {announcedCar && (
          <motion.div
            initial={{ opacity: 0, y: -24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            className="border-b border-emerald-400/50 bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-600 px-5 py-4 text-white shadow-2xl sm:px-8 xl:px-10"
          >
            <div className="mx-auto flex w-full max-w-[1800px] flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <span className="flex h-12 w-12 animate-bounce items-center justify-center rounded-2xl bg-white/20">
                  <BellRing className="h-7 w-7 text-white" />
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-100 sm:text-sm">
                    ✨ ล้างเสร็จเรียบร้อย พร้อมรับรถหน้าร้านครับ!
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-3">
                    <span className="rounded-xl bg-white px-4 py-1 text-2xl font-black text-[#0F172A] shadow-md sm:text-3xl">
                      {announcedCar.license_plate?.trim() || announcedCar.booking_code}
                    </span>
                    <span className="text-lg font-bold sm:text-2xl">
                      {announcedCar.car_model || CAR_TYPE_LABELS[announcedCar.car_type]} •{' '}
                      {announcedCar.service_name}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAnnouncedCar(null)}
                className="rounded-xl bg-white/20 px-4 py-2 text-xs font-bold text-white hover:bg-white/30"
              >
                ปิดแถบเรียกคิว
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full-Viewport 3-Column TV Signage Grid */}
      <main className="mx-auto grid w-full max-w-[1800px] flex-1 grid-cols-1 gap-5 p-5 sm:p-6 lg:grid-cols-12 xl:gap-6 xl:p-8">
        {/* Column 1: Washing Now (5 cols) */}
        <section className="flex flex-col rounded-3xl border border-[#EA580C]/35 bg-[#151210] p-5 sm:p-6 lg:col-span-5">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="flex items-center gap-2.5 text-2xl font-extrabold text-[#F97316] xl:text-3xl">
              <Droplets className="h-7 w-7 text-[#F97316] xl:h-8 xl:w-8" />
              <span>กำลังล้างอยู่ในช่อง</span>
            </h2>
            <span className="rounded-full bg-[#EA580C]/20 px-4 py-1.5 text-base font-extrabold text-orange-200 tabular-nums xl:text-lg">
              {washing.length} คัน
            </span>
          </div>

          {washing.length === 0 ? (
            <div className="flex min-h-[260px] flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 text-center text-neutral-400">
              <Droplets className="mb-3 h-12 w-12 text-neutral-600" />
              <p className="text-xl font-bold">ยังไม่มีรถกำลังล้างในขณะนี้</p>
              <p className="mt-1.5 text-sm text-neutral-500">ช่องบริการพร้อมรับรถได้เลยครับ</p>
            </div>
          ) : (
            <div className="space-y-4">
              {washing.map((car) => (
                <motion.div
                  key={car.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-2xl border border-[#EA580C]/45 bg-gradient-to-br from-[#EA580C]/25 to-[#171717] p-5 shadow-lg xl:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-3.5 py-1.5 text-sm font-bold text-white xl:text-base">
                      <Wrench className="h-4 w-4" />
                      {car.bay_number ? `ช่องบริการ ${car.bay_number}` : 'กำลังดูแลรถ'}
                    </span>
                    <span className="text-sm font-bold text-orange-200 tabular-nums xl:text-base">
                      รอบ {car.time_slot} น. • {car.booking_code}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3">
                    <span className="rounded-2xl bg-white px-5 py-2 text-3xl font-black tracking-wide text-[#111111] shadow-md xl:text-4xl">
                      {car.license_plate?.trim() || car.booking_code}
                    </span>
                    <span className="text-base font-bold text-orange-100 xl:text-xl">
                      {car.car_model || CAR_TYPE_LABELS[car.car_type]}
                    </span>
                  </div>

                  <p className="mt-4 text-lg font-bold text-white xl:text-xl">{car.service_name}</p>
                  {car.assigned_staff && (
                    <p className="mt-1 text-sm font-semibold text-neutral-300">
                      ผู้ดูแล: {car.assigned_staff}
                    </p>
                  )}
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {/* Column 2: Ready for Pickup (4 cols) */}
        <section className="flex flex-col rounded-3xl border border-emerald-500/30 bg-[#0B221D] p-5 sm:p-6 lg:col-span-4">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="flex items-center gap-2.5 text-2xl font-extrabold text-emerald-300 xl:text-3xl">
              <CheckCircle2 className="h-7 w-7 text-emerald-400 xl:h-8 xl:w-8" />
              <span>เสร็จพร้อมรับรถ</span>
            </h2>
            <span className="rounded-full bg-emerald-500/20 px-4 py-1.5 text-base font-extrabold text-emerald-200 tabular-nums xl:text-lg">
              {completed.length} คัน
            </span>
          </div>

          {completed.length === 0 ? (
            <div className="flex flex-1 min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 text-center text-slate-400">
              <CheckCircle2 className="mb-3 h-12 w-12 text-slate-600" />
              <p className="text-xl font-bold">ยังไม่มีรถที่รอรับ</p>
              <p className="mt-1.5 text-sm text-slate-500">เมื่อรถล้างเสร็จจะเด้งแจ้งเตือนพร้อมเสียงเรียกทันที</p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {completed.slice(0, 6).map((car) => {
                const isNewHighlight = recentCompletedIds.has(car.id);
                return (
                  <motion.div
                    key={car.id}
                    layout
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={`rounded-2xl border p-4 xl:p-5 ${
                      isNewHighlight
                        ? 'border-emerald-300 bg-emerald-500/25 shadow-lg shadow-emerald-500/20 ring-2 ring-emerald-400/60'
                        : 'border-emerald-400/40 bg-emerald-500/15'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-xl bg-white px-4 py-1.5 text-2xl font-black text-[#0F172A] shadow-sm xl:text-3xl">
                        {car.license_plate?.trim() || car.booking_code}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setVoiceUnlocked(true);
                            setSoundEnabled(true);
                            triggerPickupCallout(car);
                          }}
                          title="ประกาศเสียงเรียกคิวนี้ซ้ำ"
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-300/40 bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-100 transition hover:bg-emerald-500/40"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>เรียกซ้ำ</span>
                        </button>
                        <span className="rounded-full bg-emerald-500 px-3 py-1 text-xs font-extrabold text-white xl:text-sm">
                          รับรถได้เลย!
                        </span>
                      </div>
                    </div>
                    <p className="mt-3 truncate text-base font-bold text-emerald-50 xl:text-lg">
                      {car.service_name}
                    </p>
                    <p className="mt-1 text-sm text-emerald-200/90">
                      {car.car_model || CAR_TYPE_LABELS[car.car_type]} • รอบ {car.time_slot} น.
                    </p>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>

        {/* Column 3: Waiting Queue + Scan QR (3 cols) */}
        <section className="flex flex-col justify-between gap-5 lg:col-span-3">
          <div className="flex flex-1 flex-col rounded-3xl border border-white/10 bg-[#141414] p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-xl font-extrabold text-amber-300 xl:text-2xl">
                <Clock className="h-6 w-6 text-amber-400" />
                <span>คิวถัดไป</span>
              </h2>
              <span className="rounded-full bg-amber-500/20 px-3 py-1 text-sm font-extrabold text-amber-200 tabular-nums">
                {pending.length} คิว
              </span>
            </div>

            {pending.length === 0 ? (
              <div className="flex flex-1 items-center justify-center py-8 text-center text-base font-semibold text-neutral-400">
                ยังไม่มีคิวรอถัดไป
              </div>
            ) : (
              <div className="space-y-2.5">
                {pending.slice(0, 6).map((car) => (
                  <div
                    key={car.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-lg font-extrabold text-white xl:text-xl">
                        {car.license_plate?.trim() || car.booking_code}
                      </p>
                      <p className="truncate text-xs font-medium text-neutral-300 xl:text-sm">
                        {car.service_name}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-xl bg-amber-500/20 px-3 py-1.5 text-sm font-extrabold text-amber-300 tabular-nums xl:text-base">
                      {car.time_slot} น.
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* QR Code for Waiting Room Guests */}
          <div className="flex flex-col items-center rounded-3xl border border-white/15 bg-white p-5 text-center text-[#111111] shadow-lg xl:p-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-3.5 py-1.5 text-xs font-extrabold text-white xl:text-sm">
              <QrCode className="h-4 w-4 text-[#F97316]" />
              สแกนจองคิว & เช็กสถานะรถสด
            </span>
            {qrDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrDataUrl}
                alt="QR จองคิวออนไลน์"
                className="mt-3 h-44 w-44 rounded-2xl border border-neutral-200 xl:h-52 xl:w-52"
              />
            )}
            <p className="mt-3 text-sm font-extrabold text-[#111111]">
              รับแจ้งเตือนฟรีเมื่อรถเสร็จ
            </p>
            <p className="mt-0.5 text-xs font-medium text-neutral-500">
              จองคิวออนไลน์ 24 ชม. • ไม่ต้องมัดจำ
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
