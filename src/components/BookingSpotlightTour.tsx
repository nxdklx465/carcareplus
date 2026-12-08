'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Hand,
  HelpCircle,
  Sparkles,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

const TOUR_SEEN_KEY = 'lek_carcare_spotlight_tour_seen_v1';

interface TourStep {
  id: string;
  selector: string;
  badge: string;
  title: string;
  description: string;
  ctaHint?: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'car-type',
    selector: '#tour-car-grid',
    badge: 'ขั้นตอนที่ 1 • ง่ายสุดๆ',
    title: 'แตะเลือกรถของคุณตรงนี้เลยครับ',
    description:
      'เลือกขนาดรถให้ตรงกับรถของคุณ แตะแค่ครั้งเดียวระบบจะคำนวณราคาและพาไปหน้าเลือกบริการให้ทันที ไม่ต้องกดหาปุ่มถัดไปเอง',
    ctaHint: 'แตะเลือกที่รูปรถได้เลย',
  },
  {
    id: 'live-status',
    selector: '#tour-live-status',
    badge: 'ขั้นตอนที่ 2 • เช็กคิวสด',
    title: 'ดูคิวหน้าร้านแบบสดๆ ได้ที่นี่',
    description:
      'เช็กได้ทันทีว่าตอนนี้มีรถล้างอยู่กี่คัน และรอบว่างเร็วสุดกี่โมง ถ้าอยากจองรอบว่างเร็วสุดก็แตะปุ่ม “จองรอบนี้เลย” ได้ทันที',
  },
  {
    id: 'notif-bell',
    selector: '[data-tour-bell="true"]',
    badge: 'ขั้นตอนที่ 3 • เด้งแจ้งเตือน',
    title: 'แจ้งเตือนสถานะรถที่กระดิ่งนี้',
    description:
      'พอจองเสร็จ เว็บจะคอยเด้งแจ้งเตือนพร้อมเสียงเมื่อถึงคิว กำลังล้าง ล้างเสร็จพร้อมรับ หรือมีข้อความจากช่าง แยกเฉพาะคิวของคุณเท่านั้น',
  },
  {
    id: 'check-status',
    selector: '[data-tour-status="true"]',
    badge: 'ขั้นตอนที่ 4 • ครบจบที่เดียว',
    title: 'ดูสถานะ สแกนจ่าย และสะสมแต้ม',
    description:
      'เข้ามาดูความคืบหน้า สแกนจ่าย PromptPay ดูรูปตรวจสภาพรถก่อน-หลัง โหลดใบเสร็จ และเช็กแต้มสะสมล้างรถฟรีได้ตลอดจากปุ่มนี้ครับ',
  },
];

