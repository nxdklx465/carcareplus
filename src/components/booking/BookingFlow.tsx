'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Banknote,
  Bike,
  Calendar,
  Camera,
  Car,
  CarFront,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  HelpCircle,
  Loader2,
  MessageCircle,
  Navigation,
  Phone,
  PhoneCall,
  QrCode,
  RotateCcw,
  Sparkles,
  Tag,
  Truck,
  User,
  Wrench,
} from 'lucide-react';
import {
  createBooking,
  findBookingsByPhoneOrCode,
  getAnnouncement,
  getDailyAvailability,
  getTodayLiveSnapshot,
  isSupabaseSchemaReady,
  listActiveServices,
  listClosedDates,
  listGalleryItems,
  subscribeBookingsRealtime,
  validatePromoCode,
} from '@/lib/client-store';
import { lookupCustomerWashPasses } from '@/lib/ops-store';
import {
  addDays,
  formatCurrency,
  formatThaiDate,
  getTodayBangkok,
  isValidThaiPhone,
  normalizePhone,
} from '@/lib/date-utils';
import { listMemberVehicles } from '@/lib/member-store';
import { listSavedVehicles, upsertSavedVehicle } from '@/lib/saved-vehicles';
import { SHOP_INFO, toTelHref } from '@/lib/shop-info';
import { getSupabaseSqlEditorUrl } from '@/lib/supabase';
import {
  CAR_TYPES,
  CAR_TYPE_LABELS,
  SERVICE_CATEGORY_LABELS,
  getServicePrice,
  isServiceAvailableForCarType,
  type Booking,
  type CarType,
  type ClosedDate,
  type DailyAvailability,
  type GalleryItem,
  type MemberVehicle,
  type PaymentMethod,
  type SavedVehicle,
  type ServiceCategory,
  type ServicePackage,
  type StoreAnnouncement,
  type TodayLiveSnapshot,
  type WashPass,
} from '@/types/booking';
import { AnnouncementBanner } from '../AnnouncementBanner';
import { useAuth } from '../AuthProvider';
import { BeforeAfterSlider, parseGalleryImages } from '../BeforeAfterSlider';
import { BookingSpotlightTour } from '../BookingSpotlightTour';
import {
  AnimatedCounter,
  LiveRadarDot,
  SILK_SPRING,
  SmoothStepBar,
  SNAPPY_SPRING,
  STAGGER_CONTAINER,
  STAGGER_ITEM,
  triggerHaptic,
} from '../MotionPrimitives';
import { useShop } from '../ShopProvider';
import { BookingTicket } from './BookingTicket';
import { PriceFaqModal } from './PriceFaqModal';
import { PromptPayPanel } from './PromptPayPanel';
import { ThaiCalendar } from './ThaiCalendar';

function CarIcon({ type, className = 'h-6 w-6' }: { type: CarType; className?: string }) {
  if (type === 'motorcycle') return <Bike className={className} />;
  if (type === 'pickup_van') return <Truck className={className} />;
  if (type === 'suv') return <Car className={className} />;
  return <CarFront className={className} />;
}

