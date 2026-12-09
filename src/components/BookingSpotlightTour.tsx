'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Banknote,
  BellRing,
  Calendar,
  CarFront,
  Check,
  CheckCircle2,
  Clock,
  Hand,
  HelpCircle,
  QrCode,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

const TOUR_SEEN_KEY = 'lek_carcare_detailed_guide_seen_v2';

type GuideVisualKey = 'none' | 'step2_services' | 'step3_datetime' | 'step4_confirm';

interface DetailedTourStep {
  id: string;
  selector?: string;
  badge: string;
  title: string;
  description: string;
  tips: string[];
  visual?: GuideVisualKey;
}

const DETAILED_STEPS: DetailedTourStep[] = [
  {
    id: 'live-bar',
    selector: '#tour-live-bar',
    badge: '1/7 • เช็กสถานะร้าน',
    title: 'เช็กว่าร้านเปิดไหม & รอบว่างเร็วสุด',
    description:
      'แถบด้านบนนี้จะอัปเดตสดตลอดเวลา บอกทันทีว่าร้านเปิดอยู่ไหม และคิวว่างเร็วสุดวันนี้กี่โมงครับ',
    tips: [
      'จุดสีเขียว = ร้านเปิดปกติ พร้อมบอกรอบว่างเร็วสุด',
      'จุดสีแดง = วันหยุดร้าน (ยังกดจองล่วงหน้าวันอื่นได้)',
      'กดปุ่ม “แผนที่” เพื่อนำทาง Google Maps หรือกด “โทร” หาร้านได้ทันที',
    ],
  },
  {
    id: 'car-type',
    selector: '#tour-car-grid',
    badge: '2/7 • เลือกรถของคุณ',
    title: 'แตะเลือกขนาดรถ (พาไปขั้นต่อไปอัตโนมัติ)',
    description:
      'ราคาค่าล้างรถและประดับยนต์จะคิดตามขนาดรถครับ แค่แตะที่กล่องรถของคุณ 1 ครั้ง ระบบจะพาไปหน้าเลือกบริการให้เองเลย',
    tips: [
      'ไม่แน่ใจขนาดรถ? ดูตัวอย่างรุ่นรถใต้ชื่อ เช่น Yaris = เก๋งเล็ก, Civic = เก๋งใหญ่, CR-V = SUV',
      'ถ้าเคยจองหรือสมัครสมาชิกไว้ จะมีปุ่ม “ใช้รถที่บันทึกไว้” ให้กดข้ามได้ทันที',
    ],
  },
  {
    id: 'services',
    badge: '3/7 • เลือกบริการ',
    title: 'ติ๊กเลือกบริการที่ต้องการ (เลือกได้หลายอย่าง)',
    description:
      'ระบบจะแสดงราคาจริงตามรถที่คุณเลือกไว้ พร้อมเวลาที่ใช้โดยประมาณ แตะติ๊กได้ทั้งล้างรถและประดับยนต์ในคิวเดียวครับ',
    tips: [
      'แตะเลือกกี่รายการก็ได้ (เช่น ล้างสี-ดูดฝุ่น + ขัดโคมไฟหน้า) ระบบจะบวกราคาและเวลาให้เอง',
      'เลือกครบแล้วกดปุ่มสีน้ำเงิน “ไปเลือกวันและเวลา” ด้านล่างได้เลย',
    ],
    visual: 'step2_services',
  },
  {
    id: 'datetime',
    badge: '4/7 • เลือกวันและเวลา',
    title: 'กดเลือกวัน แล้วแตะรอบสีเขียวที่ “ว่าง”',
    description:
      'เลือกวันได้ง่ายๆ จากปุ่ม “วันนี้ / พรุ่งนี้ / มะรืนนี้” หรือกด “เลือกวันอื่น” เพื่อเปิดปฏิทิน แล้วแตะเวลาที่สะดวกครับ',
    tips: [
      'ปุ่มสีเขียว = รอบนี้ยังว่างอยู่ แตะปุ๊บจะพาไปหน้ายืนยันทันที',
      'ปุ่มสีเทา = รอบนี้เต็มแล้วหรือเลยเวลามาแล้ว (กดไม่ได้)',
      'ถ้าบริการใช้เวลานาน ระบบจะเช็กช่องว่างต่อเนื่องให้เอง ป้องกันคิวชน',
    ],
    visual: 'step3_datetime',
  },
  {
    id: 'confirm-pay',
    badge: '5/7 • กรอกข้อมูล & ชำระเงิน',
    title: 'กรอกแค่ “ชื่อ + เบอร์โทร” แล้วกดยืนยันจบ!',
    description:
      'หน้าสุดท้ายบังคับกรอกแค่ชื่อเล่นและเบอร์โทรเท่านั้น ไม่ต้องโอนมัดจำก็จองคิวได้ทันทีครับ',
    tips: [
      'เลือกได้ว่าจะ “จ่ายหน้าร้าน” (เงินสด) หรือ “สแกนจ่าย PromptPay” พร้อมแนบสลิป',
      'อยากใส่ทะเบียนรถ / รุ่นรถ / โค้ดส่วนลด / หมายเหตุถึงช่าง กดเปิดตรง “รายละเอียดเพิ่มเติม” ได้',
      'ถ้ามีแพ็กเกจเหมาล้างรถ (Wash Pass) ระบบจะขึ้นกล่องให้ติ๊กใช้สิทธิ์ฟรี ฿0 อัตโนมัติ',
    ],
    visual: 'step4_confirm',
  },
  {
    id: 'status-loyalty',
    selector: '[data-tour-status="true"]',
    badge: '6/7 • เช็กสถานะ & แต้มสะสม',
    title: 'ดูสถานะรถสด, รูปก่อน-หลัง, ใบเสร็จ และแจ้งเตือนฟรี',
    description:
      'หลังจองเสร็จ คุณจะได้บัตรคิวพร้อม QR Code และสามารถกดเข้ามาดูความคืบหน้าได้ตลอดจากปุ่ม “เช็กคิว / เช็กสถานะ” นี้ครับ',
    tips: [
      'เห็นสดๆ ว่ารถอยู่ขั้นไหน (รอรับบริการ → กำลังล้าง → เสร็จพร้อมรับรถ) + ชื่อช่างที่ดูแล',
      'ดูรูปตรวจสภาพรถ ก่อน-หลังล้าง, โหลดใบเสร็จ PNG, และให้ดาวรีวิวหลังรับรถได้',
      'เปลี่ยนใจ? กดเลื่อนวัน/เวลา หรือยกเลิกคิวเองได้ฟรี (ล่วงหน้าอย่างน้อย 2 ชม.)',
    ],
  },
  {
    id: 'notif-bell',
    selector: '[data-tour-bell="true"]',
    badge: '7/7 • แจ้งเตือนแบบ IG & สมาชิก',
    title: 'กระดิ่งแจ้งเตือนสด + เข้าสู่ระบบด้วย Google ฟรี',
    description:
      'กดที่กระดิ่งนี้เพื่อดูแจ้งเตือนย้อนหลังและเปิดแจ้งเตือนเด้งบนมือถือครับ เมื่อรถกำลังล้างหรือล้างเสร็จ เว็บจะเด้งบอกพร้อมเสียงทันที',
    tips: [
      'แจ้งเตือนแยกเฉพาะคิวของคุณคนเดียว ไม่ปนกับลูกค้าคนอื่น',
      'แนะนำกด “เข้าสู่ระบบ” ด้วยปุ่ม Google (ฟรี ไม่ต้องจำรหัส) เพื่อจำรถข้ามเครื่องและเช็กแต้มอัตโนมัติ',
    ],
  },
];

