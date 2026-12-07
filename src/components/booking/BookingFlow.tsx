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
  BookmarkCheck,
  CalendarClock,
  Camera,
  Car,
  CarFront,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Droplets,
  HelpCircle,
  Loader2,
  LogIn,
  MapPin,
  MessageSquareText,
  Navigation,
  Phone,
  PhoneCall,
  QrCode,
  SearchCheck,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Truck,
  User,
  Wrench,
} from 'lucide-react';
import {
  createBooking,
  getAnnouncement,
  getDailyAvailability,
  getDataMode,
  getLoyaltySummaryByPhone,
  getTodayLiveSnapshot,
  isSupabaseSchemaReady,
  listActiveServices,
  listClosedDates,
  listGalleryItems,
  subscribeBookingsRealtime,
  validatePromoCode,
} from '@/lib/client-store';
import {
  formatCurrency,
  formatThaiDate,
  getTodayBangkok,
  isValidThaiPhone,
} from '@/lib/date-utils';
import { INITIAL_SERVICES } from '@/lib/demo-seed';
import {
  listSavedVehicles,
  removeSavedVehicle,
  upsertSavedVehicle,
} from '@/lib/saved-vehicles';
import { addMemberVehicle } from '@/lib/member-store';
import { DEFAULT_ANNOUNCEMENT, toTelHref } from '@/lib/shop-info';
import { getSupabaseSqlEditorUrl } from '@/lib/supabase';
import {
  CAR_TYPES,
  CAR_TYPE_LABELS,
  SERVICE_CATEGORY_LABELS,
  getServicePrice,
  type Booking,
  type CarType,
  type ClosedDate,
  type DailyAvailability,
  type GalleryItem,
  type LoyaltySummary,
  type MemberVehicle,
  type PaymentMethod,
  type PromoCode,
  type SavedVehicle,
  type ServiceCategory,
  type ServicePackage,
  type StoreAnnouncement,
  type TodayLiveSnapshot,
} from '@/types/booking';
import { AnnouncementBanner } from '../AnnouncementBanner';
import { useAuth } from '../AuthProvider';
import { AnimatedCounter, LiveRadarDot, SpecularSheen } from '../MotionPrimitives';
import { useShop } from '../ShopProvider';
import { BookingTicket } from './BookingTicket';
import { PromptPayPanel } from './PromptPayPanel';
import { ThaiCalendar } from './ThaiCalendar';

const STEPS = [
  { num: 1, label: 'ประเภทรถ' },
  { num: 2, label: 'บริการ' },
  { num: 3, label: 'วันและเวลา' },
  { num: 4, label: 'ยืนยันคิว' },
];

type CategoryFilter = 'all' | ServiceCategory;

function CarIcon({ type, className }: { type: CarType; className?: string }) {
  switch (type) {
    case 'eco':
      return <CarFront className={className} />;
    case 'sedan':
      return <Car className={className} />;
    case 'suv':
      return <ShieldCheck className={className} />;
    case 'pickup_van':
      return <Truck className={className} />;
  }
}

