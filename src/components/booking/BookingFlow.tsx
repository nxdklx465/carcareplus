'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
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
  Loader2,
  MessageCircle,
  Navigation,
  Phone,
  QrCode,
  RotateCcw,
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
  getWeekdayIndex,
  isValidThaiPhone,
  normalizePhone,
} from '@/lib/date-utils';
import { listMemberVehicles } from '@/lib/member-store';
import { listSavedVehicles, upsertSavedVehicle } from '@/lib/saved-vehicles';
import { SHOP_INFO } from '@/lib/shop-info';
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
import {
  AnimatedCounter,
  LiveRadarDot,
  SILK_SPRING,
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

function formatShortClosedReason(reason?: string | null): string {
  const clean = (reason ?? '').trim();
  if (!clean) return 'วันหยุดร้าน';
  const match = clean.match(/ทุกวัน[ก-๙]+/);
  if (match) return `หยุด${match[0]}`;
  return clean.replace(/[()]/g, '').trim();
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
  const [hasPickedDateManually, setHasPickedDateManually] = useState(false);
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
  const [priceFaqOpen, setPriceFaqOpen] = useState(false);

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

  const closedDateSet = useMemo(
    () => new Set(closedDates.map((c) => c.closed_date)),
    [closedDates],
  );

  const isDateClosed = useCallback(
    (dateStr: string) =>
      closedDateSet.has(dateStr) ||
      (shopSettings.closed_weekdays ?? []).includes(getWeekdayIndex(dateStr)),
    [closedDateSet, shopSettings.closed_weekdays],
  );

  // Auto-jump to the nearest open day if today is a weekly/special closed day (unless customer picked manually)
  useEffect(() => {
    if (hasPickedDateManually || initialLoading) return;
    if (!isDateClosed(selectedDate)) return;
    for (let offset = 1; offset <= 14; offset += 1) {
      const candidate = addDays(todayStr, offset);
      if (!isDateClosed(candidate)) {
        setSelectedDate(candidate);
        setSelectedTime(null);
        break;
      }
    }
  }, [hasPickedDateManually, initialLoading, isDateClosed, selectedDate, todayStr]);

  const minPriceByCarType = useMemo(() => {
    const result: Partial<Record<CarType, number>> = {};
    for (const ct of CAR_TYPES) {
      let min: number | null = null;
      for (const svc of services) {
        if (!isServiceAvailableForCarType(svc, ct.id)) continue;
        const p = getServicePrice(svc, ct.id);
        if (min === null || p < min) min = p;
      }
      if (min !== null) result[ct.id] = min;
    }
    return result;
  }, [services]);

  const heroShopPhoto = useMemo(() => {
    if (galleryItems.length === 0) return '';
    const parsed = parseGalleryImages(galleryItems[0].image_data);
    return parsed.afterUrl || parsed.beforeUrl || '';
  }, [galleryItems]);

  const quickDates = useMemo(
    () =>
      [0, 1, 2].map((offset) => {
        const date = addDays(todayStr, offset);
        return {
          date,
          label: offset === 0 ? 'วันนี้' : offset === 1 ? 'พรุ่งนี้' : 'มะรืนนี้',
          sub: formatThaiDate(date, 'short'),
          closed: isDateClosed(date),
        };
      }),
    [todayStr, isDateClosed],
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
            className="mt-1 inline-block font-bold text-[#EA580C] underline"
          >
            เปิด Supabase SQL Editor
          </a>
        </div>
      )}

      {/* Authentic Shop Identity Header (shown on Step 1 so first-time visitors recognize the real shop) */}
      {step === 1 && (
        <div className="relative mb-4 overflow-hidden rounded-2xl bg-[#111111] text-white">
          {heroShopPhoto && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={heroShopPhoto}
                alt={shopSettings.shop_name}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#111111] via-[#111111]/85 to-[#111111]/45" />
            </>
          )}
          <div className="relative z-10 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-white">
                  <LiveRadarDot
                    colorClass={
                      initialLoading && !liveSnapshot
                        ? 'bg-neutral-400'
                        : liveSnapshot?.isClosed
                          ? 'bg-rose-400'
                          : 'bg-emerald-400'
                    }
                  />
                  {initialLoading && !liveSnapshot
                    ? 'กำลังเช็กคิวหน้าร้าน...'
                    : liveSnapshot?.isClosed
                      ? `วันนี้ปิด • ${formatShortClosedReason(liveSnapshot.closedReason)}`
                      : liveSnapshot?.nextAvailableSlot
                        ? `เปิดอยู่ • รอบว่างเร็วสุด ${liveSnapshot.nextAvailableSlot} น.`
                        : 'เปิดให้บริการ'}
                </span>
                {liveSnapshot && !liveSnapshot.isClosed && (
                  <span className="text-[11px] font-medium text-neutral-300 tabular-nums">
                    {liveSnapshot.washingCount === 0 && liveSnapshot.pendingCount === 0
                      ? 'คิวหน้าร้านว่าง พร้อมรับรถ'
                      : `กำลังล้าง ${liveSnapshot.washingCount} • รอ ${liveSnapshot.pendingCount} คัน`}
                  </span>
                )}
              </div>
              <h1 className="mt-2 truncate text-lg font-bold tracking-tight text-white sm:text-xl">
                {shopSettings.shop_name}
              </h1>
              <p className="mt-0.5 text-xs text-neutral-300">
                {shopSettings.business_hours_text}{' '}
                <span className="whitespace-nowrap">• จองฟรี ไม่ต้องมัดจำ</span>
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setPriceFaqOpen(true);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-[#111111] hover:bg-neutral-100"
              >
                <Tag className="h-3.5 w-3.5 text-[#EA580C]" />
                <span>ดูราคา</span>
              </button>
              {shopSettings.google_maps_url && (
                <a
                  href={shopSettings.google_maps_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20"
                >
                  <Navigation className="h-3.5 w-3.5 text-[#F97316]" />
                  <span>แผนที่</span>
                </a>
              )}
              <a
                href={SHOP_INFO.messengerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden min-h-[38px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20 sm:inline-flex"
              >
                <MessageCircle className="h-3.5 w-3.5 text-neutral-200" />
                <span>แชทเพจ</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Compact Live Status Strip on Steps 2-4 */}
      {step > 1 && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-neutral-200 bg-white px-3.5 py-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <LiveRadarDot
              colorClass={
                initialLoading && !liveSnapshot
                  ? 'bg-neutral-400'
                  : liveSnapshot?.isClosed
                    ? 'bg-rose-500'
                    : 'bg-emerald-500'
              }
            />
            <span className="truncate text-xs font-bold text-[#111111] sm:text-sm">
              {initialLoading && !liveSnapshot
                ? 'กำลังเช็กคิวหน้าร้าน...'
                : liveSnapshot?.isClosed
                  ? `วันนี้ปิด (${formatShortClosedReason(liveSnapshot.closedReason)}) • จองล่วงหน้าได้`
                  : liveSnapshot?.nextAvailableSlot
                    ? `เปิดอยู่ • ว่างเร็วสุด ${liveSnapshot.nextAvailableSlot} น.`
                    : 'เปิดให้บริการ • จองคิวได้เลย'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setPriceFaqOpen(true);
            }}
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl border border-neutral-200 bg-neutral-50 px-2.5 text-xs font-bold text-[#111111] hover:bg-neutral-100"
          >
            <Tag className="h-3.5 w-3.5 text-[#EA580C]" />
            <span>ดูราคา</span>
          </button>
        </div>
      )}

      {/* Main Clean 4-Step Booking Card */}
      <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs sm:p-7">
        {/* Clear Labeled 4-Step Header */}
        <div className="mb-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => goToStep((step - 1) as 1 | 2 | 3 | 4)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-xs font-bold text-[#111111] hover:bg-neutral-100"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>ย้อนกลับ</span>
              </button>
            ) : (
              <span className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
                จองคิวออนไลน์ • ไม่ต้องมัดจำ
              </span>
            )}
            <span className="text-xs font-bold text-neutral-500 tabular-nums">
              ขั้นที่ {step} จาก 4
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { num: 1, label: '1. เลือกรถ' },
                { num: 2, label: '2. บริการ' },
                { num: 3, label: '3. วันเวลา' },
                { num: 4, label: '4. ยืนยัน' },
              ] as const
            ).map((s) => {
              const done = step > s.num;
              const current = step === s.num;
              return (
                <div key={s.num} className="space-y-1.5">
                  <div
                    className={`h-1.5 w-full rounded-full transition-colors ${
                      current ? 'bg-[#EA580C]' : done ? 'bg-[#111111]' : 'bg-neutral-200'
                    }`}
                  />
                  <p
                    className={`truncate text-[11px] font-bold ${
                      current
                        ? 'text-[#EA580C]'
                        : done
                          ? 'text-[#111111]'
                          : 'text-neutral-400'
                    }`}
                  >
                    {s.label}
                  </p>
                </div>
              );
            })}
          </div>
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
                <h2 className="text-xl font-bold tracking-tight text-[#111111] sm:text-2xl">
                  เลือกประเภทรถของคุณ
                </h2>
                <p className="mt-1 text-sm text-neutral-500">
                  แตะเลือกรถเพื่อดูรายการบริการและราคาชัดเจน
                </p>
              </div>

              {/* Clean Compact Saved Cars Strip */}
              {(memberVehicles.length > 0 || savedVehicles.length > 0) && (
                <div className="rounded-2xl border border-neutral-800 bg-[#111111] p-4 text-white">
                  <p className="text-xs font-bold text-[#F97316]">
                    รถที่คุณเคยบันทึกไว้ (แตะเพื่อจองไว)
                  </p>
                  <div className="mt-2.5 space-y-2">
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
                        className="flex items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 transition hover:border-[#EA580C] hover:bg-white/10"
                      >
                        <button
                          type="button"
                          onClick={() => handlePickSavedGarage(veh)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EA580C] text-white">
                            <CarIcon type={veh.car_type} className="h-5 w-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-white">
                              {veh.car_model}
                              {veh.license_plate ? ` • ${veh.license_plate}` : ''}
                            </p>
                            <p className="truncate text-xs text-neutral-400">
                              {CAR_TYPE_LABELS[veh.car_type]}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRebookLastService(veh)}
                          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-bold text-[#111111] hover:bg-[#EA580C] hover:text-white"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>จองซ้ำ</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Crisp Automotive Vehicle Cards */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {CAR_TYPES.map((item) => {
                  const selected = carType === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setCarType(item.id);
                        goToStep(2);
                      }}
                      className={`group flex min-h-[88px] items-center gap-3.5 rounded-2xl border p-4 text-left transition-colors ${
                        item.id === 'motorcycle' ? 'sm:col-span-2' : ''
                      } ${
                        selected
                          ? 'border-[#EA580C] bg-[#FFF7ED] ring-1 ring-[#EA580C]'
                          : 'border-neutral-200 bg-white hover:border-[#111111] hover:bg-neutral-50'
                      }`}
                    >
                      <span
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-colors ${
                          selected
                            ? 'bg-[#EA580C] text-white'
                            : 'bg-[#111111] text-white group-hover:bg-[#EA580C]'
                        }`}
                      >
                        <CarIcon type={item.id} className="h-6 w-6" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <p className="text-base font-bold text-[#111111]">{item.label}</p>
                          {minPriceByCarType[item.id] !== undefined && (
                            <span className="rounded-md bg-[#FFF7ED] px-1.5 py-0.5 text-[11px] font-bold text-[#C2410C] tabular-nums">
                              เริ่ม ฿{formatCurrency(minPriceByCarType[item.id]!)}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-neutral-500">เช่น {item.examples}</p>
                      </div>
                      <ArrowRight className="h-5 w-5 shrink-0 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#111111]" />
                    </button>
                  );
                })}
              </div>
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
                <p className="text-xs font-bold text-[#EA580C]">
                  รถที่เลือก: {CAR_TYPE_LABELS[carType]}
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#111111]">
                  เลือกบริการที่ต้องการ
                </h2>
                <p className="mt-0.5 text-sm text-neutral-500">
                  แตะเลือกรายการที่ต้องการ (เลือกพร้อมกันได้หลายอย่าง)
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
                        className={`min-h-[38px] rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                          active
                            ? 'border-[#111111] bg-[#111111] text-white'
                            : 'border-neutral-200 bg-neutral-50 text-neutral-600 hover:bg-neutral-100'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {initialLoading ? (
                <div className="flex items-center justify-center py-10 text-sm text-neutral-500">
                  <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#EA580C]" />
                  กำลังโหลดรายการบริการ...
                </div>
              ) : (
                <div className="space-y-2.5">
                  {visibleServices.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-neutral-200 bg-neutral-50 p-6 text-center text-sm text-neutral-500">
                      ยังไม่มีบริการที่เปิดรับสำหรับ {CAR_TYPE_LABELS[carType]} ในหมวดหมู่นี้
                    </div>
                  ) : visibleServices.map((svc) => {
                    const checked = selectedServiceIds.includes(svc.id);
                    const price = getServicePrice(svc, carType);
                    return (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          handleToggleService(svc.id);
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-colors ${
                          checked
                            ? 'border-[#EA580C] bg-[#FFF7ED] ring-1 ring-[#EA580C]'
                            : 'border-neutral-200 bg-white hover:border-neutral-400'
                        }`}
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                              checked
                                ? 'border-[#EA580C] bg-[#EA580C] text-white'
                                : 'border-neutral-300 bg-white text-transparent'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-base font-bold text-[#111111]">{svc.name}</span>
                              {svc.category === 'accessories' && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-700">
                                  <Wrench className="h-2.5 w-2.5" /> ประดับยนต์
                                </span>
                              )}
                            </div>
                            {svc.description && (
                              <p className="mt-1 text-xs leading-relaxed text-neutral-600 line-clamp-2">
                                {svc.description}
                              </p>
                            )}
                            <span className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold text-neutral-600 tabular-nums">
                              <Clock className="h-3 w-3 text-[#EA580C]" />
                              ประมาณ {svc.duration_minutes} นาที
                            </span>
                          </div>
                        </div>

                        <span className="shrink-0 text-lg font-extrabold text-[#EA580C] tabular-nums">
                          ฿<AnimatedCounter value={price} format={formatCurrency} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Primary Next Button (hidden on mobile once the floating bar appears so there is never a duplicate CTA) */}
              <div className={selectedServices.length > 0 ? 'hidden pt-2 lg:block' : 'pt-2'}>
                <button
                  type="button"
                  disabled={selectedServices.length === 0}
                  onClick={() => goToStep(3)}
                  className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#EA580C] px-5 text-base font-bold text-white shadow-sm hover:bg-[#C2410C] disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-400"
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
                </button>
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
                <p className="text-xs font-bold text-[#EA580C]">
                  {selectedServices.map((s) => s.name).join(' + ')} (~{totalDuration} นาที)
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#111111]">
                  เลือกวันและเวลา
                </h2>
                <p className="mt-0.5 text-sm text-neutral-500">
                  เลือกวัน แล้วแตะรอบเวลาที่ว่างเพื่อไปขั้นตอนสุดท้าย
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
                        setHasPickedDateManually(true);
                        setSelectedDate(d.date);
                        setSelectedTime(null);
                        setShowCustomCalendar(false);
                      }}
                      className={`flex min-h-[60px] flex-col items-center justify-center rounded-2xl border px-3 py-2 transition-colors ${
                        active
                          ? 'border-[#111111] bg-[#111111] text-white'
                          : d.closed
                            ? 'border-rose-200 bg-rose-50/70 text-rose-700 hover:border-rose-300'
                            : 'border-neutral-200 bg-white text-[#111111] hover:border-neutral-400'
                      }`}
                    >
                      <span className="flex items-center gap-1 text-sm font-bold">
                        <span>{d.label}</span>
                        {d.closed && (
                          <span
                            className={`rounded px-1 py-0.2 text-[10px] font-bold ${
                              active ? 'bg-rose-500 text-white' : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            ปิด
                          </span>
                        )}
                      </span>
                      <span
                        className={`text-[11px] ${
                          active
                            ? 'text-neutral-300'
                            : d.closed
                              ? 'text-rose-500'
                              : 'text-neutral-500'
                        }`}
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
                  className={`flex min-h-[58px] flex-col items-center justify-center rounded-2xl border px-3 py-2 transition-colors ${
                    showCustomCalendar
                      ? 'border-[#EA580C] bg-[#FFF7ED] text-[#EA580C]'
                      : 'border-neutral-200 bg-white text-[#111111] hover:border-neutral-400'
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
                    className="rounded-2xl border border-neutral-200 bg-[#FAFAF9] p-3"
                  >
                    <ThaiCalendar
                      selectedDate={selectedDate}
                      closedDates={closedDates}
                      closedWeekdays={shopSettings.closed_weekdays}
                      onSelectDate={(nextDate) => {
                        triggerHaptic('light');
                        setHasPickedDateManually(true);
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
                  <p className="flex items-center gap-1.5 text-sm font-bold text-[#111111]">
                    <Clock className="h-4 w-4 text-[#EA580C]" />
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
                              ? 'border-[#EA580C] bg-[#FFF7ED] text-[#EA580C] ring-1 ring-[#EA580C]'
                              : isAvailable
                                ? 'border-neutral-200 bg-white text-[#111111] hover:border-[#111111] hover:bg-neutral-50'
                                : 'cursor-not-allowed border-neutral-100 bg-neutral-100/80 text-neutral-400'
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
                <h2 className="text-2xl font-bold tracking-tight text-[#111111]">
                  กรอกชื่อและเบอร์โทรเพื่อยืนยันคิว
                </h2>
                <p className="mt-0.5 text-sm text-neutral-500">
                  กรอกแค่ 2 ช่องนี้แล้วกดยืนยัน รับบัตรคิวทันที ไม่ต้องมัดจำ
                </p>
              </div>

              {/* Clean Matte Carbon Booking Summary */}
              <div className="rounded-2xl bg-[#111111] p-4 text-sm text-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-white">
                      {selectedServices.map((s) => s.name).join(' + ')}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-300">
                      {CAR_TYPE_LABELS[carType]} • {formatThaiDate(selectedDate, 'short')} เวลา{' '}
                      <strong className="text-[#F97316]">{selectedTime} น.</strong>
                    </p>
                  </div>
                  <p className="text-2xl font-extrabold text-[#F97316] tabular-nums">
                    ฿{formatCurrency(finalPrice ?? totalPrice ?? 0)}
                  </p>
                </div>
              </div>

              {/* 2 Essential Fields */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-[#111111]">
                    ชื่อเล่น / ชื่อของคุณ *
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="เช่น พี่บอย, คุณเอ"
                      className="min-h-[52px] w-full rounded-xl border border-neutral-300 bg-white pl-11 pr-4 text-base font-semibold text-[#111111] placeholder:font-normal placeholder:text-neutral-400 outline-none focus:border-[#111111]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-bold text-[#111111]">
                    เบอร์โทรศัพท์ *
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="tel"
                      required
                      inputMode="numeric"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="เช่น 0812345678"
                      className="min-h-[52px] w-full rounded-xl border border-neutral-300 bg-white pl-11 pr-4 text-base font-semibold tabular-nums text-[#111111] placeholder:font-normal placeholder:text-neutral-400 outline-none focus:border-[#111111]"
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
                  <p className="text-sm font-bold text-[#111111]">วิธีชำระเงิน</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        setPaymentMethod('cash');
                      }}
                      className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 text-sm font-bold transition-colors ${
                        paymentMethod === 'cash'
                          ? 'border-[#111111] bg-[#111111] text-white'
                          : 'border-neutral-200 bg-neutral-50 text-neutral-600'
                      }`}
                    >
                      <Banknote className="h-4 w-4" />
                      <span>จ่ายหน้าร้าน</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        setPaymentMethod('promptpay');
                      }}
                      className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 text-sm font-bold transition-colors ${
                        paymentMethod === 'promptpay'
                          ? 'border-[#111111] bg-[#111111] text-white'
                          : 'border-neutral-200 bg-neutral-50 text-neutral-600'
                      }`}
                    >
                      <QrCode className="h-4 w-4" />
                      <span>สแกนจ่ายตอนนี้</span>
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
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#EA580C] px-6 text-lg font-bold text-white shadow-md hover:bg-[#C2410C] disabled:opacity-60"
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
        <section className="mt-5 rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="mb-3 flex items-center gap-2">
            <Camera className="h-4 w-4 text-[#EA580C]" />
            <h2 className="text-base font-bold text-[#111111]">ผลงานจริงจากทางร้าน</h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {galleryItems.slice(0, 4).map((item) => {
              const parsed = parseGalleryImages(item.image_data);
              return (
                <div key={item.id} className="overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50">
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
                    <p className="truncate text-xs font-bold text-[#111111]">{item.title}</p>
                    {item.description && (
                      <p className="mt-0.5 truncate text-[11px] text-neutral-500">{item.description}</p>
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
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="gpu-layer fixed inset-x-3 bottom-[74px] z-30 rounded-2xl bg-[#111111] px-4 py-3 text-white shadow-xl lg:hidden"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-neutral-300">
                  เลือกแล้ว {selectedServices.length} บริการ • ~{totalDuration} นาที
                </p>
                <p className="text-lg font-extrabold text-[#F97316] tabular-nums">
                  ฿<AnimatedCounter value={totalPrice} format={formatCurrency} />
                </p>
              </div>
              <button
                type="button"
                onClick={() => goToStep(3)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#EA580C] px-5 text-sm font-bold text-white hover:bg-[#C2410C]"
              >
                <span>ไปเลือกเวลา</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <PriceFaqModal
        open={priceFaqOpen}
        onClose={() => setPriceFaqOpen(false)}
        services={services}
        shop={shopSettings}
      />
    </div>
  );
}