function findVisibleElement(selector: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const list = Array.from(document.querySelectorAll<HTMLElement>(selector));
  for (const el of list) {
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    if (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== 'none' &&
      style.visibility !== 'hidden'
    ) {
      return el;
    }
  }
  return null;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function BookingSpotlightTour({
  open,
  onClose,
  onOpen,
}: {
  open: boolean;
  onClose: () => void;
  onOpen: () => void;
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [showWelcomeBubble, setShowWelcomeBubble] = useState(false);

  // Show gentle non-blocking helper bubble for first-time visitors
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const seen = window.localStorage.getItem(TOUR_SEEN_KEY);
    if (seen) return;
    const t = setTimeout(() => {
      setShowWelcomeBubble(true);
    }, 1100);
    return () => clearTimeout(t);
  }, []);

  const markSeen = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(TOUR_SEEN_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const dismissWelcomeBubble = () => {
    setShowWelcomeBubble(false);
    markSeen();
  };

  const handleClose = useCallback(() => {
    markSeen();
    setShowWelcomeBubble(false);
    onClose();
  }, [markSeen, onClose]);

  const measureCurrent = useCallback(
    (idx: number, shouldScroll = true) => {
      const step = TOUR_STEPS[idx];
      if (!step) return;
      const el = findVisibleElement(step.selector);
      if (!el) {
        setRect(null);
        return;
      }

      if (shouldScroll) {
        const r = el.getBoundingClientRect();
        const inView = r.top >= 76 && r.bottom <= window.innerHeight - 90;
        if (!inView) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }

      const updateBox = () => {
        const b = el.getBoundingClientRect();
        const pad = 8;
        setRect({
          top: Math.max(8, b.top - pad),
          left: Math.max(8, b.left - pad),
          width: Math.min(window.innerWidth - 16, b.width + pad * 2),
          height: b.height + pad * 2,
        });
      };

      updateBox();
      setTimeout(updateBox, 320);
      setTimeout(updateBox, 600);
    },
    [],
  );

  useEffect(() => {
    if (!open) return;
    setShowWelcomeBubble(false);
    setStepIdx(0);
    measureCurrent(0, true);
  }, [open, measureCurrent]);

  useEffect(() => {
    if (!open) return;
    measureCurrent(stepIdx, true);

    const onReflow = () => measureCurrent(stepIdx, false);
    window.addEventListener('resize', onReflow);
    window.addEventListener('scroll', onReflow, { passive: true });
    return () => {
      window.removeEventListener('resize', onReflow);
      window.removeEventListener('scroll', onReflow);
    };
  }, [open, stepIdx, measureCurrent]);

  const currentStep = TOUR_STEPS[stepIdx] ?? TOUR_STEPS[0];
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  // Decide whether tooltip sits below or above the spotlighted element
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const placeBelow = rect ? rect.top + rect.height + 235 < viewportH : true;
  const tooltipTop = rect
    ? placeBelow
      ? Math.min(viewportH - 220, rect.top + rect.height + 14)
      : Math.max(16, rect.top - 225)
    : Math.max(80, viewportH / 2 - 110);

  return (
    <>
      {/* Gentle first-time visitor floating helper bubble */}
      <AnimatePresence>
        {showWelcomeBubble && !open && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className="fixed bottom-[82px] right-3 z-40 w-[calc(100vw-1.5rem)] max-w-xs lg:bottom-6 lg:right-6"
          >
            <div className="rounded-3xl border border-blue-200 bg-white/95 p-4 shadow-2xl backdrop-blur-md">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#1D4ED8] text-white shadow-sm">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#0F172A]">
                    เพิ่งเข้ามาจองครั้งแรกไหมครับ?
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    ให้ผมชี้จุดใช้งานแบบจับมือทำ 4 จุด ใช้เวลาแค่ 15 วินาทีครับ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={dismissWelcomeBubble}
                  aria-label="ปิดคำแนะนำ"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowWelcomeBubble(false);
                    onOpen();
                  }}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 text-xs font-bold text-white hover:bg-[#1E40AF]"
                >
                  <HelpCircle className="h-4 w-4" />
                  <span>พาชมวิธีจองเลย</span>
                </button>
                <button
                  type="button"
                  onClick={dismissWelcomeBubble}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  จองเองได้
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive Live Spotlight Overlay */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80]"
          >
            {/* Click backdrop to dismiss */}
            <div
              onClick={handleClose}
              className="fixed inset-0"
              style={{ backgroundColor: rect ? 'transparent' : 'rgba(15, 23, 42, 0.65)' }}
            />

            {/* Morphing Spotlight Cutout Ring */}
            {rect && (
              <motion.div
                initial={false}
                animate={{
                  top: rect.top,
                  left: rect.left,
                  width: rect.width,
                  height: rect.height,
                }}
                transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                className="pointer-events-none fixed rounded-3xl ring-4 ring-blue-400/90"
                style={{
                  boxShadow:
                    '0 0 0 9999px rgba(15, 23, 42, 0.66), 0 0 30px rgba(59, 130, 246, 0.55)',
                }}
              >
                {/* Bouncing hand indicator */}
                <motion.div
                  animate={{ y: [0, -7, 0] }}
                  transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute -right-2 -top-4 flex h-9 w-9 items-center justify-center rounded-full bg-[#1D4ED8] text-white shadow-lg ring-4 ring-white"
                >
                  <Hand className="h-4 w-4" />
                </motion.div>
              </motion.div>
            )}

            {/* Floating Interactive Coach Card */}
            <motion.div
              key={currentStep.id}
              initial={{ opacity: 0, y: 16, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              style={{ top: tooltipTop }}
              className="fixed left-1/2 z-[85] w-[calc(100vw-1.5rem)] max-w-md -translate-x-1/2 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#1D4ED8]">
                  <Sparkles className="h-3.5 w-3.5" />
                  {currentStep.badge}
                </span>
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  ข้าม
                </button>
              </div>

              <h3 className="mt-3 text-lg font-bold text-[#0F172A]">{currentStep.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {currentStep.description}
              </p>

              {/* Progress dots + Navigation */}
              <div className="mt-4 flex items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-1.5">
                  {TOUR_STEPS.map((s, idx) => (
                    <span
                      key={s.id}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        idx === stepIdx
                          ? 'w-6 bg-[#1D4ED8]'
                          : idx < stepIdx
                            ? 'w-2 bg-blue-300'
                            : 'w-2 bg-slate-200'
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {stepIdx > 0 && (
                    <button
                      type="button"
                      onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                      className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>ก่อนหน้า</span>
                    </button>
                  )}

                  {!isLast ? (
                    <button
                      type="button"
                      onClick={() => setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#1E40AF]"
                    >
                      <span>ต่อไป ({stepIdx + 1}/{TOUR_STEPS.length})</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleClose}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>เข้าใจแล้ว เริ่มจองเลย!</span>
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
