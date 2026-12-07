'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Camera,
  Car,
  CarFront,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  MessageSquareText,
  Navigation,
  Phone,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Truck,
  User,
  Wrench,
} from 'lucide-react';
import {
  createBooking,
  getAnnouncement,
  getDailyAvailability,
  getDataMode,
  isSupabaseSchemaReady,
  listActiveServices,
  listClosedDates,
  listGalleryItems,
} from '@/lib/client-store';
import {
  formatCurrency,
  formatThaiDate,
  getTodayBangkok,
  isValidThaiPhone,
} from '@/lib/date-utils';
import { INITIAL_SERVICES } from '@/lib/demo-seed';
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
  type ServiceCategory,
  type ServicePackage,
  type StoreAnnouncement,
} from '@/types/booking';
import { AnnouncementBanner } from '../AnnouncementBanner';
import { useShop } from '../ShopProvider';
import { BookingTicket } from './BookingTicket';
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
  const dataMode = getDataMode();
  const sqlEditorUrl = useMemo(() => getSupabaseSqlEditorUrl(), []);

  const [step, setStep] = useState<number>(1);
  const [services, setServices] = useState<ServicePackage[]>(INITIAL_SERVICES);
  const [closedDates, setClosedDates] = useState<ClosedDate[]>([]);
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [announcement, setAnnouncement] = useState<StoreAnnouncement>(DEFAULT_ANNOUNCEMENT);
  const [supabaseReady, setSupabaseReady] = useState(true);
  const [initialLoading, setInitialLoading] = useState(true);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');

  const [carType, setCarType] = useState<CarType | null>(null);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayBangkok());
  const [selectedTime, setSelectedTime] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [licensePlate, setLicensePlate] = useState('');
  const [customerNote, setCustomerNote] = useState('');

  const [availability, setAvailability] = useState<DailyAvailability | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const [svcList, closedList, ann, ready, gallery] = await Promise.all([
          listActiveServices(),
          listClosedDates(),
          getAnnouncement(),
          isSupabaseSchemaReady(),
          listGalleryItems(),
        ]);
        if (!active) return;
        setServices(svcList);
        setClosedDates(closedList);
        setAnnouncement(ann);
        setSupabaseReady(ready);
        setGalleryItems(gallery);
        await refreshShop();
      } catch {
        // Keep defaults
      } finally {
        if (active) setInitialLoading(false);
      }
    };
    void loadInitial();
    return () => {
      active = false;
    };
  }, [refreshShop]);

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

  const handleSelectCarType = (type: CarType) => {
    setCarType(type);
    setErrorMsg(null);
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
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (step === 2) {
      if (selectedServices.length === 0) {
        setErrorMsg('กรุณาเลือกบริการอย่างน้อย 1 รายการ');
        return;
      }
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (step === 3) {
      if (!selectedTime) {
        setErrorMsg('กรุณาเลือกช่วงเวลาที่ว่าง');
        return;
      }
      setStep(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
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
        customerNote: customerNote.trim(),
        bookingSource: 'online',
      });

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
    setCustomerName('');
    setCustomerPhone('');
    setLicensePlate('');
    setCustomerNote('');
    setErrorMsg(null);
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
    <div className="mx-auto max-w-4xl px-4 pb-32 pt-5 sm:pb-16 sm:pt-7">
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

      {/* Dynamic Shop Info Banner Card */}
      <section className="mb-6 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {shopSettings.business_hours_text}
              </span>
              {shopSettings.loyalty_enabled && (
                <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-[#1D4ED8]">
                  <Sparkles className="h-3.5 w-3.5" />
                  สะสมแต้มครบ {shopSettings.loyalty_target} ครั้ง ฟรี 1 ครั้ง
                </span>
              )}
              {dataMode === 'demo' && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                  โหมดทดสอบ (Local)
                </span>
              )}
              {initialLoading && (
                <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  กำลังอัปเดตข้อมูลล่าสุด...
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
              {shopSettings.shop_name}
            </h1>

            {shopSettings.shop_address && (
              <p className="flex items-start gap-2 text-sm text-slate-600">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                <span>{shopSettings.shop_address}</span>
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row md:shrink-0">
            {shopSettings.google_maps_url && (
              <a
                href={shopSettings.google_maps_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF]"
              >
                <Navigation className="h-4 w-4" />
                <span>เปิดแผนที่นำทาง</span>
              </a>
            )}

            <a
              href={toTelHref(shopSettings.shop_phone)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-5 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 tabular-nums"
            >
              <PhoneCall className="h-4 w-4 text-[#1D4ED8]" />
              <span>โทร {shopSettings.shop_phone}</span>
            </a>
          </div>
        </div>
      </section>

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
                className={`flex flex-col items-center gap-1.5 rounded-xl px-2 py-2 text-center transition-colors sm:flex-row sm:justify-center sm:gap-2.5 ${
                  isCurrent
                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                    : isCompleted
                      ? 'text-[#0F172A] hover:bg-slate-50'
                      : 'cursor-not-allowed text-slate-400'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                    isCurrent
                      ? 'bg-[#1D4ED8] text-white'
                      : isCompleted
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : item.num}
                </span>
                <span className="text-xs font-semibold sm:text-sm">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm font-medium text-rose-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* STEP 1: Select Car Type */}
      {step === 1 && (
        <div className="space-y-8">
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
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectCarType(item.id)}
                    className={`group flex min-h-[116px] items-start gap-4 rounded-2xl border p-5 text-left transition-all ${
                      isSelected
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] ring-1 ring-[#1D4ED8]'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition-colors ${
                        isSelected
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
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-white">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{item.subtitle}</p>
                      <p className="mt-1.5 text-xs font-medium text-slate-400">
                        เช่น {item.examples}
                      </p>
                    </div>
                  </button>
                );
              })}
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
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          item.category === 'accessories'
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
        </div>
      )}

      {/* STEP 2: Multi-Service Selection */}
      {step === 2 && carType && (
        <section className="space-y-4">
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
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors tabular-nums ${
                categoryFilter === 'all'
                  ? 'border-[#0F172A] bg-[#0F172A] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>ทั้งหมด ({services.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter('carcare')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors tabular-nums ${
                categoryFilter === 'carcare'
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
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors tabular-nums ${
                categoryFilter === 'accessories'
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
                    className={`w-full rounded-2xl border p-5 text-left transition-all ${
                      isSelected
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] ring-1 ring-[#1D4ED8]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              isAccessories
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
                            className={`flex h-7 w-7 items-center justify-center rounded-full border ${
                              isSelected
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
        </section>
      )}

      {/* STEP 3: Select Date & Real-Time Multi-Slot Check */}
      {step === 3 && (
        <section className="space-y-6">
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
                บริการที่เลือกใช้เวลารวม ~{totalDuration} นาที ระบบจะล็อกเวลาต่อเนื่องให้ {neededSpan} รอบเวลาอัตโนมัติ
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
                      }}
                      className={`flex min-h-[76px] flex-col items-center justify-center rounded-2xl border px-3 py-3 text-center transition-all ${
                        isSelected
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#1D4ED8]'
                          : isAvailable
                            ? 'border-slate-200 bg-white text-[#0F172A] hover:border-slate-300 hover:bg-slate-50'
                            : 'cursor-not-allowed border-slate-100 bg-slate-100/80 text-slate-400'
                      }`}
                    >
                      <span className="text-lg font-bold tabular-nums">{slot.time} น.</span>
                      <span
                        className={`mt-1 text-xs font-semibold tabular-nums ${
                          isSelected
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
        </section>
      )}

      {/* STEP 4: Contact Form + Note + Final Review */}
      {step === 4 && carType && selectedServices.length > 0 && selectedTime && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <form onSubmit={handleConfirmBooking} className="space-y-4 lg:col-span-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <h2 className="text-lg font-bold text-[#0F172A] sm:text-xl">
                4. ข้อมูลติดต่อของคุณ
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                กรอกเพียงชื่อเล่นและเบอร์โทร เพื่อให้ทางร้านติดต่อและให้คุณเช็กสถานะรถได้
              </p>

              <div className="mt-5 space-y-4">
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
                    เบอร์โทรศัพท์ (ใช้เช็กสถานะและสะสมแต้ม){' '}
                    <span className="text-rose-600">*</span>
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

                <div>
                  <label
                    htmlFor="licensePlate"
                    className="mb-1.5 block text-sm font-semibold text-[#0F172A]"
                  >
                    ทะเบียนรถ <span className="text-xs font-normal text-slate-400">(ไม่บังคับ)</span>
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

              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-600">ยอดประมาณการ</span>
                <span className="text-2xl font-bold text-[#1D4ED8] tabular-nums">
                  ฿{totalPrice !== null ? formatCurrency(totalPrice) : '0'}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                ไม่ต้องโอนมัดจำ ชำระเงินเมื่อมารับบริการที่ร้าน
              </p>
            </div>
          </aside>
        </section>
      )}

      {/* Desktop Step Navigation Bar for Steps 1–3 */}
      {step < 4 && (
        <div className="mt-6 hidden items-center justify-between gap-4 sm:flex">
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

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-sm sm:hidden">
        <div className="mx-auto flex max-w-4xl items-center gap-3">
          {step > 1 && (
            <button
              type="button"
              onClick={() => {
                setStep((s) => s - 1);
                setErrorMsg(null);
              }}
              aria-label="ย้อนกลับ"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}

          <div className="min-w-0 flex-1">
            {totalPrice !== null ? (
              <div>
                <p className="truncate text-xs font-medium text-slate-500">
                  {selectedServices.length} บริการ • ~{totalDuration} นาที
                </p>
                <p className="text-lg font-bold text-[#1D4ED8] tabular-nums">
                  ฿{formatCurrency(totalPrice)}
                </p>
              </div>
            ) : carType ? (
              <div>
                <p className="text-xs text-slate-500">รถที่เลือก</p>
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
              className="inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-base font-semibold text-white active:bg-[#1E40AF]"
            >
              <span>ถัดไป</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleConfirmBooking()}
              className="inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-base font-semibold text-white active:bg-[#1E40AF] disabled:opacity-60"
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
      </div>
    </div>
  );
}