export function BookingFlow() {
  const { shop: shopSettings, refreshShop } = useShop();
  const { member, vehicles: memberVehicles, refreshVehicles } = useAuth();
  const dataMode = getDataMode();
  const sqlEditorUrl = useMemo(() => getSupabaseSqlEditorUrl(), []);

  const [step, setStep] = useState<number>(1);
  const [services, setServices] = useState<ServicePackage[]>(INITIAL_SERVICES);
  const [closedDates, setClosedDates] = useState<ClosedDate[]>([]);
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [announcement, setAnnouncement] = useState<StoreAnnouncement>(DEFAULT_ANNOUNCEMENT);
  const [liveSnapshot, setLiveSnapshot] = useState<TodayLiveSnapshot | null>(null);
  const [savedVehicles, setSavedVehicles] = useState<SavedVehicle[]>([]);
  const [supabaseReady, setSupabaseReady] = useState(true);
  const [initialLoading, setInitialLoading] = useState(true);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [previewCarType, setPreviewCarType] = useState<CarType>('sedan');
  const [showPriceTable, setShowPriceTable] = useState(false);
  const [showHowToGuide, setShowHowToGuide] = useState(false);

  const [carType, setCarType] = useState<CarType | null>(null);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayBangkok());
  const [selectedTime, setSelectedTime] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [licensePlate, setLicensePlate] = useState('');
  const [carModel, setCarModel] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [rememberVehicle, setRememberVehicle] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentSlipData, setPaymentSlipData] = useState('');

  // Promo code & Loyalty free wash
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ promo: PromoCode; discountAmount: number } | null>(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [customerLoyalty, setCustomerLoyalty] = useState<LoyaltySummary | null>(null);
  const [redeemFreeWash, setRedeemFreeWash] = useState(false);

  const [availability, setAvailability] = useState<DailyAvailability | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);

  const refreshLiveSnapshot = useCallback(async () => {
    try {
      const snap = await getTodayLiveSnapshot();
      setLiveSnapshot(snap);
    } catch {
      // Ignore transient live snapshot error
    }
  }, []);

  useEffect(() => {
    setSavedVehicles(listSavedVehicles());
  }, []);

  // Auto-fill member info and handle ?vehicleId= deep link from /account
  useEffect(() => {
    if (!member) return;
    setCustomerName((prev) => prev || member.full_name);
    setCustomerPhone((prev) => prev || member.phone);

    if (typeof window !== 'undefined' && memberVehicles.length > 0) {
      const params = new URLSearchParams(window.location.search);
      const vid = params.get('vehicleId');
      if (vid) {
        const chosen = memberVehicles.find((v) => v.id === vid);
        if (chosen) {
          setCarType(chosen.car_type);
          setCarModel(chosen.car_model);
          setLicensePlate(chosen.license_plate);
          setStep(2);
        }
      }
    }
  }, [member, memberVehicles]);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const [svcList, closedList, ann, ready, gallery, snap] = await Promise.all([
          listActiveServices(),
          listClosedDates(),
          getAnnouncement(),
          isSupabaseSchemaReady(),
          listGalleryItems(),
          getTodayLiveSnapshot(),
        ]);
        if (!active) return;
        setServices(svcList);
        setClosedDates(closedList);
        setAnnouncement(ann);
        setSupabaseReady(ready);
        setGalleryItems(gallery);
        setLiveSnapshot(snap);
        await refreshShop();
      } catch {
        // Keep defaults
      } finally {
        if (active) setInitialLoading(false);
      }
    };
    void loadInitial();

    const unsub = subscribeBookingsRealtime(() => {
      void refreshLiveSnapshot();
    });

    return () => {
      active = false;
      unsub();
    };
  }, [refreshShop, refreshLiveSnapshot]);

  const selectedServices = useMemo(
    () => services.filter((s) => selectedServiceIds.includes(s.id)),
    [services, selectedServiceIds],
  );

  const carcareCount = useMemo(
    () => services.filter((s) => s.category === 'carcare').length,
    [services],
  );
  const accessoriesCount = useMemo(
    () => services.filter((s) => s.category === 'accessories').length,
    [services],
  );

  const filteredServices = useMemo(() => {
    if (categoryFilter === 'all') return services;
    return services.filter((s) => s.category === categoryFilter);
  }, [services, categoryFilter]);

  const totalPrice = useMemo(() => {
    if (selectedServices.length === 0 || !carType) return null;
    return selectedServices.reduce((sum, svc) => sum + getServicePrice(svc, carType), 0);
  }, [selectedServices, carType]);

  const finalPrice = useMemo(() => {
    if (totalPrice === null) return null;
    if (redeemFreeWash) return 0;
    if (appliedPromo) return Math.max(0, totalPrice - appliedPromo.discountAmount);
    return totalPrice;
  }, [totalPrice, redeemFreeWash, appliedPromo]);

  useEffect(() => {
    if (step !== 4 || !isValidThaiPhone(customerPhone) || !shopSettings.loyalty_enabled) {
      setCustomerLoyalty(null);
      setRedeemFreeWash(false);
      return;
    }
    let active = true;
    void getLoyaltySummaryByPhone(customerPhone)
      .then((res) => {
        if (active) setCustomerLoyalty(res);
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [step, customerPhone, shopSettings.loyalty_enabled]);

  const handleApplyPromo = async () => {
    if (totalPrice === null) return;
    setPromoError(null);
    setPromoLoading(true);
    try {
      const res = await validatePromoCode(promoInput, totalPrice);
      setAppliedPromo(res);
      setRedeemFreeWash(false);
    } catch (err) {
      setAppliedPromo(null);
      setPromoError(err instanceof Error ? err.message : 'ไม่สามารถใช้โค้ดส่วนลดนี้ได้');
    } finally {
      setPromoLoading(false);
    }
  };

  const totalDuration = useMemo(() => {
    return selectedServices.reduce((sum, svc) => sum + svc.duration_minutes, 0);
  }, [selectedServices]);

  const combinedServiceNames = useMemo(() => {
    return selectedServices.map((s) => s.name).join(' + ');
  }, [selectedServices]);

  const fetchAvailability = useCallback(
    async (dateStr: string, durationMins: number) => {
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
    },
    [],
  );

  useEffect(() => {
    if (step === 3) {
      void fetchAvailability(selectedDate, totalDuration);
    }
  }, [step, selectedDate, totalDuration, fetchAvailability]);

  const scrollToBooking = () => {
    const el = document.getElementById('booking-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectCarType = (type: CarType) => {
    setCarType(type);
    setErrorMsg(null);
    setStep(2);
    setTimeout(() => scrollToBooking(), 60);
  };

  const handleApplySavedVehicle = (veh: SavedVehicle) => {
    setCarType(veh.car_type);
    setCustomerName(veh.nickname);
    setCustomerPhone(veh.phone);
    setLicensePlate(veh.license_plate);
    setCarModel(veh.car_model);
    setErrorMsg(null);
    setStep(2);
    scrollToBooking();
  };

  const handleApplyMemberVehicle = (veh: MemberVehicle) => {
    setCarType(veh.car_type);
    if (member) {
      setCustomerName(member.full_name);
      setCustomerPhone(member.phone);
    }
    setLicensePlate(veh.license_plate);
    setCarModel(veh.car_model);
    setErrorMsg(null);
    setStep(2);
    scrollToBooking();
  };

  const handleDeleteSavedVehicle = (id: string) => {
    setSavedVehicles(removeSavedVehicle(id));
  };

  const handleQuickPickService = (svcId: string, chosenCarType: CarType) => {
    setCarType(chosenCarType);
    setSelectedServiceIds([svcId]);
    setSelectedTime(null);
    setErrorMsg(null);
    setStep(3);
    scrollToBooking();
  };

  const handleQuickBookNextSlot = () => {
    if (liveSnapshot?.nextAvailableSlot) {
      setSelectedDate(liveSnapshot.todayDate);
      setSelectedTime(liveSnapshot.nextAvailableSlot);
    }
    scrollToBooking();
  };

  const toggleServiceSelection = (id: string) => {
    setErrorMsg(null);
    setSelectedTime(null);
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectDate = (dateStr: string) => {
    setSelectedDate(dateStr);
    setSelectedTime(null);
    setErrorMsg(null);
  };

  const handleNextStep = () => {
    setErrorMsg(null);
    if (step === 1) {
      if (!carType) {
        setErrorMsg('กรุณาเลือกประเภทรถของคุณก่อน');
        return;
      }
      setStep(2);
      scrollToBooking();
    } else if (step === 2) {
      if (selectedServices.length === 0) {
        setErrorMsg('กรุณาเลือกบริการอย่างน้อย 1 รายการ');
        return;
      }
      setStep(3);
      scrollToBooking();
    } else if (step === 3) {
      if (!selectedTime) {
        setErrorMsg('กรุณาเลือกช่วงเวลาที่ว่าง');
        return;
      }
      setStep(4);
      scrollToBooking();
    }
  };

  const handleConfirmBooking = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);

    if (!carType || selectedServices.length === 0 || !selectedTime) {
      setErrorMsg('ข้อมูลการจองยังไม่ครบถ้วน กรุณาตรวจสอบอีกครั้ง');
      return;
    }
    if (!customerName.trim()) {
      setErrorMsg('กรุณากรอกชื่อเล่นของคุณ');
      return;
    }
    if (!isValidThaiPhone(customerPhone)) {
      setErrorMsg('กรุณากรอกเบอร์โทรศัพท์ 9–10 หลักให้ถูกต้อง (เช่น 0812345678)');
      return;
    }

    setSubmitting(true);
    try {
      const booking = await createBooking({
        carType,
        serviceIds: selectedServiceIds,
        bookingDate: selectedDate,
        timeSlot: selectedTime,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        licensePlate: licensePlate.trim(),
        carModel: carModel.trim(),
        customerNote: customerNote.trim(),
        bookingSource: 'online',
        paymentMethod,
        paymentSlipData: paymentMethod === 'promptpay' ? paymentSlipData : '',
        promoCode: appliedPromo?.promo.code,
        redeemFreeWash,
      });

      if (rememberVehicle) {
        setSavedVehicles(
          upsertSavedVehicle({
            nickname: customerName.trim(),
            phone: customerPhone.trim(),
            car_type: carType,
            car_model: carModel.trim(),
            license_plate: licensePlate.trim(),
          }),
        );

        if (member && (carModel.trim() || licensePlate.trim())) {
          const existsInGarage = memberVehicles.some(
            (v) =>
              v.car_type === carType &&
              v.license_plate.trim().toLowerCase() === licensePlate.trim().toLowerCase() &&
              v.car_model.trim().toLowerCase() === carModel.trim().toLowerCase(),
          );
          if (!existsInGarage) {
            void addMemberVehicle(member.id, {
              label: carModel.trim() || licensePlate.trim(),
              carType,
              carModel: carModel.trim(),
              licensePlate: licensePlate.trim(),
              isDefault: memberVehicles.length === 0,
            })
              .then(() => refreshVehicles())
              .catch(() => { });
          }
        }
      }

      setCreatedBooking(booking);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการจอง';
      setErrorMsg(message);
      if (message.includes('เต็ม') || message.includes('ปิดให้บริการ')) {
        void fetchAvailability(selectedDate, totalDuration);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookAnother = () => {
    setCreatedBooking(null);
    setStep(1);
    setCarType(null);
    setSelectedServiceIds([]);
    setCategoryFilter('all');
    setSelectedDate(getTodayBangkok());
    setSelectedTime(null);
    setCustomerNote('');
    setPaymentMethod('cash');
    setPaymentSlipData('');
    setPromoInput('');
    setAppliedPromo(null);
    setPromoError(null);
    setRedeemFreeWash(false);
    setErrorMsg(null);
    void refreshLiveSnapshot();
  };

  if (createdBooking) {
    return (
      <BookingTicket
        booking={createdBooking}
        shopSettings={shopSettings}
        onBookAnother={handleBookAnother}
      />
    );
  }

  const slotInterval = availability?.slotIntervalMinutes ?? shopSettings.slot_interval_minutes;
  const neededSpan = totalDuration > 0 ? Math.max(1, Math.ceil(totalDuration / slotInterval)) : 1;

  return (
    <div className="mx-auto max-w-4xl px-4 pb-36 pt-5 lg:pb-16 sm:pt-7">
      {/* Dynamic Store Announcement Banner */}
      <AnnouncementBanner announcement={announcement} />

      {dataMode === 'supabase' && !supabaseReady && (
        <div className="mb-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">
            เชื่อมต่อโปรเจกต์ Supabase แล้ว — เหลือขั้นตอนสร้างตารางข้อมูล (database.sql)
          </p>
          <p className="mt-1 text-amber-900">
            กรุณานำโค้ดในไฟล์{' '}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
              database.sql
            </code>{' '}
            ไปวางและกด Run ใน Supabase SQL Editor เพื่อให้ระบบบันทึกการจองและตั้งค่าจริงได้ทันที
          </p>
          {sqlEditorUrl && (
            <a
              href={sqlEditorUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 inline-flex min-h-[40px] items-center justify-center rounded-xl bg-amber-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
            >
              เปิด Supabase SQL Editor
            </a>
          )}
        </div>
      )}

      {/* Editorial Studio Hero + Live Shop Status Board */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 22, mass: 0.8 }}
        className="mb-7 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Clean Editorial Brand Panel with Specular Clearcoat Sheen */}
          <div className="relative overflow-hidden bg-[#0F172A] p-6 text-white sm:p-8 lg:col-span-7">
            <SpecularSheen />
            <div className="relative z-10 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/90 px-3 py-1 text-xs font-semibold text-slate-200">
                <LiveRadarDot
                  colorClass={liveSnapshot?.isClosed ? 'bg-rose-400' : 'bg-emerald-400'}
                />
                {shopSettings.business_hours_text}
              </span>
              {shopSettings.loyalty_enabled && (
                <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/40 bg-blue-500/15 px-3 py-1 text-xs font-semibold text-blue-200">
                  <Award className="h-3.5 w-3.5" />
                  สะสมครบ {shopSettings.loyalty_target} ครั้ง ฟรี 1 ครั้ง
                </span>
              )}
            </div>

            <h1 className="relative z-10 mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {shopSettings.shop_name}
            </h1>
            <p className="relative z-10 mt-2 text-sm leading-relaxed text-slate-300 sm:text-base">
              บริการล้างสี ดูดฝุ่น เคลือบเงา ขัดโคมไฟหน้า และติดตั้งประดับยนต์ครบวงจร
              จองคิวออนไลน์เช็กช่องว่างสด ไม่ต้องรอหน้าร้าน
            </p>

            {shopSettings.shop_address && (
              <p className="relative z-10 mt-3 flex items-start gap-2 text-xs text-slate-400 sm:text-sm">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
                <span>{shopSettings.shop_address}</span>
              </p>
            )}

            <div className="relative z-10 mt-5 flex flex-wrap gap-2">
              <motion.button
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={scrollToBooking}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#1E40AF]"
              >
                <span>เริ่มจองคิวเลย</span>
                <ArrowRight className="h-4 w-4" />
              </motion.button>

              <button
                type="button"
                onClick={() => setShowHowToGuide((v) => !v)}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-blue-400/40 bg-blue-500/15 px-4 py-2.5 text-sm font-bold text-blue-100 transition-colors hover:bg-blue-500/25"
              >
                <HelpCircle className="h-4 w-4 text-blue-300" />
                <span>{showHowToGuide ? 'ซ่อนวิธีจอง' : 'วิธีจอง (ดู 10 วิ)'}</span>
              </button>

              {shopSettings.google_maps_url && (
                <a
                  href={shopSettings.google_maps_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-700"
                >
                  <Navigation className="h-4 w-4 text-blue-400" />
                  <span>แผนที่</span>
                </a>
              )}

              <a
                href={toTelHref(shopSettings.shop_phone)}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-slate-700 bg-transparent px-3.5 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:bg-slate-800 tabular-nums"
              >
                <PhoneCall className="h-4 w-4 text-emerald-400" />
                <span>{shopSettings.shop_phone}</span>
              </a>
            </div>

            <AnimatePresence>
              {showHowToGuide && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="relative z-10 mt-4 overflow-hidden"
                >
                  <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/15 bg-white/10 p-3 text-xs text-slate-100 backdrop-blur-xs">
                    <div className="rounded-xl bg-black/20 p-2.5">
                      <span className="font-bold text-blue-300">1. แตะรูปรถ</span>
                      <p className="mt-0.5 text-[11px] text-slate-300">เลือกขนาดรถ ระบบพาไปหน้าถัดไปให้เอง</p>
                    </div>
                    <div className="rounded-xl bg-black/20 p-2.5">
                      <span className="font-bold text-blue-300">2. แตะบริการ</span>
                      <p className="mt-0.5 text-[11px] text-slate-300">เลือกบริการที่อยากทำ แล้วกดปุ่ม “ถัดไป”</p>
                    </div>
                    <div className="rounded-xl bg-black/20 p-2.5">
                      <span className="font-bold text-blue-300">3. แตะเวลาว่าง</span>
                      <p className="mt-0.5 text-[11px] text-slate-300">เลือกวันที่และรอบสีเขียวที่ว่างอยู่</p>
                    </div>
                    <div className="rounded-xl bg-black/20 p-2.5">
                      <span className="font-bold text-emerald-300">4. กรอกชื่อ-เบอร์</span>
                      <p className="mt-0.5 text-[11px] text-slate-300">กดยืนยัน รับบัตรคิวทันที ไม่ต้องมัดจำ</p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right: Real-Time Shop Live Bay Status Board */}
          <div className="flex flex-col justify-between bg-white p-6 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  สถานะหน้าร้านสดตอนนี้
                </p>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  <LiveRadarDot colorClass="bg-emerald-500" />
                  Real-time
                </span>
              </div>

              {initialLoading && !liveSnapshot ? (
                <div className="mt-4 space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="skeleton-shimmer h-[82px] rounded-2xl" />
                    <div className="skeleton-shimmer h-[82px] rounded-2xl" />
                    <div className="skeleton-shimmer h-[82px] rounded-2xl" />
                  </div>
                  <div className="skeleton-shimmer h-[76px] rounded-2xl" />
                </div>
              ) : liveSnapshot?.isClosed ? (
                <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4">
                  <p className="text-base font-bold text-rose-800">วันนี้ร้านปิดให้บริการ</p>
                  <p className="mt-1 text-xs text-rose-700">
                    {liveSnapshot.closedReason || 'วันหยุดร้าน'} • สามารถจองคิวล่วงหน้าวันอื่นได้ทันที
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <motion.div
                      whileHover={{ y: -2 }}
                      className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3 text-center transition-shadow hover:shadow-xs"
                    >
                      <Droplets className="mx-auto h-4 w-4 text-[#1D4ED8]" />
                      <p className="mt-1 text-2xl font-bold text-[#0F172A] tabular-nums">
                        <AnimatedCounter value={liveSnapshot?.washingCount ?? 0} />
                      </p>
                      <p className="text-xs font-semibold text-slate-600">กำลังล้าง</p>
                    </motion.div>
                    <motion.div
                      whileHover={{ y: -2 }}
                      className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3 text-center transition-shadow hover:shadow-xs"
                    >
                      <Clock className="mx-auto h-4 w-4 text-amber-600" />
                      <p className="mt-1 text-2xl font-bold text-[#0F172A] tabular-nums">
                        <AnimatedCounter value={liveSnapshot?.pendingCount ?? 0} />
                      </p>
                      <p className="text-xs font-semibold text-slate-600">รอรับบริการ</p>
                    </motion.div>
                    <motion.div
                      whileHover={{ y: -2 }}
                      className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3 text-center transition-shadow hover:shadow-xs"
                    >
                      <Car className="mx-auto h-4 w-4 text-emerald-600" />
                      <p className="mt-1 text-2xl font-bold text-[#0F172A] tabular-nums">
                        <AnimatedCounter
                          value={liveSnapshot?.capacityPerSlot ?? shopSettings.capacity_per_slot}
                        />
                      </p>
                      <p className="text-xs font-semibold text-slate-600">ช่องบริการ</p>
                    </motion.div>
                  </div>

                  <div className="rounded-2xl border border-blue-200 bg-[#EFF6FF] p-3.5">
                    <p className="text-xs font-semibold text-slate-600">รอบว่างเร็วสุดวันนี้</p>
                    {liveSnapshot?.nextAvailableSlot ? (
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="text-2xl font-bold text-[#1D4ED8] tabular-nums">
                          {liveSnapshot.nextAvailableSlot} น.
                        </span>
                        <motion.button
                          whileHover={{ scale: 1.03 }}
                          whileTap={{ scale: 0.96 }}
                          type="button"
                          onClick={handleQuickBookNextSlot}
                          className="min-h-[38px] rounded-xl bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[#1E40AF]"
                        >
                          จองรอบนี้เลย
                        </motion.button>
                      </div>
                    ) : (
                      <p className="mt-1 text-sm font-bold text-slate-700">
                        วันนี้คิวเต็มหรือปิดรับรอบแล้ว • จองวันถัดไปได้เลย
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
              <span className="text-slate-500">
                รับจอง {shopSettings.slot_start_time} – {shopSettings.slot_end_time} น.
              </span>
              <Link
                href="/status"
                className="inline-flex items-center gap-1 font-bold text-[#1D4ED8] hover:underline"
              >
                <SearchCheck className="h-3.5 w-3.5" />
                เช็กสถานะรถ / แต้มสะสม
              </Link>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Main Booking Anchor */}
      <div id="booking-section" className="scroll-mt-20">
        {/* 4-Step Progress Stepper */}
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
          <div className="grid grid-cols-4 gap-2">
            {STEPS.map((item) => {
              const isCompleted = step > item.num;
              const isCurrent = step === item.num;
              const canJump =
                item.num === 1 ||
                (item.num === 2 && Boolean(carType)) ||
                (item.num === 3 && Boolean(carType && selectedServices.length > 0)) ||
                (item.num === 4 &&
                  Boolean(carType && selectedServices.length > 0 && selectedTime));

              return (
                <button
                  key={item.num}
                  type="button"
                  disabled={!canJump}
                  onClick={() => {
                    if (canJump) {
                      setStep(item.num);
                      setErrorMsg(null);
                    }
                  }}
                  className={`relative flex flex-col items-center gap-1.5 rounded-xl px-2 py-2 text-center transition-colors sm:flex-row sm:justify-center sm:gap-2.5 ${isCurrent
                    ? 'text-[#1D4ED8]'
                    : isCompleted
                      ? 'text-[#0F172A] hover:bg-slate-50'
                      : 'cursor-not-allowed text-slate-400'
                    }`}
                >
                  {isCurrent && (
                    <motion.span
                      layoutId="booking-step-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 22, mass: 0.7 }}
                      className="absolute inset-0 rounded-xl bg-[#EFF6FF]"
                    />
                  )}
                  <span
                    className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums transition-colors ${isCurrent
                      ? 'bg-[#1D4ED8] text-white'
                      : isCompleted
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-500'
                      }`}
                  >
                    {isCompleted ? <Check className="h-4 w-4" /> : item.num}
                  </span>
                  <span className="relative z-10 text-xs font-semibold sm:text-sm">{item.label}</span>
                </button>
              );
            })}
          </div>
          {/* Animated Stepper Progress Bar */}
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <motion.div
              initial={false}
              animate={{ width: `${(step / STEPS.length) * 100}%` }}
              transition={{ type: 'spring', stiffness: 360, damping: 22, mass: 0.75 }}
              className="h-full rounded-full bg-[#1D4ED8]"
            />
          </div>
          <div className="mt-3 rounded-xl border border-blue-200/80 bg-[#EFF6FF] px-3.5 py-2.5 text-xs font-bold text-[#1D4ED8] sm:text-sm">
            {step === 1 && '👆 ขั้นที่ 1/4: แตะเลือกรถของคุณด้านล่าง (ระบบจะพาไปเลือกบริการให้อัตโนมัติ)'}
            {step === 2 && '👆 ขั้นที่ 2/4: แตะเลือกบริการที่ต้องการ (เลือกได้หลายอย่าง) แล้วกดปุ่ม “ถัดไป” สีน้ำเงินด้านล่าง'}
            {step === 3 && '👆 ขั้นที่ 3/4: แตะเลือกวันที่ และแตะเวลาที่ขึ้นสีเขียวว่า “ว่าง” เพื่อไปต่อทันที'}
            {step === 4 && '👆 ขั้นที่ 4/4: กรอกชื่อและเบอร์โทร แล้วกด “ยืนยันคิว” เสร็จเรียบร้อย!'}
          </div>
        </div>

        {/* Error Banner */}
        {errorMsg && (
          <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm font-medium text-rose-800">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* STEP 1: Member Cloud Garage + Saved Garage + Select Car Type + Quick Price Preview + Trust Strip + Gallery */}
        {step === 1 && (
          <motion.div
            key="step-1"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 24, mass: 0.72 }}
            className="space-y-8"
          >
            {/* Member Cloud Garage OR Optional Member Login Callout */}
            {member ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold text-white"
                      style={{ backgroundColor: member.avatar_color || '#1D4ED8' }}
                    >
                      {member.full_name.trim().charAt(0).toUpperCase() || 'ส'}
                    </span>
                    <div>
                      <h2 className="text-sm font-bold text-[#0F172A] sm:text-base">
                        สวัสดีครับ {member.full_name} • โรงรถสมาชิกของคุณ
                      </h2>
                      <p className="text-xs text-slate-500">
                        แตะเลือกรถเพื่อจองคิวทันที (กรอกชื่อ เบอร์ และทะเบียนให้อัตโนมัติ)
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/account"
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#1D4ED8] hover:bg-blue-50"
                  >
                    <span>จัดการโรงรถ / แต้มสะสม</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {memberVehicles.length > 0 && (
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {memberVehicles.map((veh) => (
                      <motion.button
                        key={veh.id}
                        type="button"
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => handleApplyMemberVehicle(veh)}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-[#EFF6FF]/60 p-3.5 text-left transition-colors hover:border-[#1D4ED8] hover:bg-[#EFF6FF]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-white">
                            <CarIcon type={veh.car_type} className="h-5 w-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#0F172A]">
                              {veh.car_model || veh.label || CAR_TYPE_LABELS[veh.car_type]}
                            </p>
                            <p className="truncate text-xs text-slate-600">
                              {CAR_TYPE_LABELS[veh.car_type]}
                              {veh.license_plate ? ` • ${veh.license_plate}` : ''}
                            </p>
                          </div>
                        </div>
                        {veh.is_default && (
                          <Star className="h-4 w-4 shrink-0 fill-[#1D4ED8] text-[#1D4ED8]" />
                        )}
                      </motion.button>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                    <LogIn className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">
                      เข้าสู่ระบบสมาชิกเพื่อจำรถข้ามเครื่อง & ดูแต้มสะสม
                    </p>
                    <p className="text-xs text-slate-500">
                      หรือเลือกประเภทรถด้านล่างเพื่อจองคิวแบบ Guest ได้ทันที
                    </p>
                  </div>
                </div>
                <Link
                  href="/login"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#1D4ED8]"
                >
                  <span>เข้าสู่ระบบ / สมัครฟรี</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}

            {/* 1-Tap Saved Vehicles (Local Device Fallback when not logged in) */}
            {!member && savedVehicles.length > 0 && (
              <section className="rounded-2xl border border-blue-200 bg-[#EFF6FF]/60 p-4 sm:p-5">
                <div className="mb-3 flex items-center gap-2">
                  <BookmarkCheck className="h-5 w-5 text-[#1D4ED8]" />
                  <div>
                    <h2 className="text-sm font-bold text-[#0F172A] sm:text-base">
                      รถที่คุณเคยใช้บริการ (กดเลือกเพื่อกรอกข้อมูลอัตโนมัติ)
                    </h2>
                    <p className="text-xs text-slate-600">
                      ไม่ต้องสมัครสมาชิก ไม่ต้องพิมพ์ชื่อและเบอร์โทรซ้ำ
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {savedVehicles.map((veh) => (
                    <div
                      key={veh.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-blue-200 bg-white p-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleApplySavedVehicle(veh)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                          <CarIcon type={veh.car_type} className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#0F172A]">
                            {veh.car_model || CAR_TYPE_LABELS[veh.car_type]}
                            {veh.license_plate ? ` • ${veh.license_plate}` : ''}
                          </p>
                          <p className="truncate text-xs text-slate-500 tabular-nums">
                            {veh.nickname} • {veh.phone}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteSavedVehicle(veh.id)}
                        aria-label="ลบรถที่บันทึกไว้"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Car Type Interactive Cards */}
            <section className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A] sm:text-xl">
                  1. เลือกประเภทรถของคุณ
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  ราคาบริการล้างรถและประดับยนต์จะคำนวณตามขนาดรถของคุณโดยอัตโนมัติ
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {CAR_TYPES.map((item) => {
                  const isSelected = carType === item.id;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.985 }}
                      transition={{ type: 'spring', stiffness: 440, damping: 21 }}
                      onClick={() => handleSelectCarType(item.id)}
                      className={`group flex min-h-[116px] items-start gap-4 rounded-2xl border p-5 text-left transition-colors ${isSelected
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] shadow-sm ring-1 ring-[#1D4ED8]'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                        }`}
                    >
                      <div
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition-colors ${isSelected
                          ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                          : 'border-slate-200 bg-[#F8FAFC] text-[#0F172A] group-hover:bg-white'
                          }`}
                      >
                        <CarIcon type={item.id} className="h-6 w-6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-base font-bold text-[#0F172A]">{item.label}</h3>
                          {isSelected && (
                            <motion.span
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-white"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </motion.span>
                          )}
                        </div>
                        <p className="mt-1 text-sm text-slate-600">{item.subtitle}</p>
                        <p className="mt-1.5 text-xs font-medium text-slate-400">
                          เช่น {item.examples}
                        </p>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </section>

            {/* Collapsible Price Table (keeps Step 1 clean & uncluttered for beginners) */}
            <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => setShowPriceTable((v) => !v)}
                className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-slate-50 sm:p-5"
              >
                <div>
                  <h2 className="text-base font-bold text-[#0F172A] sm:text-lg">
                    ดูตารางค่าบริการและประดับยนต์ทั้งหมด ({services.length} รายการ)
                  </h2>
                  <p className="text-xs text-slate-500">
                    แตะเพื่อเปิดเช็กราคาตามขนาดรถก่อนจอง
                  </p>
                </div>
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-[#F8FAFC] text-slate-600">
                  <ChevronDown
                    className={`h-5 w-5 transition-transform duration-200 ${showPriceTable ? 'rotate-180' : ''}`}
                  />
                </span>
              </button>

              {showPriceTable && (
                <div className="border-t border-slate-100 p-4 sm:p-6">
                  <div className="flex flex-wrap gap-1.5">
                    {CAR_TYPES.map((ct) => (
                      <button
                        key={ct.id}
                        type="button"
                        onClick={() => setPreviewCarType(ct.id)}
                        className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${previewCarType === ct.id
                          ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                          : 'border-slate-200 bg-[#F8FAFC] text-slate-700 hover:bg-slate-100'
                          }`}
                      >
                        {ct.id === 'eco'
                          ? 'เก๋งเล็ก'
                          : ct.id === 'sedan'
                            ? 'เก๋งใหญ่'
                            : ct.id === 'suv'
                              ? 'SUV/PPV'
                              : 'กระบะ/รถตู้'}
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {services.map((svc) => (
                      <motion.div
                        key={svc.id}
                        whileHover={{ y: -2 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 21 }}
                        className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 transition-shadow hover:border-blue-200 hover:bg-white hover:shadow-sm"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${svc.category === 'accessories'
                                ? 'bg-blue-50 text-[#1D4ED8]'
                                : 'bg-slate-200/70 text-slate-700'
                                }`}
                            >
                              {SERVICE_CATEGORY_LABELS[svc.category]}
                            </span>
                            <span className="text-xs font-semibold text-slate-500 tabular-nums">
                              ~{svc.duration_minutes} นาที
                            </span>
                          </div>
                          <h3 className="mt-2 text-lg font-bold text-[#0F172A]">{svc.name}</h3>
                          <p className="mt-1 line-clamp-2 text-sm text-slate-600">{svc.description}</p>
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-3">
                          <span className="text-xl font-bold text-[#1D4ED8] tabular-nums">
                            ฿<AnimatedCounter value={getServicePrice(svc, previewCarType)} format={formatCurrency} />
                          </span>
                          <motion.button
                            whileTap={{ scale: 0.96 }}
                            type="button"
                            onClick={() => handleQuickPickService(svc.id, previewCarType)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#1D4ED8] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF]"
                          >
                            <span>เลือกจอง</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </motion.button>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* 3-Step Simple Trust Strip */}
            <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
              <h2 className="text-center text-base font-bold text-[#0F172A] sm:text-lg">
                ขั้นตอนจองคิวง่ายๆ ใน 3 ขั้นตอน
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  {
                    num: '1',
                    title: 'เลือกขนาดรถ & บริการ',
                    desc: 'เลือกได้หลายรายการทั้งล้างรถและประดับยนต์ เห็นราคารวมทันที',
                  },
                  {
                    num: '2',
                    title: 'เลือกรอบเวลาว่าง Real-time',
                    desc: 'เช็กช่องจอดว่างสด รับบัตรคิวพร้อม QR Code ไม่ต้องโอนมัดจำ',
                  },
                  {
                    num: '3',
                    title: 'ติดตามสถานะสด & สะสมแต้ม',
                    desc: 'ดูสถานะช่องล้างและข้อความจากช่างแบบสดๆ พร้อมสะสมแต้มรับสิทธิ์ฟรี',
                  },
                ].map((item) => (
                  <div
                    key={item.num}
                    className="flex gap-3 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-4"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-sm font-bold text-white tabular-nums">
                      {item.num}
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-[#0F172A]">{item.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Shop Gallery Showcase */}
            {galleryItems.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center gap-2">
                  <Camera className="h-5 w-5 text-[#1D4ED8]" />
                  <div>
                    <h2 className="text-lg font-bold text-[#0F172A]">ผลงานจริงจากทางร้าน</h2>
                    <p className="text-xs text-slate-500">
                      ตัวอย่างงานล้างเคลือบสี ขัดโคมไฟหน้า และงานประดับยนต์
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                  {galleryItems.map((item) => (
                    <article
                      key={item.id}
                      className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                    >
                      <div className="aspect-[4/3] w-full bg-slate-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.image_data}
                          alt={item.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="p-4">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${item.category === 'accessories'
                            ? 'border-blue-200 bg-blue-50 text-[#1D4ED8]'
                            : 'border-slate-200 bg-slate-100 text-slate-700'
                            }`}
                        >
                          {SERVICE_CATEGORY_LABELS[item.category]}
                        </span>
                        <h3 className="mt-2 text-base font-bold text-[#0F172A]">{item.title}</h3>
                        {item.description && (
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </motion.div>
        )}

        {/* STEP 2: Multi-Service Selection */}
        {step === 2 && carType && (
          <motion.section
            key="step-2"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 24, mass: 0.72 }}
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A] sm:text-xl">
                  2. เลือกแพ็กเกจบริการ (เลือกได้มากกว่า 1 รายการ)
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  แสดงราคาสำหรับ{' '}
                  <span className="font-semibold text-[#1D4ED8]">{CAR_TYPE_LABELS[carType]}</span>
                  {selectedServices.length > 0 && (
                    <span className="ml-2 font-semibold text-emerald-700 tabular-nums">
                      • เลือกแล้ว {selectedServices.length} รายการ (~{totalDuration} นาที)
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                เปลี่ยนประเภทรถ
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors tabular-nums ${categoryFilter === 'all'
                  ? 'border-[#0F172A] bg-[#0F172A] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
              >
                <span>ทั้งหมด ({services.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setCategoryFilter('carcare')}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors tabular-nums ${categoryFilter === 'carcare'
                  ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {SERVICE_CATEGORY_LABELS.carcare} ({carcareCount})
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCategoryFilter('accessories')}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors tabular-nums ${categoryFilter === 'accessories'
                  ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
              >
                <Wrench className="h-4 w-4" />
                <span>
                  {SERVICE_CATEGORY_LABELS.accessories} ({accessoriesCount})
                </span>
              </button>
            </div>

            {filteredServices.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                ไม่มีแพ็กเกจบริการที่เปิดให้บริการในหมวดหมู่นี้
              </div>
            ) : (
              <div className="space-y-3.5">
                {filteredServices.map((service) => {
                  const price = getServicePrice(service, carType);
                  const isSelected = selectedServiceIds.includes(service.id);
                  const isAccessories = service.category === 'accessories';

                  return (
                    <button
                      key={service.id}
                      type="button"
                      onClick={() => toggleServiceSelection(service.id)}
                      className={`w-full rounded-2xl border p-5 text-left transition-all ${isSelected
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] ring-1 ring-[#1D4ED8]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${isAccessories
                                ? 'border-blue-200 bg-blue-50 text-[#1D4ED8]'
                                : 'border-slate-200 bg-slate-100 text-slate-700'
                                }`}
                            >
                              {isAccessories ? (
                                <Wrench className="h-3 w-3" />
                              ) : (
                                <Sparkles className="h-3 w-3" />
                              )}
                              {SERVICE_CATEGORY_LABELS[service.category]}
                            </span>

                            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-[#F8FAFC] px-2.5 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                              <Clock className="h-3.5 w-3.5 text-slate-400" />
                              ~{service.duration_minutes} นาที
                            </span>
                          </div>

                          <h3 className="mt-2 text-lg font-bold text-[#0F172A]">{service.name}</h3>

                          <p className="mt-1 text-sm leading-relaxed text-slate-600">
                            {service.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between border-t border-slate-100 pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                          <span className="text-xs font-medium text-slate-500 sm:hidden">
                            ค่าบริการ
                          </span>
                          <div className="flex items-center gap-2.5">
                            <span className="text-2xl font-bold text-[#1D4ED8] tabular-nums">
                              ฿{formatCurrency(price)}
                            </span>
                            <span
                              className={`flex h-7 w-7 items-center justify-center rounded-full border ${isSelected
                                ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                                : 'border-slate-300 bg-white text-transparent'
                                }`}
                            >
                              <Check className="h-4 w-4" />
                            </span>
                          </div>
                        </div>
                      </div>

                      {service.features.length > 0 && (
                        <ul className="mt-4 grid grid-cols-1 gap-1.5 border-t border-slate-200/70 pt-3.5 sm:grid-cols-2">
                          {service.features.map((feat, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2 text-xs font-medium text-slate-700 sm:text-sm"
                            >
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </motion.section>
        )}

        {/* STEP 3: Select Date & Real-Time Multi-Slot Check */}
        {step === 3 && (
          <motion.section
            key="step-3"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 24, mass: 0.72 }}
            className="space-y-6"
          >
            <div>
              <h2 className="text-lg font-bold text-[#0F172A] sm:text-xl">
                3. เลือกวันและเวลาเข้ารับบริการ
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                ตรวจสอบคิวว่างแบบ Real-time (รับคิว {shopSettings.slot_start_time} –{' '}
                {shopSettings.slot_end_time} น.)
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="mb-3 text-sm font-semibold text-[#0F172A]">เลือกวันที่</h3>
              <ThaiCalendar
                selectedDate={selectedDate}
                onSelectDate={handleSelectDate}
                closedDates={closedDates}
                closedWeekdays={availability?.closedWeekdays ?? shopSettings.closed_weekdays}
              />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    เลือกช่วงเวลา • {formatThaiDate(selectedDate, 'long')}
                  </h3>
                  {availability && !availability.isClosed && (
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      รองรับสูงสุด {availability.capacityPerSlot} คัน / รอบ (ห่างรอบละ{' '}
                      {availability.slotIntervalMinutes} นาที)
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void fetchAvailability(selectedDate, totalDuration)}
                  disabled={loadingSlots}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {loadingSlots ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CalendarClock className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  )}
                  <span>อัปเดตคิวว่าง</span>
                </button>
              </div>

              {neededSpan > 1 && !availability?.isClosed && (
                <div className="mb-3 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-semibold text-[#1D4ED8] sm:text-sm tabular-nums">
                  บริการที่เลือกใช้เวลารวม ~{totalDuration} นาที ระบบจะล็อกเวลาต่อเนื่องให้{' '}
                  {neededSpan} รอบเวลาอัตโนมัติ
                </div>
              )}

              {loadingSlots && !availability ? (
                <div className="flex items-center justify-center py-12 text-sm text-slate-500">
                  <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D4ED8]" />
                  กำลังตรวจสอบคิวว่าง...
                </div>
              ) : availability?.isClosed ? (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
                  <p className="text-base font-bold text-rose-800">
                    ร้านปิดให้บริการในวันที่เลือก
                  </p>
                  <p className="mt-1 text-sm text-rose-700">
                    หมายเหตุ: {availability.closedReason || 'วันหยุดร้าน'} — กรุณาเลือกวันอื่นด้านบน
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {(availability?.slots ?? []).map((slot) => {
                    const isAvailable = slot.status === 'available';
                    const isSelected = selectedTime === slot.time;

                    let statusLabel = `ว่าง ${slot.remaining} คิว`;
                    if (slot.status === 'full') statusLabel = 'เต็ม / ไม่พอ';
                    if (slot.status === 'closed') statusLabel = 'ปิดให้บริการ';
                    if (slot.status === 'past') statusLabel = 'เลยเวลา';

                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => {
                          setSelectedTime(slot.time);
                          setErrorMsg(null);
                          setStep(4);
                          setTimeout(() => scrollToBooking(), 60);
                        }}
                        className={`flex min-h-[76px] flex-col items-center justify-center rounded-2xl border px-3 py-3 text-center transition-all ${isSelected
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#1D4ED8]'
                          : isAvailable
                            ? 'border-slate-200 bg-white text-[#0F172A] hover:border-slate-300 hover:bg-slate-50'
                            : 'cursor-not-allowed border-slate-100 bg-slate-100/80 text-slate-400'
                          }`}
                      >
                        <span className="text-lg font-bold tabular-nums">{slot.time} น.</span>
                        <span
                          className={`mt-1 text-xs font-semibold tabular-nums ${isSelected
                            ? 'text-[#1D4ED8]'
                            : isAvailable
                              ? 'text-emerald-700'
                              : slot.status === 'full'
                                ? 'text-rose-600'
                                : 'text-slate-400'
                            }`}
                        >
                          {statusLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.section>
        )}

        {/* STEP 4: Contact Form + Car Model + Note + Remember Vehicle */}
        {step === 4 && carType && selectedServices.length > 0 && selectedTime && (
          <motion.section
            key="step-4"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 24, mass: 0.72 }}
            className="grid grid-cols-1 gap-6 lg:grid-cols-5"
          >
            <form onSubmit={handleConfirmBooking} className="space-y-4 lg:col-span-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                <h2 className="text-lg font-bold text-[#0F172A] sm:text-xl">
                  4. ข้อมูลติดต่อและรถของคุณ
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  กรอกเพียงชื่อเล่นและเบอร์โทร (ข้อมูลรถช่วยจำให้สำหรับการจองครั้งหน้า)
                </p>

                <div className="mt-5 space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="customerName"
                        className="mb-1.5 block text-sm font-semibold text-[#0F172A]"
                      >
                        ชื่อเล่น <span className="text-rose-600">*</span>
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                        <input
                          id="customerName"
                          type="text"
                          required
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="เช่น คุณต้น, บอย, เมย์"
                          className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-4 text-base text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="customerPhone"
                        className="mb-1.5 block text-sm font-semibold text-[#0F172A]"
                      >
                        เบอร์โทรศัพท์ <span className="text-rose-600">*</span>
                      </label>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                        <input
                          id="customerPhone"
                          type="tel"
                          inputMode="tel"
                          required
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="เช่น 0812345678"
                          className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-4 text-base tabular-nums text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="carModel"
                        className="mb-1.5 block text-sm font-semibold text-[#0F172A]"
                      >
                        ยี่ห้อ / รุ่น / สีรถ{' '}
                        <span className="text-xs font-normal text-slate-400">(ไม่บังคับ)</span>
                      </label>
                      <div className="relative">
                        <Car className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                        <input
                          id="carModel"
                          type="text"
                          value={carModel}
                          onChange={(e) => setCarModel(e.target.value)}
                          placeholder="เช่น Honda Civic สีขาว"
                          className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-4 text-base text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="licensePlate"
                        className="mb-1.5 block text-sm font-semibold text-[#0F172A]"
                      >
                        ทะเบียนรถ{' '}
                        <span className="text-xs font-normal text-slate-400">(ไม่บังคับ)</span>
                      </label>
                      <div className="relative">
                        <CarFront className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                        <input
                          id="licensePlate"
                          type="text"
                          value={licensePlate}
                          onChange={(e) => setLicensePlate(e.target.value)}
                          placeholder="เช่น กข 1234 นครปฐม"
                          className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-4 text-base text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="customerNote"
                      className="mb-1.5 block text-sm font-semibold text-[#0F172A]"
                    >
                      หมายเหตุถึงช่าง{' '}
                      <span className="text-xs font-normal text-slate-400">(ไม่บังคับ)</span>
                    </label>
                    <div className="relative">
                      <MessageSquareText className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
                      <textarea
                        id="customerNote"
                        rows={2}
                        value={customerNote}
                        onChange={(e) => setCustomerNote(e.target.value)}
                        placeholder="เช่น นำกล้องหน้ารถมาเอง / มีคราบยางมะตอยด้านข้าง"
                        className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] py-3 pl-11 pr-4 text-base text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
                      />
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={rememberVehicle}
                      onChange={(e) => setRememberVehicle(e.target.checked)}
                      className="h-4 w-4 accent-[#1D4ED8]"
                    />
                    <span>จำข้อมูลรถและเบอร์โทรนี้ในเครื่อง เพื่อให้จองครั้งหน้าได้ใน 1 คลิก</span>
                  </label>

                  {/* Payment Method Selection: PromptPay QR OR Cash */}
                  <div className="space-y-3 border-t border-slate-100 pt-4">
                    <div>
                      <p className="text-sm font-bold text-[#0F172A]">วิธีชำระเงิน</p>
                      <p className="text-xs text-slate-500">
                        เลือกสแกนจ่าย PromptPay QR ผ่านเว็บ หรือเลือกชำระเงินสดที่หน้าร้านได้ตามสะดวก
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('cash')}
                        className={`flex min-h-[68px] items-center gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.99] ${paymentMethod === 'cash'
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] ring-1 ring-[#1D4ED8]'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                      >
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${paymentMethod === 'cash'
                            ? 'bg-[#1D4ED8] text-white'
                            : 'bg-slate-100 text-slate-600'
                            }`}
                        >
                          <Banknote className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="text-sm font-bold text-[#0F172A]">ชำระเงินสดหน้าร้าน</p>
                          <p className="text-xs text-slate-500">ไม่ต้องโอนก่อน จ่ายเมื่อรับรถ</p>
                        </div>
                      </button>

                      {shopSettings.promptpay_enabled && shopSettings.promptpay_id && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('promptpay')}
                          className={`flex min-h-[68px] items-center gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.99] ${paymentMethod === 'promptpay'
                            ? 'border-[#1D4ED8] bg-[#EFF6FF] ring-1 ring-[#1D4ED8]'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                        >
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${paymentMethod === 'promptpay'
                              ? 'bg-[#1D4ED8] text-white'
                              : 'bg-slate-100 text-slate-600'
                              }`}
                          >
                            <QrCode className="h-5 w-5" />
                          </span>
                          <div>
                            <p className="text-sm font-bold text-[#0F172A]">สแกนจ่าย PromptPay QR</p>
                            <p className="text-xs text-slate-500">สแกนผ่านเว็บ + แนบสลิปได้ทันที</p>
                          </div>
                        </button>
                      )}
                    </div>

                    {paymentMethod === 'promptpay' &&
                      shopSettings.promptpay_enabled &&
                      shopSettings.promptpay_id &&
                      finalPrice !== null &&
                      finalPrice > 0 && (
                        <PromptPayPanel
                          promptpayId={shopSettings.promptpay_id}
                          promptpayName={shopSettings.promptpay_name || shopSettings.shop_name}
                          amount={finalPrice}
                          slipDataUrl={paymentSlipData}
                          onSlipChange={setPaymentSlipData}
                          onError={(msg) => setErrorMsg(msg)}
                        />
                      )}
                  </div>
                </div>
              </div>

              <div className="hidden items-center justify-between gap-3 sm:flex">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-base font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ArrowLeft className="h-5 w-5" />
                  ย้อนกลับ
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span>กำลังบันทึกการจอง...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-5 w-5" />
                      <span>ยืนยันจองคิวตอนนี้</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Summary Card */}
            <aside className="lg:col-span-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                  <Sparkles className="h-4 w-4 text-[#1D4ED8]" />
                  สรุปรายการจองของคุณ
                </h3>

                <dl className="mt-4 space-y-3 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">สถานที่รับบริการ</dt>
                    <dd className="text-right font-semibold text-[#0F172A]">
                      {shopSettings.shop_name}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">ประเภทรถ</dt>
                    <dd className="text-right font-semibold text-[#0F172A]">
                      {CAR_TYPE_LABELS[carType]}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">บริการ ({selectedServices.length})</dt>
                    <dd className="text-right font-semibold text-[#0F172A]">
                      {combinedServiceNames}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">วันที่</dt>
                    <dd className="text-right font-semibold text-[#0F172A]">
                      {formatThaiDate(selectedDate, 'short')}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">เวลา</dt>
                    <dd className="text-right font-semibold text-[#0F172A] tabular-nums">
                      {selectedTime} น. (~{totalDuration} นาที)
                    </dd>
                  </div>
                </dl>

                <div className="my-4 border-t border-dashed border-slate-200" />

                {/* Loyalty Free Wash Redemption */}
                {customerLoyalty && customerLoyalty.availableFreeWashes > 0 && (
                  <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5">
                    <label className="flex cursor-pointer items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={redeemFreeWash}
                        onChange={(e) => {
                          setRedeemFreeWash(e.target.checked);
                          if (e.target.checked) setAppliedPromo(null);
                        }}
                        className="mt-1 h-4 w-4 accent-emerald-600"
                      />
                      <div>
                        <p className="text-sm font-bold text-emerald-900">
                          ใช้สิทธิ์ล้างรถฟรี (คงเหลือ {customerLoyalty.availableFreeWashes} สิทธิ์)
                        </p>
                        <p className="text-xs text-emerald-700">
                          หัก {customerLoyalty.target} แต้มสะสม • ยอดชำระครั้งนี้เหลือ ฿0
                        </p>
                      </div>
                    </label>
                  </div>
                )}

                {/* Promo Code Input */}
                {!redeemFreeWash && (
                  <div className="mb-4 space-y-2">
                    <label className="block text-sm font-bold text-[#0F172A]">
                      โค้ดส่วนลด (ถ้ามี)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                        placeholder="เช่น CARCARE50"
                        className="min-h-[46px] flex-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm font-semibold uppercase text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                      />
                      {appliedPromo ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAppliedPromo(null);
                            setPromoInput('');
                            setPromoError(null);
                          }}
                          className="min-h-[46px] shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-sm font-bold text-rose-700 hover:bg-rose-100"
                        >
                          ยกเลิก
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={promoLoading || !promoInput.trim()}
                          onClick={() => void handleApplyPromo()}
                          className="min-h-[46px] shrink-0 rounded-xl bg-[#0F172A] px-4 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                        >
                          {promoLoading ? 'ตรวจ...' : 'ใช้โค้ด'}
                        </button>
                      )}
                    </div>
                    {promoError && <p className="text-xs font-semibold text-rose-600">{promoError}</p>}
                    {appliedPromo && (
                      <p className="text-xs font-semibold text-emerald-700">
                        ใช้โค้ด {appliedPromo.promo.code} สำเร็จ • ลด ฿
                        {formatCurrency(appliedPromo.discountAmount)}
                      </p>
                    )}
                  </div>
                )}

                {totalPrice !== null && finalPrice !== null && finalPrice < totalPrice && (
                  <div className="mb-2 flex items-center justify-between text-sm text-slate-500">
                    <span>ราคาเต็ม</span>
                    <span className="line-through tabular-nums">฿{formatCurrency(totalPrice)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-600">ยอดชำระสุทธิ</span>
                  <span className="text-2xl font-bold text-[#1D4ED8] tabular-nums">
                    ฿{finalPrice !== null ? formatCurrency(finalPrice) : '0'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {finalPrice === 0
                    ? 'ใช้สิทธิ์ล้างรถฟรีครบทั้งรายการ'
                    : paymentMethod === 'promptpay'
                      ? 'สแกนจ่าย PromptPay QR และแนบสลิปได้ทันที'
                      : 'ชำระเงินสดเมื่อมารับบริการที่ร้าน'}
                </p>
              </div>
            </aside>
          </motion.section>
        )}

        {/* Desktop Step Navigation Bar for Steps 1–3 */}
        {step < 4 && (
          <div className="mt-6 hidden items-center justify-between gap-4 md:flex">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setStep((s) => s - 1);
                  setErrorMsg(null);
                }}
                className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-base font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-5 w-5" />
                ย้อนกลับ
              </button>
            ) : (
              <div />
            )}

            <button
              type="button"
              onClick={handleNextStep}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-[#1D4ED8] px-7 py-3 text-base font-semibold text-white transition-colors hover:bg-[#1E40AF]"
            >
              <span>
                ถัดไป
                {step === 2 && totalPrice !== null ? ` (฿${formatCurrency(totalPrice)})` : ''}
              </span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>

      {/* Mobile Floating Action Bar (sits cleanly above MobileBottomNav) */}
      <AnimatePresence>
        {(carType !== null || step > 1) && (
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 440, damping: 22 }}
            className="fixed inset-x-3 bottom-[74px] z-30 rounded-2xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 shadow-lg backdrop-blur-md lg:hidden"
          >
            <div className="mx-auto flex max-w-4xl items-center gap-3">
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setStep((s) => s - 1);
                    setErrorMsg(null);
                  }}
                  aria-label="ย้อนกลับ"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 active:scale-95"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
              )}

              <div className="min-w-0 flex-1">
                {totalPrice !== null ? (
                  <div>
                    <p className="truncate text-[11px] font-medium text-slate-500">
                      {selectedServices.length} บริการ • ~{totalDuration} นาที
                    </p>
                    <p className="text-base font-bold text-[#1D4ED8] tabular-nums">
                      ฿{formatCurrency(finalPrice ?? totalPrice)}
                    </p>
                  </div>
                ) : carType ? (
                  <div>
                    <p className="text-[11px] text-slate-500">รถที่เลือก</p>
                    <p className="truncate text-sm font-bold text-[#0F172A]">
                      {CAR_TYPE_LABELS[carType]}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs font-medium text-slate-500">เลือกประเภทรถเพื่อดูราคา</p>
                )}
              </div>

              {step < 4 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-bold text-white active:scale-95"
                >
                  <span>ถัดไป</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirmBooking()}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-bold text-white active:scale-95 disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  <span>{submitting ? 'กำลังจอง...' : 'ยืนยันคิว'}</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
