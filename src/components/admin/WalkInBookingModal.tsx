'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import {
  createBooking,
  getDailyAvailability,
  listActiveServices,
} from '@/lib/client-store';
import { formatCurrency, getTodayBangkok, isValidThaiPhone } from '@/lib/date-utils';
import {
  CAR_TYPES,
  getServicePrice,
  isServiceAvailableForCarType,
  type Booking,
  type CarType,
  type DailyAvailability,
  type ServicePackage,
} from '@/types/booking';

interface WalkInBookingModalProps {
  defaultDate: string;
  onClose: () => void;
  onCreated: (booking: Booking) => void;
}

export function WalkInBookingModal({
  defaultDate,
  onClose,
  onCreated,
}: WalkInBookingModalProps) {
  const [services, setServices] = useState<ServicePackage[]>([]);
  const [carType, setCarType] = useState<CarType>('sedan');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bookingDate, setBookingDate] = useState<string>(defaultDate || getTodayBangkok());
  const [timeSlot, setTimeSlot] = useState<string>('08:30');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [carModel, setCarModel] = useState('');
  const [licensePlate, setLicensePlate] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [customPrice, setCustomPrice] = useState<string>('');

  const [availability, setAvailability] = useState<DailyAvailability | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    void listActiveServices().then((list) => {
      setServices(list);
      if (list.length > 0) setSelectedIds([list[0].id]);
      setLoading(false);
    });
  }, []);

  const selectedServices = useMemo(
    () => services.filter((s) => selectedIds.includes(s.id)),
    [services, selectedIds],
  );

  const computedPrice = useMemo(() => {
    return selectedServices.reduce((sum, s) => sum + getServicePrice(s, carType), 0);
  }, [selectedServices, carType]);

  const totalDuration = useMemo(() => {
    return selectedServices.reduce((sum, s) => sum + s.duration_minutes, 0);
  }, [selectedServices]);

  useEffect(() => {
    void getDailyAvailability(bookingDate, totalDuration).then((avail) => {
      setAvailability(avail);
      if (avail.slots.length > 0 && !avail.slots.some((s) => s.time === timeSlot)) {
        setTimeSlot(avail.slots[0].time);
      }
    });
  }, [bookingDate, totalDuration, timeSlot]);

  const toggleService = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (selectedIds.length === 0) {
      setErrorMsg('กรุณาเลือกอย่างน้อย 1 บริการ');
      return;
    }
    if (!customerName.trim()) {
      setErrorMsg('กรุณากรอกชื่อลูกค้า');
      return;
    }
    const cleanPhone = customerPhone.trim() || '0881876998';
    if (!isValidThaiPhone(cleanPhone)) {
      setErrorMsg('กรุณากรอกเบอร์โทรศัพท์ 9–10 หลักให้ถูกต้อง');
      return;
    }

    setSaving(true);
    try {
      const parsedCustomPrice =
        customPrice.trim() !== '' && Number.isFinite(Number(customPrice))
          ? Number(customPrice)
          : undefined;

      const created = await createBooking({
        carType,
        serviceIds: selectedIds,
        bookingDate,
        timeSlot,
        customerName: customerName.trim(),
        customerPhone: cleanPhone,
        carModel: carModel.trim(),
        licensePlate: licensePlate.trim(),
        customerNote: customerNote.trim(),
        bookingSource: 'walkin',
        customPrice: parsedCustomPrice,
        bypassLeadTime: true,
      });
      onCreated(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เพิ่มคิวหน้าร้านไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl sm:p-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">เพิ่มคิวหน้าร้าน / โทรจอง</h2>
            <p className="text-sm text-slate-500">
              บันทึกคิวลงตารางร้าน ระบบจะตัดช่องว่างหน้าเว็บลูกค้าให้อัตโนมัติ
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-12 text-base text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D4ED8]" />
            กำลังโหลดรายการบริการ...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            {/* Car type */}
            <div>
              <label className="mb-2 block text-base font-bold text-[#0F172A]">ประเภทรถ</label>
              <div className="grid grid-cols-2 gap-2">
                {CAR_TYPES.map((ct) => (
                  <button
                    key={ct.id}
                    type="button"
                    onClick={() => {
                      setCarType(ct.id);
                      setSelectedIds((prev) =>
                        prev.filter((id) => {
                          const s = services.find((svc) => svc.id === id);
                          return !s || isServiceAvailableForCarType(s, ct.id);
                        }),
                      );
                    }}
                    className={`min-h-[48px] rounded-xl border px-3 py-2 text-sm font-bold transition-colors ${
                      carType === ct.id
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-slate-200 bg-[#F8FAFC] text-[#0F172A]'
                    }`}
                  >
                    {ct.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Multi-Service */}
            <div>
              <label className="mb-2 block text-base font-bold text-[#0F172A]">
                เลือกบริการ (กดเลือกได้หลายรายการ)
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {services
                  .filter((svc) => isServiceAvailableForCarType(svc, carType))
                  .map((svc) => {
                  const selected = selectedIds.includes(svc.id);
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => toggleService(svc.id)}
                      className={`flex min-h-[52px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                        selected
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-slate-200 bg-white text-[#0F172A]'
                      }`}
                    >
                      <span className="text-sm font-bold">{svc.name}</span>
                      <span className="flex items-center gap-1.5 text-sm font-bold tabular-nums">
                        ฿{formatCurrency(getServicePrice(svc, carType))}
                        {selected && <Check className="h-4 w-4" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Date & Slot */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-base font-bold text-[#0F172A]">วันที่</label>
                <input
                  type="date"
                  required
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base font-bold text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
                  รอบเวลา (เวลาประมาณ ~{totalDuration} นาที)
                </label>
                <select
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base font-bold text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                >
                  {(availability?.slots ?? []).map((slot) => (
                    <option key={slot.time} value={slot.time}>
                      {slot.time} น. (ว่าง {slot.remaining}/{slot.capacity} คัน)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Customer Info */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                  ชื่อลูกค้า <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="เช่น พี่สมชาย (Walk-in)"
                  className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                  เบอร์โทร (ถ้าไม่มีใช้เบอร์ร้านได้)
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="เช่น 0812345678"
                  className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base tabular-nums text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">ทะเบียนรถ</label>
                <input
                  type="text"
                  value={licensePlate}
                  onChange={(e) => setLicensePlate(e.target.value)}
                  placeholder="เช่น กข 1234 นครปฐม"
                  className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                  ยี่ห้อ / รุ่น / สีรถ
                </label>
                <input
                  type="text"
                  value={carModel}
                  onChange={(e) => setCarModel(e.target.value)}
                  placeholder="เช่น Honda Civic สีขาว"
                  className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                  ราคาสุทธิ (เว้นว่าง = ฿{formatCurrency(computedPrice)})
                </label>
                <input
                  type="number"
                  min={0}
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  placeholder={String(computedPrice)}
                  className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base font-bold tabular-nums text-[#1D4ED8] outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                หมายเหตุงาน / อาการรถ
              </label>
              <input
                type="text"
                value={customerNote}
                onChange={(e) => setCustomerNote(e.target.value)}
                placeholder="เช่น ติดกล้องหน้ารถ / ลูกค้ามารอหน้าร้าน"
                className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-lg font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Plus className="h-5 w-5" />
                )}
                <span>บันทึกคิวนี้ (฿{formatCurrency(customPrice ? Number(customPrice) : computedPrice)})</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[54px] items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-3 text-base font-bold text-slate-700 hover:bg-slate-50"
              >
                ยกเลิก
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