function findVisibleElement(selector?: string): HTMLElement | null {
  if (!selector || typeof document === 'undefined') return null;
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

function StepMiniVisual({ kind }: { kind?: GuideVisualKey }) {
  if (!kind || kind === 'none') return null;

  if (kind === 'step2_services') {
    return (
      <div className="mt-3 space-y-1.5 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-2.5 text-xs">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#1D4ED8] bg-[#EFF6FF] px-3 py-2">
          <span className="inline-flex min-w-0 items-center gap-2 font-bold text-[#0F172A]">
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-white">
              <Check className="h-3 w-3" />
            </span>
            <span className="break-words">ล้างสี - ดูดฝุ่น (~45 นาที)</span>
          </span>
          <span className="shrink-0 font-bold text-[#1D4ED8]">฿220</span>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-500">
          <span className="inline-flex min-w-0 items-center gap-2">
            <span className="h-4 w-4 shrink-0 rounded-full border border-slate-300" />
            <span className="break-words">ขัดโคมไฟหน้า + เคลือบใส</span>
          </span>
          <span className="shrink-0 font-semibold">฿550</span>
        </div>
      </div>
    );
  }

  if (kind === 'step3_datetime') {
    return (
      <div className="mt-3 space-y-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-2.5 text-xs">
        <div className="grid grid-cols-3 gap-1.5 text-center font-bold">
          <span className="rounded-lg bg-[#1D4ED8] py-1.5 text-white">วันนี้</span>
          <span className="rounded-lg border border-slate-200 bg-white py-1.5 text-slate-600">
            พรุ่งนี้
          </span>
          <span className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white py-1.5 text-slate-600">
            <Calendar className="h-3 w-3" /> อื่นๆ
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-lg border border-slate-200 bg-slate-100 py-1.5 text-slate-400">
            <p className="font-bold">09:30</p>
            <p className="text-[10px]">เต็มแล้ว</p>
          </div>
          <div className="rounded-lg border border-emerald-300 bg-emerald-50 py-1.5 text-emerald-800 ring-2 ring-emerald-200">
            <p className="font-bold">10:30 น.</p>
            <p className="text-[10px] font-bold">ว่าง 2 คิว</p>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 py-1.5 text-emerald-700">
            <p className="font-bold">11:30 น.</p>
            <p className="text-[10px]">ว่าง 2 คิว</p>
          </div>
        </div>
      </div>
    );
  }

  if (kind === 'step4_confirm') {
    return (
      <div className="mt-3 space-y-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-2.5 text-xs">
        <div className="grid grid-cols-2 gap-1.5">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-600">
            <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>ชื่อเล่น *</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-600">
            <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>เบอร์โทร *</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5 font-bold">
          <span className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#1D4ED8] bg-[#EFF6FF] py-1.5 text-[#1D4ED8]">
            <Banknote className="h-3.5 w-3.5 shrink-0" /> จ่ายหน้าร้าน
          </span>
          <span className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white py-1.5 text-slate-600">
            <QrCode className="h-3.5 w-3.5 shrink-0" /> PromptPay
          </span>
        </div>
      </div>
    );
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
  onWelcomeBubbleChange,
}: {
  open: boolean;
  onClose: () => void;
  onOpen: () => void;
  onWelcomeBubbleChange?: (visible: boolean) => void;
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [showWelcomeBubble, setShowWelcomeBubble] = useState(false);

  useEffect(() => {
    onWelcomeBubbleChange?.(showWelcomeBubble);
  }, [showWelcomeBubble, onWelcomeBubbleChange]);

  // Gentle helper bubble only for brand-new visitors
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.localStorage.getItem(TOUR_SEEN_KEY)) return;
    const t = setTimeout(() => setShowWelcomeBubble(true), 1200);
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

  const handleClose = useCallback(() => {
    markSeen();
    setShowWelcomeBubble(false);
    onClose();
  }, [markSeen, onClose]);

  const measureStep = useCallback((idx: number, shouldScroll = true) => {
    const step = DETAILED_STEPS[idx];
    if (!step?.selector) {
      setRect(null);
      return;
    }

    const el = findVisibleElement(step.selector);
    if (!el) {
      setRect(null);
      return;
    }

    if (shouldScroll) {
      const r = el.getBoundingClientRect();
      // Keep spotlighted element in upper half so mobile Bottom Sheet never covers it
      const inUpperSafeZone = r.top >= 68 && r.bottom <= window.innerHeight * 0.55;
      if (!inUpperSafeZone) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    const update = () => {
      const b = el.getBoundingClientRect();
      const pad = 6;
      setRect({
        top: Math.max(6, b.top - pad),
        left: Math.max(6, b.left - pad),
        width: Math.min(window.innerWidth - 12, b.width + pad * 2),
        height: b.height + pad * 2,
      });
    };

    update();
    setTimeout(update, 300);
    setTimeout(update, 580);
  }, []);

  useEffect(() => {
    if (!open) return;
    setShowWelcomeBubble(false);
    setStepIdx(0);
    measureStep(0, true);
  }, [open, measureStep]);

  useEffect(() => {
    if (!open) return;
    measureStep(stepIdx, true);

    const onReflow = () => measureStep(stepIdx, false);
    window.addEventListener('resize', onReflow);
    window.addEventListener('scroll', onReflow, { passive: true });
    return () => {
      window.removeEventListener('resize', onReflow);
      window.removeEventListener('scroll', onReflow);
    };
  }, [open, stepIdx, measureStep]);

  const currentStep = DETAILED_STEPS[stepIdx] ?? DETAILED_STEPS[0];
  const isLast = stepIdx === DETAILED_STEPS.length - 1;

  // If the spotlight target is at the bottom (e.g. mobile bottom nav), dock the card near top; otherwise crisp centered Bottom Sheet!
  const targetIsNearBottom =
    rect !== null &&
    typeof window !== 'undefined' &&
    rect.top > window.innerHeight * 0.62;

  return (
    <>
      {/* Gentle first-visit helper bubble (centered inset-x-4 on mobile, bottom-right on desktop) */}
      <AnimatePresence>
        {showWelcomeBubble && !open && (
          <div className="pointer-events-none fixed inset-x-4 bottom-[82px] z-40 flex justify-center lg:left-auto lg:right-6 lg:bottom-6 lg:block">
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              className="pointer-events-auto w-full max-w-sm rounded-3xl border border-blue-200 bg-white/95 p-4 shadow-2xl backdrop-blur-md"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#1D4ED8] text-white shadow-sm">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-bold text-[#0F172A]">
                    เพิ่งเคยใช้ครั้งแรกไหมครับ?
                  </p>
                  <p className="mt-0.5 break-words text-xs leading-relaxed text-slate-600">
                    เปิดคู่มือสอนแบบละเอียดทีละขั้น (ตั้งแต่เลือกรถ จ่ายเงิน จนถึงเช็กคิวและแจ้งเตือน)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowWelcomeBubble(false);
                    markSeen();
                  }}
                  aria-label="ปิดคำแนะนำ"
                  className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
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
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 text-xs font-bold text-white hover:bg-[#1E40AF]"
                >
                  <HelpCircle className="h-4 w-4 shrink-0" />
                  <span>ดูวิธีใช้อย่างละเอียด</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowWelcomeBubble(false);
                    markSeen();
                  }}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  ข้าม
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Detailed 7-Step Interactive Spotlight Modal */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80]"
          >
            <div
              onClick={handleClose}
              className="fixed inset-0"
              style={{
                backgroundColor: rect ? 'transparent' : 'rgba(15, 23, 42, 0.72)',
              }}
            />

            {/* Morphing Spotlight Ring when pointing at live DOM target */}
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
                className="pointer-events-none fixed rounded-2xl ring-4 ring-blue-400"
                style={{
                  boxShadow:
                    '0 0 0 9999px rgba(15, 23, 42, 0.70), 0 0 28px rgba(59, 130, 246, 0.55)',
                }}
              >
                <motion.div
                  animate={{ y: [0, -6, 0] }}
                  transition={{ duration: 1.05, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute -right-2 -top-3 flex h-8 w-8 items-center justify-center rounded-full bg-[#1D4ED8] text-white shadow-lg ring-4 ring-white"
                >
                  <Hand className="h-4 w-4" />
                </motion.div>
              </motion.div>
            )}

            {/*
              Non-transforming centering shell: uses inset-x-4 (left: 16px; right: 16px)
              so Framer Motion's y/scale animation on the inner card NEVER breaks centering
              or pushes the card off the right edge of mobile screens!
            */}
            <div
              className={`pointer-events-none fixed inset-x-4 z-[85] flex justify-center ${
                !rect
                  ? 'inset-y-4 items-center'
                  : targetIsNearBottom
                    ? 'top-4 items-start'
                    : 'bottom-4 items-end'
              }`}
            >
              <motion.div
                key={currentStep.id}
                initial={{ opacity: 0, y: 18, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 420, damping: 25 }}
                className="pointer-events-auto max-h-[78vh] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#1D4ED8]">
                    {stepIdx === 1 ? (
                      <CarFront className="h-3.5 w-3.5 shrink-0" />
                    ) : stepIdx === 5 ? (
                      <Award className="h-3.5 w-3.5 shrink-0" />
                    ) : stepIdx === 6 ? (
                      <BellRing className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{currentStep.badge}</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>ปิด</span>
                  </button>
                </div>

                <h3 className="mt-2.5 break-words text-base font-bold leading-snug text-[#0F172A] sm:text-lg">
                  {currentStep.title}
                </h3>
                <p className="mt-1 break-words text-xs leading-relaxed text-slate-600 sm:text-sm">
                  {currentStep.description}
                </p>

                {/* Visual Mini-UI Example for Step 2, 3, 4 */}
                <StepMiniVisual kind={currentStep.visual} />

                {/* Detailed Bullet Tips */}
                <ul className="mt-3 space-y-1.5 rounded-2xl bg-[#F8FAFC] p-3 text-xs text-slate-700">
                  {currentStep.tips.map((tip, i) => (
                    <li key={i} className="flex items-start gap-2 break-words leading-relaxed">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span className="min-w-0 flex-1 break-words">{tip}</span>
                    </li>
                  ))}
                </ul>

                {/* Step Dots */}
                <div className="mt-3.5 flex items-center justify-center gap-1.5">
                  {DETAILED_STEPS.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setStepIdx(idx)}
                      aria-label={`ไปยังขั้นตอนที่ ${idx + 1}`}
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

                {/* Prev / Next Action Buttons (always 100% visible inside card on any mobile width) */}
                <div className="mt-3 flex items-center gap-2">
                  {stepIdx > 0 && (
                    <button
                      type="button"
                      onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <ArrowLeft className="h-4 w-4 shrink-0" />
                      <span>ก่อนหน้า</span>
                    </button>
                  )}

                  {!isLast ? (
                    <button
                      type="button"
                      onClick={() => setStepIdx((i) => Math.min(DETAILED_STEPS.length - 1, i + 1))}
                      className="inline-flex min-h-[44px] flex-[1.4] items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 text-sm font-bold text-white shadow-xs hover:bg-[#1E40AF]"
                    >
                      <span>ถัดไป ({stepIdx + 1}/{DETAILED_STEPS.length})</span>
                      <ArrowRight className="h-4 w-4 shrink-0" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleClose}
                      className="inline-flex min-h-[44px] flex-[1.4] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-xs hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>เข้าใจหมดแล้ว เริ่มจองเลย!</span>
                    </button>
                  )}
                </div>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