const SLIDE_VARIANTS = {
  enter: (dir: number) => ({
    x: dir >= 0 ? 28 : -28,
    opacity: 0,
    scale: 0.985,
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
    transition: SILK_SPRING,
  },
  exit: (dir: number) => ({
    x: dir >= 0 ? -24 : 24,
    opacity: 0,
    scale: 0.985,
    transition: { duration: 0.14, ease: [0.32, 0.72, 0, 1] as const },
  }),
};

export function BookingFlow() {
  const { shop: shopSettings } = useShop();
  const { member } = useAuth();
  const sqlEditorUrl = useMemo(() => getSupabaseSqlEditorUrl(), []);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [direction, setDirection] = useState(1);

  const [services, setServices] = useState<ServicePackage[]>([]);
  const [closedDates, setClosedDates] = useState<ClosedDate[]>([]);
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [announcement, setAnnouncement] = useState<StoreAnnouncement | null>(null);
  const [liveSnapshot, setLiveSnapshot] = useState<TodayLiveSnapshot | null>(null);
  const [supabaseReady, setSupabaseReady] = useState(true);
  const [initialLoading, setInitialLoading] = useState(true);

  const [savedVehicles, setSavedVehicles] = useState<SavedVehicle[]>([]);
  const [memberVehicles, setMemberVehicles] = useState<MemberVehicle[]>([]);
  const [lastBooking, setLastBooking] = useState<Booking | null>(null);

  // Booking answers
  const [carType, setCarType] = useState<CarType | null>(null);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [serviceCategoryFilter, setServiceCategoryFilter] = useState<'all' | ServiceCategory>('all');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayBangkok());
  const [showCustomCalendar, setShowCustomCalendar] = useState(false);
  const [availability, setAvailability] = useState<DailyAvailability | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);

  // Contact & optional extras
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [licensePlate, setLicensePlate] = useState('');
  const [carModel, setCarModel] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);

  // Payment, Promo & Wash Pass
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentSlipData, setPaymentSlipData] = useState('');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; discount: number; description: string } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [customerPasses, setCustomerPasses] = useState<WashPass[]>([]);
  const [selectedWashPassId, setSelectedWashPassId] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [priceFaqOpen, setPriceFaqOpen] = useState(false);
  const [welcomeBubbleVisible, setWelcomeBubbleVisible] = useState(false);

  const goToStep = (next: 1 | 2 | 3 | 4) => {
    triggerHaptic('light');
    setDirection(next >= step ? 1 : -1);
    setStep(next);
    setErrorMsg(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Initial load
  const loadInitialData = useCallback(async () => {
    try {
      const [svcList, closedList, ann, ready, gallery, snap] = await Promise.all([
        listActiveServices(),
        listClosedDates(),
        getAnnouncement(),
        isSupabaseSchemaReady(),
        listGalleryItems(),
        getTodayLiveSnapshot().catch(() => null),
      ]);
      setServices(svcList);
      setClosedDates(closedList);
      setAnnouncement(ann);
      setSupabaseReady(ready);
      setGalleryItems(gallery);
      if (snap) setLiveSnapshot(snap);
    } catch {
      // keep safe defaults
    } finally {
      setInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialData();
    setSavedVehicles(listSavedVehicles());
  }, [loadInitialData]);

  // Sync member profile & garage + fetch latest booking for 1-click Re-book
  useEffect(() => {
    const lookupPhone = member?.phone || savedVehicles[0]?.phone || '';
    if (member) {
      setCustomerName((prev) => prev || member.full_name);
      setCustomerPhone((prev) => prev || member.phone);
      void listMemberVehicles(member.id)
        .then((list) => setMemberVehicles(list))
        .catch(() => setMemberVehicles([]));
    } else {
      setMemberVehicles([]);
    }

    if (!lookupPhone) {
      setLastBooking(null);
      return;
    }
    let active = true;
    void findBookingsByPhoneOrCode({ phone: lookupPhone })
      .then((list) => {
        if (!active) return;
        const recent = list.find((b) => b.status !== 'cancelled') ?? null;
        setLastBooking(recent);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [member, savedVehicles]);

  // Live refresh of shop snapshot
  useEffect(() => {
    const unsub = subscribeBookingsRealtime(() => {
      void getTodayLiveSnapshot()
        .then((snap) => setLiveSnapshot(snap))
        .catch(() => {});
    });
    return () => unsub();
  }, []);

  // Load active Wash Passes for customer phone on Step 4
  useEffect(() => {
    const cleanPhone = normalizePhone(customerPhone);
    if (step !== 4 || !isValidThaiPhone(cleanPhone)) {
      setCustomerPasses([]);
      setSelectedWashPassId(null);
      return;
    }
    let active = true;
    const todayStr = getTodayBangkok();
    void lookupCustomerWashPasses(cleanPhone)
      .then((passes) => {
        if (!active) return;
        const usable = passes.filter(
          (p) =>
            p.is_active &&
            p.used_credits < p.total_credits &&
            (!p.expires_at || p.expires_at >= todayStr),
        );
        setCustomerPasses(usable);
        setSelectedWashPassId((prev) => (prev && usable.some((p) => p.id === prev) ? prev : null));
      })
      .catch(() => {
        if (active) setCustomerPasses([]);
      });
    return () => {
      active = false;
    };
  }, [step, customerPhone]);

  const selectedServices = useMemo(() => {
    const map = new Map(services.map((s) => [s.id, s]));
    return selectedServiceIds
      .map((id) => map.get(id))
      .filter((s): s is ServicePackage => Boolean(s));
  }, [services, selectedServiceIds]);

  const totalPrice = useMemo(() => {
    if (!carType || selectedServices.length === 0) return null;
    return selectedServices.reduce((sum, svc) => sum + getServicePrice(svc, carType), 0);
  }, [carType, selectedServices]);

  const totalDuration = useMemo(
    () => selectedServices.reduce((sum, svc) => sum + svc.duration_minutes, 0),
    [selectedServices],
  );

  const finalPrice = useMemo(() => {
    if (totalPrice === null) return null;
    if (selectedWashPassId && customerPasses.some((p) => p.id === selectedWashPassId)) return 0;
    const discount = appliedPromo?.discount ?? 0;
    return Math.max(0, totalPrice - discount);
  }, [totalPrice, appliedPromo, selectedWashPassId, customerPasses]);

  // Fetch time slots when entering Step 3 or changing date
  const fetchAvailability = useCallback(async (dateStr: string, durationMins: number) => {
    setLoadingSlots(true);
    setErrorMsg(null);
    try {
      const [availData, closedList] = await Promise.all([
        getDailyAvailability(dateStr, durationMins),
        listClosedDates(),
      ]);
      setAvailability(availData);
      setClosedDates(closedList);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถตรวจสอบคิวว่างได้');
    } finally {
      setLoadingSlots(false);
    }
  }, []);

  useEffect(() => {
    if (step === 3) {
      void fetchAvailability(selectedDate, totalDuration);
    }
  }, [step, selectedDate, totalDuration, fetchAvailability]);

  const handleToggleService = (svcId: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(svcId) ? prev.filter((id) => id !== svcId) : [...prev, svcId],
    );
    setSelectedTime(null);
    setAppliedPromo(null);
    setErrorMsg(null);
  };

  const handlePickSavedGarage = (veh: {
    car_type: CarType;
    car_model: string;
    license_plate: string;
    name?: string;
    phone?: string;
  }) => {
    setCarType(veh.car_type);
    setCarModel(veh.car_model);
    setLicensePlate(veh.license_plate);
    if (veh.name) setCustomerName(veh.name);
    if (veh.phone) setCustomerPhone(veh.phone);
    goToStep(2);
  };

  const handleRebookLastService = (veh: {
    car_type: CarType;
    car_model: string;
    license_plate: string;
    name?: string;
    phone?: string;
  }) => {
    setCarType(veh.car_type);
    setCarModel(veh.car_model);
    setLicensePlate(veh.license_plate);
    if (veh.name) setCustomerName(veh.name);
    if (veh.phone) setCustomerPhone(veh.phone);

    const activeIds = new Set(services.map((s) => s.id));
    const prevIds = (
      lastBooking?.service_ids && lastBooking.service_ids.length > 0
        ? lastBooking.service_ids
        : lastBooking?.service_id
          ? [lastBooking.service_id]
          : []
    ).filter((id) => activeIds.has(id));

    if (prevIds.length > 0) {
      setSelectedServiceIds(prevIds);
      setSelectedTime(null);
      goToStep(3);
    } else if (services.length > 0) {
      setSelectedServiceIds([services[0].id]);
      setSelectedTime(null);
      goToStep(3);
    } else {
      goToStep(2);
    }
  };

  const handleApplyPromo = async () => {
    if (totalPrice === null || !promoInput.trim()) return;
    setPromoError(null);
    setPromoLoading(true);
    try {
      const res = await validatePromoCode(promoInput, totalPrice);
      setAppliedPromo({
        code: res.promo.code,
        discount: res.discountAmount,
        description: res.promo.description,
      });
      setSelectedWashPassId(null);
    } catch (err) {
      setAppliedPromo(null);
      setPromoError(err instanceof Error ? err.message : 'ใช้โค้ดส่วนลดไม่ได้');
    } finally {
      setPromoLoading(false);
    }
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!carType || selectedServices.length === 0 || !selectedTime) return;

    const cleanName = customerName.trim();
    const cleanPhone = normalizePhone(customerPhone);
    if (cleanName.length < 2) {
      setErrorMsg('กรุณากรอกชื่อเล่นหรือชื่อของคุณอย่างน้อย 2 ตัวอักษร');
      return;
    }
    if (!isValidThaiPhone(cleanPhone)) {
      setErrorMsg('กรุณากรอกเบอร์โทรศัพท์มือถือ 9–10 หลักให้ถูกต้อง');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const created = await createBooking({
        carType,
        serviceIds: selectedServiceIds,
        bookingDate: selectedDate,
        timeSlot: selectedTime,
        customerName: cleanName,
        customerPhone: cleanPhone,
        licensePlate: licensePlate.trim(),
        carModel: carModel.trim(),
        customerNote: customerNote.trim(),
        paymentMethod: selectedWashPassId ? 'cash' : paymentMethod,
        paymentSlipData: !selectedWashPassId && paymentMethod === 'promptpay' ? paymentSlipData : '',
        promoCode: selectedWashPassId ? '' : appliedPromo?.code ?? '',
        washPassId: selectedWashPassId ?? undefined,
      });

      upsertSavedVehicle({
        nickname: cleanName,
        phone: cleanPhone,
        car_type: carType,
        car_model: carModel.trim(),
        license_plate: licensePlate.trim(),
      });

      triggerHaptic('success');
      setConfirmedBooking(created);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถจองคิวได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookAnother = () => {
    setConfirmedBooking(null);
    setCarType(null);
    setSelectedServiceIds([]);
    setSelectedTime(null);
    setPaymentMethod('cash');
    setPaymentSlipData('');
    setAppliedPromo(null);
    setPromoInput('');
    setSelectedWashPassId(null);
    setCustomerPasses([]);
    setCustomerNote('');
    setErrorMsg(null);
    goToStep(1);
  };

  const hasAccessories = useMemo(
    () => services.some((s) => s.category === 'accessories'),
    [services],
  );

  const visibleServices = useMemo(() => {
    return services.filter((s) => {
      if (carType && !isServiceAvailableForCarType(s, carType)) return false;
      if (serviceCategoryFilter !== 'all' && s.category !== serviceCategoryFilter) return false;
      return true;
    });
  }, [services, carType, serviceCategoryFilter]);

  // Automatically clear any selected service that doesn't apply to a newly chosen vehicle type
  useEffect(() => {
    if (!carType) return;
    const validIds = new Set(
      services.filter((s) => isServiceAvailableForCarType(s, carType)).map((s) => s.id),
    );
    setSelectedServiceIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [carType, services]);

  const todayStr = getTodayBangkok();
  const quickDates = useMemo(
    () => [
      { date: todayStr, label: 'วันนี้', sub: formatThaiDate(todayStr, 'short') },
      { date: addDays(todayStr, 1), label: 'พรุ่งนี้', sub: formatThaiDate(addDays(todayStr, 1), 'short') },
      { date: addDays(todayStr, 2), label: 'มะรืนนี้', sub: formatThaiDate(addDays(todayStr, 2), 'short') },
    ],
    [todayStr],
  );

  if (confirmedBooking) {
    return (
      <div className="mx-auto max-w-xl px-4 pb-28 pt-5 lg:pb-14">
        <BookingTicket
          booking={confirmedBooking}
          shopSettings={shopSettings}
          onBookAnother={handleBookAnother}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pb-32 pt-4 lg:pb-14 sm:pt-6">
      {announcement?.is_active && announcement.message.trim() && (
        <div className="mb-3">
          <AnnouncementBanner announcement={announcement} />
        </div>
      )}

      {!supabaseReady && sqlEditorUrl && (
        <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
          <p className="font-bold">ยังไม่ได้รันไฟล์ database.sql ใน Supabase</p>
          <a
            href={sqlEditorUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-block font-bold text-[#1D4ED8] underline"
          >
            เปิด Supabase SQL Editor
          </a>
        </div>
      )}

      {/* Minimal Live Status Header (Airy, Live Queue Count + Thumb-Friendly Map / Chat / Call) */}
      <div
        id="tour-live-bar"
        className="mb-4 flex flex-col gap-2.5 rounded-2xl border border-slate-200/90 bg-white px-4 py-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <LiveRadarDot
              colorClass={liveSnapshot?.isClosed ? 'bg-rose-500' : 'bg-emerald-500'}
            />
            <span className="truncate text-sm font-bold text-[#0F172A]">
              {liveSnapshot?.isClosed
                ? `วันนี้ร้านปิด (${liveSnapshot.closedReason || 'วันหยุด'}) • จองวันอื่นได้`
                : liveSnapshot?.nextAvailableSlot
                  ? `เปิดอยู่ • รอบว่างเร็วสุด ${liveSnapshot.nextAvailableSlot} น.`
                  : 'เปิดให้บริการ • จองคิวออนไลน์ได้เลย'}
            </span>
          </div>
          {liveSnapshot && !liveSnapshot.isClosed && (
            <p className="mt-0.5 pl-4 text-[11px] font-semibold text-slate-500 tabular-nums">
              {liveSnapshot.washingCount === 0 && liveSnapshot.pendingCount === 0
                ? 'หน้าร้านตอนนี้คิวว่าง พร้อมรับรถทันที'
                : `หน้าร้านตอนนี้: กำลังล้าง ${liveSnapshot.washingCount} คัน • รอคิว ${liveSnapshot.pendingCount} คัน`}
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 sm:flex sm:shrink-0 sm:items-center">
          {shopSettings.google_maps_url && (
            <a
              href={shopSettings.google_maps_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A] hover:bg-slate-100 sm:text-sm"
            >
              <Navigation className="h-4 w-4 text-[#1D4ED8]" />
              <span>แผนที่</span>
            </a>
          )}
          <a
            href={SHOP_INFO.messengerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-[#EFF6FF] px-3 py-2 text-xs font-bold text-[#1D4ED8] hover:bg-blue-100 sm:text-sm"
          >
            <MessageCircle className="h-4 w-4 text-[#1877F2]" />
            <span>แชทเพจ</span>
          </a>
          <a
            href={toTelHref(shopSettings.shop_phone)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 sm:text-sm tabular-nums"
          >
            <PhoneCall className="h-4 w-4 text-emerald-600" />
            <span>โทร</span>
          </a>
        </div>
      </div>

      {/* Main Conversational 1-Question-at-a-Time Card */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        {/* Top Progress + Back (Single clean step badge, zero redundancy) */}
        <div className="mb-5">
          <div className="flex items-center justify-between gap-2">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => goToStep((step - 1) as 1 | 2 | 3 | 4)}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>ย้อนกลับ</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3.5 py-1.5 text-xs font-bold text-[#1D4ED8] tabular-nums">
                <Sparkles className="h-3.5 w-3.5" />
                ขั้นตอนที่ {step} / 4
              </span>
            )}

            <div className="flex items-center gap-1.5">
              {!guideOpen && !welcomeBubbleVisible && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setPriceFaqOpen(true);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-slate-200 bg-[#F8FAFC] px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <Tag className="h-3.5 w-3.5 text-[#1D4ED8]" />
                    <span>ราคา / FAQ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (step !== 1) goToStep(1);
                      setGuideOpen(true);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-blue-200 bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#1D4ED8] hover:bg-blue-100"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    <span>คู่มือ</span>
                  </button>
                </>
              )}
              {step > 1 && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 tabular-nums">
                  ขั้นตอนที่ {step} / 4
                </span>
              )}
            </div>
          </div>

          {/* Liquid 120Hz 4-segment progress bar */}
          <SmoothStepBar step={step} total={4} />
        </div>

        {errorMsg && (
          <div className="mb-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-semibold text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        <AnimatePresence mode="wait" custom={direction}>
          {/* QUESTION 1: CAR TYPE */}
          {step === 1 && (
            <motion.div
              key="q-1"
              custom={direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              className="space-y-5"
            >
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                  รถของคุณเป็นแบบไหนครับ?
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  เลือกรถของคุณเพื่อดูบริการและราคา
                </p>
              </div>

              {/* Full-Clickable Saved Cars Cards + 1-Tap Re-book Last Service */}
              {(memberVehicles.length > 0 || savedVehicles.length > 0) && (
                <div className="rounded-2xl border-2 border-blue-200 bg-gradient-to-br from-[#EFF6FF] via-blue-50/70 to-white p-4 shadow-xs">
                  <p className="text-xs font-bold text-[#1D4ED8] sm:text-sm">
                    ⚡ รถที่บันทึกไว้ของคุณ (แตะที่การ์ดเพื่อจองทันที)
                  </p>
                  <div className="mt-2.5 space-y-2.5">
                    {(memberVehicles.length > 0
                      ? memberVehicles.map((v) => ({
                          id: v.id,
                          car_type: v.car_type,
                          car_model: v.car_model || v.label || CAR_TYPE_LABELS[v.car_type],
                          license_plate: v.license_plate,
                          name: member?.full_name,
                          phone: member?.phone,
                        }))
                      : savedVehicles.slice(0, 3).map((v) => ({
                          id: v.id,
                          car_type: v.car_type,
                          car_model: v.car_model || CAR_TYPE_LABELS[v.car_type],
                          license_plate: v.license_plate,
                          name: v.nickname,
                          phone: v.phone,
                        }))
                    ).map((veh) => (
                      <div
                        key={veh.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handlePickSavedGarage(veh)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handlePickSavedGarage(veh);
                          }
                        }}
                        className="group cursor-pointer rounded-2xl border border-blue-200 bg-white p-3.5 shadow-xs transition hover:border-[#1D4ED8] hover:shadow-md active:scale-[0.985]"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-white shadow-xs">
                              <CarIcon type={veh.car_type} className="h-5 w-5" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-[#0F172A]">
                                {veh.car_model}
                                {veh.license_plate ? ` • ${veh.license_plate}` : ' • ไม่ระบุทะเบียน'}
                              </p>
                              <p className="mt-0.5 text-xs font-medium text-slate-600">
                                {CAR_TYPE_LABELS[veh.car_type]}
                              </p>
                            </div>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-xl bg-[#EFF6FF] px-2.5 py-1.5 text-xs font-bold text-[#1D4ED8] group-hover:bg-[#1D4ED8] group-hover:text-white">
                            <span>เลือก</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </div>

                        {/* 1-Click Re-book Shortcut */}
                        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                          <span className="truncate text-[11px] font-medium text-slate-600">
                            {lastBooking
                              ? `ล่าสุด: ${lastBooking.service_name}`
                              : `จองด่วน: ${services[0]?.name ?? 'ล้างสี - ดูดฝุ่น'}`}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRebookLastService(veh);
                            }}
                            className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-[#0F172A] px-3 py-1 text-xs font-bold text-white shadow-xs hover:bg-[#1D4ED8]"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>จองบริการเดิมซ้ำ</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4 Big Crystal-Clear Car Buttons */}
              <motion.div
                id="tour-car-grid"
                variants={STAGGER_CONTAINER}
                initial="hidden"
                animate="show"
                className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              >
                {CAR_TYPES.map((item) => {
                  const selected = carType === item.id;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      data-motion="true"
                      variants={STAGGER_ITEM}
                      whileHover={{ y: -3, scale: 1.01 }}
                      whileTap={{ scale: 0.965 }}
                      transition={SNAPPY_SPRING}
                      onClick={() => {
                        setCarType(item.id);
                        goToStep(2);
                      }}
                      className={`contain-card group flex min-h-[104px] items-center gap-4 rounded-2xl border p-4 text-left transition-colors ${
                        item.id === 'motorcycle' ? 'sm:col-span-2' : ''
                      } ${
                        selected
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] ring-2 ring-[#1D4ED8]/20'
                          : 'border-slate-200 bg-[#F8FAFC] hover:border-[#1D4ED8] hover:bg-white hover:shadow-sm'
                      }`}
                    >
                      <span
                        className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl transition-all duration-200 group-hover:scale-105 ${
                          selected
                            ? 'bg-[#1D4ED8] text-white'
                            : 'bg-white text-[#1D4ED8] shadow-xs group-hover:bg-[#1D4ED8] group-hover:text-white'
                        }`}
                      >
                        <CarIcon type={item.id} className="h-7 w-7" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-base font-bold text-[#0F172A]">{item.label}</p>
                        <p className="mt-0.5 text-xs text-slate-500">เช่น {item.examples}</p>
                      </div>
                      <ArrowRight className="h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-[#1D4ED8]" />
                    </motion.button>
                  );
                })}
              </motion.div>

              {false && shopSettings.loyalty_enabled && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-[#F8FAFC] px-4 py-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Award className="h-4 w-4 text-[#1D4ED8]" />
                    สะสมครบ {shopSettings.loyalty_target} ครั้ง ล้างรถฟรี 1 ครั้ง
                  </span>
                  <Link href="/status" className="font-bold text-[#1D4ED8] hover:underline">
                    เช็กคิว/แต้ม →
                  </Link>
                </div>
              )}
            </motion.div>
          )}

          {/* QUESTION 2: SERVICE SELECTION */}
          {step === 2 && carType && (
            <motion.div
              key="q-2"
              custom={direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              className="space-y-4"
            >
              <div>
                <p className="text-xs font-bold text-[#1D4ED8]">
                  รถที่เลือก: {CAR_TYPE_LABELS[carType]}
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A]">
                  วันนี้ให้ดูแลอะไรดีครับ?
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  แตะเลือกบริการที่ต้องการ (เลือกได้มากกว่า 1 อย่าง)
                </p>
              </div>

              {hasAccessories && (
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'ทั้งหมด' },
                      { id: 'carcare', label: SERVICE_CATEGORY_LABELS.carcare },
                      { id: 'accessories', label: SERVICE_CATEGORY_LABELS.accessories },
                    ] as const
                  ).map((cat) => {
                    const active = serviceCategoryFilter === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          setServiceCategoryFilter(cat.id);
                        }}
                        className={`relative min-h-[38px] rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                          active
                            ? 'border-[#1D4ED8] text-white'
                            : 'border-slate-200 bg-[#F8FAFC] text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="booking-service-cat-pill"
                            transition={SNAPPY_SPRING}
                            className="absolute inset-0 rounded-[11px] bg-[#1D4ED8]"
                          />
                        )}
                        <span className="relative z-10">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {initialLoading ? (
                <div className="flex items-center justify-center py-10 text-sm text-slate-500">
                  <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D4ED8]" />
                  กำลังโหลดรายการบริการ...
                </div>
              ) : (
                <motion.div
                  variants={STAGGER_CONTAINER}
                  initial="hidden"
                  animate="show"
                  className="space-y-2.5"
                >
                  {visibleServices.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] p-6 text-center text-sm text-slate-500">
                      ยังไม่มีบริการที่เปิดรับสำหรับ {CAR_TYPE_LABELS[carType]} ในหมวดหมู่นี้
                    </div>
                  ) : visibleServices.map((svc) => {
                    const checked = selectedServiceIds.includes(svc.id);
                    const price = getServicePrice(svc, carType);
                    return (
                      <motion.button
                        key={svc.id}
                        type="button"
                        data-motion="true"
                        variants={STAGGER_ITEM}
                        whileHover={{ y: -1.5 }}
                        whileTap={{ scale: 0.975 }}
                        transition={SNAPPY_SPRING}
                        onClick={() => {
                          triggerHaptic('light');
                          handleToggleService(svc.id);
                        }}
                        className={`contain-card flex w-full items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-colors ${
                          checked
                            ? 'border-[#1D4ED8] bg-[#EFF6FF] ring-2 ring-[#1D4ED8]/20'
                            : 'border-slate-200 bg-[#F8FAFC] hover:border-slate-300 hover:bg-white'
                        }`}
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <motion.span
                            animate={checked ? { scale: [0.75, 1.15, 1] } : { scale: 1 }}
                            transition={{ type: 'spring', stiffness: 520, damping: 20 }}
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                              checked
                                ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                                : 'border-slate-300 bg-white text-transparent'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </motion.span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-base font-bold text-[#0F172A]">{svc.name}</span>
                              {svc.category === 'accessories' && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                                  <Wrench className="h-2.5 w-2.5" /> ประดับยนต์
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500 line-clamp-1">
                              {svc.description} • ประมาณ {svc.duration_minutes} นาที
                            </p>
                          </div>
                        </div>

                        <span className="shrink-0 text-lg font-bold text-[#1D4ED8] tabular-nums">
                          ฿<AnimatedCounter value={price} format={formatCurrency} />
                        </span>
                      </motion.button>
                    );
                  })}
                </motion.div>
              )}

              {/* Primary Next Button */}
              <div className="pt-2">
                <motion.button
                  type="button"
                  data-motion="true"
                  whileTap={selectedServices.length > 0 ? { scale: 0.98 } : undefined}
                  disabled={selectedServices.length === 0}
                  onClick={() => goToStep(3)}
                  className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 text-base font-bold text-white shadow-sm hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                >
                  {selectedServices.length > 0 && totalPrice !== null ? (
                    <>
                      <span>
                        ไปเลือกวันและเวลา ({selectedServices.length} รายการ • ฿
                        <AnimatedCounter value={totalPrice} format={formatCurrency} />)
                      </span>
                      <ArrowRight className="h-5 w-5" />
                    </>
                  ) : (
                    <span>แตะเลือกบริการอย่างน้อย 1 อย่าง</span>
                  )}
                </motion.button>
              </div>
            </motion.div>
          )}

          {/* QUESTION 3: DATE & TIME */}
          {step === 3 && carType && selectedServices.length > 0 && (
            <motion.div
              key="q-3"
              custom={direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              className="space-y-5"
            >
              <div>
                <p className="text-xs font-bold text-[#1D4ED8]">
                  {selectedServices.map((s) => s.name).join(' + ')} (~{totalDuration} นาที)
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A]">
                  สะดวกมาวันไหน กี่โมงครับ?
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  เลือกวัน แล้วแตะเวลาที่ขึ้นสีเขียวว่า “ว่าง” เพื่อไปหน้าสุดท้ายทันที
                </p>
              </div>

              {/* Super Simple Quick Date Pills */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {quickDates.map((d) => {
                  const active = selectedDate === d.date && !showCustomCalendar;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        setSelectedDate(d.date);
                        setSelectedTime(null);
                        setShowCustomCalendar(false);
                      }}
                      className={`relative flex min-h-[60px] flex-col items-center justify-center rounded-2xl border px-3 py-2 transition-colors ${
                        active
                          ? 'border-[#1D4ED8] text-white shadow-xs'
                          : 'border-slate-200 bg-[#F8FAFC] text-[#0F172A] hover:bg-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="booking-quick-date-pill"
                          transition={SNAPPY_SPRING}
                          className="absolute inset-0 rounded-[15px] bg-[#1D4ED8]"
                        />
                      )}
                      <span className="relative z-10 text-sm font-bold">{d.label}</span>
                      <span
                        className={`relative z-10 text-[11px] ${active ? 'text-blue-100' : 'text-slate-500'}`}
                      >
                        {d.sub}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    setShowCustomCalendar((v) => !v);
                  }}
                  className={`flex min-h-[60px] flex-col items-center justify-center rounded-2xl border px-3 py-2 transition-colors ${
                    showCustomCalendar
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'border-slate-200 bg-[#F8FAFC] text-[#0F172A] hover:bg-white'
                  }`}
                >
                  <Calendar className="h-4 w-4" />
                  <span className="mt-0.5 text-xs font-bold">เลือกวันอื่น</span>
                </button>
              </div>

              <AnimatePresence initial={false}>
                {showCustomCalendar && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.98 }}
                    transition={SILK_SPRING}
                    className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3"
                  >
                    <ThaiCalendar
                      selectedDate={selectedDate}
                      closedDates={closedDates}
                      closedWeekdays={shopSettings.closed_weekdays}
                      onSelectDate={(nextDate) => {
                        triggerHaptic('light');
                        setSelectedDate(nextDate);
                        setSelectedTime(null);
                        setShowCustomCalendar(false);
                      }}
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Available Time Slots */}
              <div>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
                    <Clock className="h-4 w-4 text-[#1D4ED8]" />
                    <span>รอบเวลาวันที่ {formatThaiDate(selectedDate, 'long')}</span>
                  </p>
                  {availability &&
                    !availability.isClosed &&
                    (availability.maxBookingsPerDay ?? 0) > 0 && (
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 tabular-nums">
                        เหลือโควตาวันนี้{' '}
                        {Math.max(
                          0,
                          (availability.maxBookingsPerDay ?? 0) -
                            (availability.dailyBookedCount ?? 0),
                        )}
                        /{availability.maxBookingsPerDay} คัน
                      </span>
                    )}
                </div>

                {loadingSlots ? (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="skeleton-shimmer h-[72px] rounded-2xl border border-slate-100" />
                    ))}
                  </div>
                ) : availability?.isClosed ? (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center">
                    <p className="text-base font-bold text-rose-800">
                      {(availability.maxBookingsPerDay ?? 0) > 0 &&
                      (availability.dailyBookedCount ?? 0) >= (availability.maxBookingsPerDay ?? 0)
                        ? 'คิววันนี้เต็มครบโควตาแล้วครับ'
                        : 'วันนี้ร้านปิดให้บริการครับ'}
                    </p>
                    <p className="mt-1 text-xs text-rose-700">
                      {availability.closedReason || 'วันหยุดร้าน'} — กดเลือก “พรุ่งนี้” หรือวันอื่นด้านบนได้เลย
                    </p>
                  </div>
                ) : (
                  <motion.div
                    key={selectedDate}
                    variants={STAGGER_CONTAINER}
                    initial="hidden"
                    animate="show"
                    className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
                  >
                    {(availability?.slots ?? []).map((slot) => {
                      const isAvailable = slot.status === 'available';
                      const isSelected = selectedTime === slot.time;
                      return (
                        <motion.button
                          key={slot.time}
                          type="button"
                          data-motion="true"
                          variants={STAGGER_ITEM}
                          disabled={!isAvailable}
                          whileHover={isAvailable ? { y: -2, scale: 1.015 } : undefined}
                          whileTap={isAvailable ? { scale: 0.955 } : undefined}
                          transition={SNAPPY_SPRING}
                          onClick={() => {
                            setSelectedTime(slot.time);
                            goToStep(4);
                          }}
                          className={`contain-card flex min-h-[72px] flex-col items-center justify-center rounded-2xl border px-3 py-3 text-center transition-colors ${
                            isSelected
                              ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] ring-2 ring-[#1D4ED8]/20'
                              : isAvailable
                                ? 'border-emerald-200 bg-emerald-50/40 text-[#0F172A] hover:border-[#1D4ED8] hover:bg-[#EFF6FF]'
                                : 'cursor-not-allowed border-slate-100 bg-slate-100/70 text-slate-400'
                          }`}
                        >
                          <span className="text-lg font-bold tabular-nums">{slot.time} น.</span>
                          <span
                            className={`mt-0.5 text-xs font-bold ${
                              isAvailable ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          >
                            {isAvailable
                              ? `ว่าง ${slot.remaining} คิว`
                              : slot.status === 'past'
                                ? 'เลยเวลา'
                                : 'เต็มแล้ว'}
                          </span>
                        </motion.button>
                      );
                    })}
                  </motion.div>
                )}
              </div>
            </motion.div>
          )}

          {/* QUESTION 4: NAME & PHONE -> DONE! */}
          {step === 4 && carType && selectedServices.length > 0 && selectedTime && (
            <motion.form
              key="q-4"
              custom={direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              onSubmit={handleConfirmBooking}
              className="space-y-4"
            >
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                  ขอชื่อกับเบอร์โทรไว้ติดต่อครับ
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  กรอกแค่ 2 ช่องนี้แล้วกดยืนยัน รับบัตรคิวทันที ไม่ต้องมัดจำ
                </p>
              </div>

              {/* Clean Compact Booking Summary */}
              <div className="rounded-2xl border border-blue-200 bg-[#EFF6FF]/70 p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#0F172A]">
                      {selectedServices.map((s) => s.name).join(' + ')}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {CAR_TYPE_LABELS[carType]} • {formatThaiDate(selectedDate, 'short')} เวลา{' '}
                      <strong className="text-[#1D4ED8]">{selectedTime} น.</strong>
                    </p>
                  </div>
                  <p className="text-xl font-bold text-[#1D4ED8] tabular-nums">
                    ฿{formatCurrency(finalPrice ?? totalPrice ?? 0)}
                  </p>
                </div>
              </div>

              {/* 2 Essential Fields */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                    ชื่อเล่น / ชื่อของคุณ *
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="เช่น พี่บอย, คุณเอ"
                      className="min-h-[52px] w-full rounded-2xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                    เบอร์โทรศัพท์ *
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      required
                      inputMode="numeric"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="เช่น 0812345678"
                      className="min-h-[52px] w-full rounded-2xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-4 text-base font-bold tabular-nums text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Active Wash Pass Redemption (auto-detected by phone number) */}
              {customerPasses.length > 0 && (
                <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3.5">
                  <p className="text-sm font-bold text-emerald-900">
                    🎟️ คุณมีแพ็กเกจเหมาล้างรถพร้อมใช้งาน!
                  </p>
                  <div className="space-y-2">
                    {customerPasses.map((pass) => {
                      const remaining = pass.total_credits - pass.used_credits;
                      const isSelected = selectedWashPassId === pass.id;
                      return (
                        <label
                          key={pass.id}
                          className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border bg-white px-3.5 py-2.5 transition ${
                            isSelected ? 'border-emerald-500 ring-2 ring-emerald-200' : 'border-emerald-200/80'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#0F172A]">{pass.package_name}</p>
                            <p className="text-xs font-semibold text-emerald-700">
                              คงเหลือ {remaining}/{pass.total_credits} ครั้ง • ติ๊กเพื่อใช้สิทธิ์ 1 ครั้ง (฿0)
                            </p>
                          </div>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              triggerHaptic('light');
                              setSelectedWashPassId(e.target.checked ? pass.id : null);
                              if (e.target.checked) setAppliedPromo(null);
                            }}
                            className="h-5 w-5 shrink-0 accent-emerald-600"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Simple Payment Method Choice */}
              {shopSettings.promptpay_enabled && (finalPrice ?? 0) > 0 && (
                <div className="space-y-2.5">
                  <p className="text-sm font-bold text-[#0F172A]">วิธีชำระเงิน</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        setPaymentMethod('cash');
                      }}
                      className={`relative flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 text-sm font-bold transition-colors ${
                        paymentMethod === 'cash'
                          ? 'border-[#1D4ED8] text-[#1D4ED8]'
                          : 'border-slate-200 bg-[#F8FAFC] text-slate-600'
                      }`}
                    >
                      {paymentMethod === 'cash' && (
                        <motion.span
                          layoutId="booking-payment-pill"
                          transition={SNAPPY_SPRING}
                          className="absolute inset-0 rounded-[15px] bg-[#EFF6FF]"
                        />
                      )}
                      <Banknote className="relative z-10 h-4 w-4" />
                      <span className="relative z-10">จ่ายหน้าร้าน</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        setPaymentMethod('promptpay');
                      }}
                      className={`relative flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 text-sm font-bold transition-colors ${
                        paymentMethod === 'promptpay'
                          ? 'border-[#1D4ED8] text-[#1D4ED8]'
                          : 'border-slate-200 bg-[#F8FAFC] text-slate-600'
                      }`}
                    >
                      {paymentMethod === 'promptpay' && (
                        <motion.span
                          layoutId="booking-payment-pill"
                          transition={SNAPPY_SPRING}
                          className="absolute inset-0 rounded-[15px] bg-[#EFF6FF]"
                        />
                      )}
                      <QrCode className="relative z-10 h-4 w-4" />
                      <span className="relative z-10">สแกนจ่ายตอนนี้</span>
                    </button>
                  </div>

                  {paymentMethod === 'promptpay' && (
                    <PromptPayPanel
                      promptpayId={shopSettings.promptpay_id}
                      promptpayName={shopSettings.promptpay_name}
                      amount={finalPrice ?? totalPrice ?? 0}
                      slipDataUrl={paymentSlipData}
                      onSlipChange={setPaymentSlipData}
                      onError={setErrorMsg}
                      compact
                    />
                  )}
                </div>
              )}

              {/* Optional Details Accordion (keeps form clean & unintimidating!) */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#F8FAFC]">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    setShowOptionalDetails((v) => !v);
                  }}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-slate-600"
                >
                  <span>รายละเอียดเพิ่มเติม: ทะเบียนรถ / รุ่นรถ / โค้ดส่วนลด / หมายเหตุ (ไม่บังคับ)</span>
                  <motion.span
                    animate={{ rotate: showOptionalDetails ? 180 : 0 }}
                    transition={SNAPPY_SPRING}
                    className="shrink-0"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </motion.span>
                </button>

                <AnimatePresence initial={false}>
                {showOptionalDetails && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={SILK_SPRING}
                    className="space-y-3 border-t border-slate-200/80 p-4"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        value={licensePlate}
                        onChange={(e) => setLicensePlate(e.target.value)}
                        placeholder="ทะเบียนรถ เช่น กข 1234"
                        className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                      />
                      <input
                        type="text"
                        value={carModel}
                        onChange={(e) => setCarModel(e.target.value)}
                        placeholder="รุ่นรถ/สี เช่น Civic สีขาว"
                        className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                      />
                    </div>

                    <input
                      type="text"
                      value={customerNote}
                      onChange={(e) => setCustomerNote(e.target.value)}
                      placeholder="หมายเหตุถึงช่าง เช่น เน้นขจัดคราบแมลงด้านหน้า"
                      className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                    />

                    {/* Promo Code */}
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Tag className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={promoInput}
                          onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                          placeholder="กรอกโค้ดส่วนลด (ถ้ามี)"
                          className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm font-bold uppercase text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={promoLoading || !promoInput.trim()}
                        onClick={() => void handleApplyPromo()}
                        className="min-h-[44px] rounded-xl bg-[#0F172A] px-4 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        {promoLoading ? 'เช็ก...' : 'ใช้โค้ด'}
                      </button>
                    </div>
                    {appliedPromo && (
                      <p className="text-xs font-bold text-emerald-700">
                        ✅ ใช้โค้ด {appliedPromo.code} ลด ฿{formatCurrency(appliedPromo.discount)} แล้ว
                      </p>
                    )}
                    {promoError && <p className="text-xs font-semibold text-rose-600">{promoError}</p>}
                  </motion.div>
                )}
                </AnimatePresence>
              </div>

              {/* Big Confirm Button */}
              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 text-lg font-bold text-white shadow-md hover:bg-[#1E40AF] disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-5 w-5" />
                )}
                <span>
                  {submitting
                    ? 'กำลังบันทึกคิว...'
                    : `ยืนยันจองคิวเลย (฿${formatCurrency(finalPrice ?? totalPrice ?? 0)})`}
                </span>
              </button>

              <p className="text-center text-[11px] leading-relaxed text-slate-400">
                การกดยืนยันถือว่ายอมรับ{' '}
                <Link href="/privacy" className="font-semibold text-slate-600 underline hover:text-[#1D4ED8]">
                  เงื่อนไขการจองและนโยบายความเป็นส่วนตัว (PDPA)
                </Link>
              </p>
            </motion.form>
          )}
        </AnimatePresence>
      </div>

      {/* Optional Shop Gallery (only shown if owner uploaded real photos, neatly below Step 1) */}
      {step === 1 && galleryItems.length > 0 && (
        <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center gap-2">
            <Camera className="h-4 w-4 text-[#1D4ED8]" />
            <h2 className="text-base font-bold text-[#0F172A]">ผลงานจริงจากทางร้าน</h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {galleryItems.slice(0, 4).map((item) => {
              const parsed = parseGalleryImages(item.image_data);
              return (
                <div key={item.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-[#F8FAFC]">
                  {parsed.beforeUrl ? (
                    <BeforeAfterSlider
                      beforeUrl={parsed.beforeUrl}
                      afterUrl={parsed.afterUrl}
                      alt={item.title}
                      className="aspect-[16/10] rounded-none"
                    />
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={parsed.afterUrl} alt={item.title} className="h-40 w-full object-cover" />
                  )}
                  <div className="px-3 py-2.5">
                    <p className="truncate text-xs font-bold text-[#0F172A]">{item.title}</p>
                    {item.description && (
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">{item.description}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Mobile Floating Next Button on Step 2 when services selected */}
      <AnimatePresence>
        {step === 2 && selectedServices.length > 0 && totalPrice !== null && (
          <motion.div
            initial={{ y: 28, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 28, opacity: 0, scale: 0.96 }}
            transition={SNAPPY_SPRING}
            className="gpu-layer fixed inset-x-3 bottom-[74px] z-30 rounded-2xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md lg:hidden"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  เลือกแล้ว {selectedServices.length} บริการ • ~{totalDuration} นาที
                </p>
                <p className="text-base font-bold text-[#1D4ED8] tabular-nums">
                  ฿<AnimatedCounter value={totalPrice} format={formatCurrency} />
                </p>
              </div>
              <motion.button
                type="button"
                data-motion="true"
                whileTap={{ scale: 0.95 }}
                onClick={() => goToStep(3)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white shadow-xs"
              >
                <span>ไปเลือกเวลา</span>
                <ArrowRight className="h-4 w-4" />
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <BookingSpotlightTour
        open={guideOpen}
        onOpen={() => {
          if (step !== 1) goToStep(1);
          setGuideOpen(true);
        }}
        onClose={() => setGuideOpen(false)}
        onWelcomeBubbleChange={setWelcomeBubbleVisible}
      />

      <PriceFaqModal
        open={priceFaqOpen}
        onClose={() => setPriceFaqOpen(false)}
        services={services}
        shop={shopSettings}
      />
    </div>
  );
}
