'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarOff,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  Minus,
  Plus,
  Save,
  Store,
  Trash2,
} from 'lucide-react';
import {
  THAI_WEEKDAYS_FULL,
  formatThaiDate,
  generateTimeSlots,
  getTodayBangkok,
} from '@/lib/date-utils';
import type { ClosedDate, PublicShopSettings } from '@/types/booking';
import { ThaiCalendar } from '../booking/ThaiCalendar';

interface ShopSettingsManagerProps {
  onUnauthorized: () => void;
  onSettingsUpdated: (settings: PublicShopSettings) => void;
}

const WEEKDAY_BUTTONS = [
  { idx: 1, label: 'วันจันทร์' },
  { idx: 2, label: 'วันอังคาร' },
  { idx: 3, label: 'วันพุธ' },
  { idx: 4, label: 'วันพฤหัสบดี' },
  { idx: 5, label: 'วันศุกร์' },
  { idx: 6, label: 'วันเสาร์' },
  { idx: 0, label: 'วันอาทิตย์' },
];

export function ShopSettingsManager({
  onUnauthorized,
  onSettingsUpdated,
}: ShopSettingsManagerProps) {
  const [loading, setLoading] = useState(true);

  const [shopName, setShopName] = useState('');
  const [shopAddress, setShopAddress] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');
  const [businessHoursText, setBusinessHoursText] = useState('');

  const [slotStartTime, setSlotStartTime] = useState('07:30');
  const [slotEndTime, setSlotEndTime] = useState('16:30');
  const [slotInterval, setSlotInterval] = useState<30 | 60>(60);
  const [capacity, setCapacity] = useState(2);
  const [closedWeekdays, setClosedWeekdays] = useState<number[]>([1]);

  const [closedDates, setClosedDates] = useState<ClosedDate[]>([]);
  const [newClosedDate, setNewClosedDate] = useState<string>(() => getTodayBangkok());
  const [newClosedReason, setNewClosedReason] = useState('วันหยุดร้าน');

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const [savingInfo, setSavingInfo] = useState(false);
  const [savingSlots, setSavingSlots] = useState(false);
  const [savingClosedDate, setSavingClosedDate] = useState(false);
  const [savingPin, setSavingPin] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/settings', { cache: 'no-store' });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'โหลดการตั้งค่าร้านไม่สำเร็จ');

      const s = data.settings as PublicShopSettings;
      setShopName(s.shop_name);
      setShopAddress(s.shop_address);
      setShopPhone(s.shop_phone);
      setGoogleMapsUrl(s.google_maps_url);
      setBusinessHoursText(s.business_hours_text);
      setSlotStartTime(s.slot_start_time);
      setSlotEndTime(s.slot_end_time);
      setSlotInterval(s.slot_interval_minutes);
      setCapacity(s.capacity_per_slot);
      setClosedWeekdays(s.closed_weekdays ?? [1]);
      setClosedDates((data.closedDates ?? []) as ClosedDate[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดการตั้งค่าร้านไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const previewSlots = useMemo(
    () => generateTimeSlots(slotStartTime, slotEndTime, slotInterval),
    [slotStartTime, slotEndTime, slotInterval],
  );

  const handleSaveShopInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInfo(true);
    setNotice(null);
    setError(null);

    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shop_name: shopName,
          shop_address: shopAddress,
          shop_phone: shopPhone,
          google_maps_url: googleMapsUrl,
          business_hours_text: businessHoursText,
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'บันทึกข้อมูลร้านไม่สำเร็จ');

      onSettingsUpdated(data.settings as PublicShopSettings);
      setNotice('บันทึกข้อมูลร้านค้าเรียบร้อยแล้ว (อัปเดตหน้าเว็บลูกค้าทันที)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกข้อมูลร้านไม่สำเร็จ');
    } finally {
      setSavingInfo(false);
    }
  };

  const handleSaveSlotsAndHolidays = async () => {
    setSavingSlots(true);
    setNotice(null);
    setError(null);

    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slot_start_time: slotStartTime,
          slot_end_time: slotEndTime,
          slot_interval_minutes: slotInterval,
          capacity_per_slot: capacity,
          closed_weekdays: closedWeekdays,
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'บันทึกการตั้งค่าเวลาจองไม่สำเร็จ');

      onSettingsUpdated(data.settings as PublicShopSettings);
      setNotice('บันทึกเวลาเปิดรับคิว ช่องจอด และวันหยุดประจำสัปดาห์เรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSavingSlots(false);
    }
  };

  const toggleWeekday = (dayIdx: number) => {
    setClosedWeekdays((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx],
    );
  };

  const handleAddClosedDate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingClosedDate(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch('/api/admin/closed-dates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: newClosedDate,
          reason: newClosedReason.trim() || 'วันหยุดร้าน',
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ปิดรับคิวไม่สำเร็จ');

      setNotice(`ปิดรับคิววันที่ ${formatThaiDate(newClosedDate, 'short')} เรียบร้อยแล้ว`);
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ปิดรับคิวไม่สำเร็จ');
    } finally {
      setSavingClosedDate(false);
    }
  };

  const handleRemoveClosedDate = async (dateStr: string) => {
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/closed-dates?date=${encodeURIComponent(dateStr)}`, {
        method: 'DELETE',
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ยกเลิกวันหยุดไม่สำเร็จ');

      setNotice(`ยกเลิกวันหยุด ${formatThaiDate(dateStr, 'short')} แล้ว`);
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ดำเนินการไม่สำเร็จ');
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);

    if (newPin.trim() !== confirmPin.trim()) {
      setError('รหัส PIN ใหม่และยืนยันรหัส PIN ไม่ตรงกัน');
      return;
    }

    setSavingPin(true);
    try {
      const res = await fetch('/api/admin/pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPin: currentPin.trim(),
          newPin: newPin.trim(),
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'เปลี่ยนรหัส PIN ไม่สำเร็จ');

      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setNotice('เปลี่ยนรหัส PIN ใหม่เรียบร้อยแล้ว (ใช้รหัสใหม่เข้าสู่ระบบในครั้งถัดไป)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เปลี่ยนรหัส PIN ไม่สำเร็จ');
    } finally {
      setSavingPin(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-3xl border border-slate-200 bg-white py-16 text-base text-slate-600">
        <Loader2 className="mr-2 h-6 w-6 animate-spin text-[#1D4ED8]" />
        กำลังโหลดการตั้งค่าร้าน...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-base font-semibold text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-base font-semibold text-rose-800">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* 1. Shop Information */}
      <form
        onSubmit={handleSaveShopInfo}
        className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-[#1D4ED8]">
            <Store className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">ข้อมูลร้านค้า (แสดงหน้าเว็บลูกค้า)</h2>
            <p className="mt-1 text-base text-slate-600">
              แก้ไขชื่อร้าน เบอร์โทร ลิงก์แผนที่ และข้อความเวลาเปิด-ปิดได้ทันที
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-base font-bold text-[#0F172A]">ชื่อร้าน</label>
            <input
              type="text"
              required
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
              เบอร์โทรศัพท์
            </label>
            <input
              type="tel"
              required
              value={shopPhone}
              onChange={(e) => setShopPhone(e.target.value)}
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base tabular-nums text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-base font-bold text-[#0F172A]">ที่อยู่ร้าน</label>
            <input
              type="text"
              value={shopAddress}
              onChange={(e) => setShopAddress(e.target.value)}
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
              ข้อความเวลาเปิด-ปิดร้าน
            </label>
            <input
              type="text"
              required
              value={businessHoursText}
              onChange={(e) => setBusinessHoursText(e.target.value)}
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
              ลิงก์แผนที่ Google Maps
            </label>
            <input
              type="url"
              value={googleMapsUrl}
              onChange={(e) => setGoogleMapsUrl(e.target.value)}
              placeholder="https://maps.app.goo.gl/..."
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingInfo}
          className="mt-5 inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-lg font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60 sm:w-auto"
        >
          {savingInfo ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
          <span>บันทึกข้อมูลร้านค้า</span>
        </button>
      </form>

      {/* 2. Slot Times, Capacity & Weekly Holidays */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-[#1D4ED8]">
            <Clock className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              เวลาเปิดรับคิว ช่องจอด และวันหยุดประจำสัปดาห์
            </h2>
            <p className="mt-1 text-base text-slate-600">
              กำหนดช่วงเวลารับคิว ระยะห่างต่อรอบ จำนวนรถที่รับได้ และวันที่ร้านหยุดเป็นประจำทุกสัปดาห์
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
              เริ่มรับคิวรอบแรก
            </label>
            <input
              type="time"
              value={slotStartTime}
              onChange={(e) => setSlotStartTime(e.target.value)}
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-lg font-bold tabular-nums text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
              รับคิวรอบสุดท้าย
            </label>
            <input
              type="time"
              value={slotEndTime}
              onChange={(e) => setSlotEndTime(e.target.value)}
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-lg font-bold tabular-nums text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
              ระยะห่างต่อรอบ
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSlotInterval(30)}
                className={`min-h-[52px] rounded-xl border text-base font-bold transition-colors ${
                  slotInterval === 30
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-slate-200 bg-[#F8FAFC] text-slate-700'
                }`}
              >
                30 นาที
              </button>
              <button
                type="button"
                onClick={() => setSlotInterval(60)}
                className={`min-h-[52px] rounded-xl border text-base font-bold transition-colors ${
                  slotInterval === 60
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-slate-200 bg-[#F8FAFC] text-slate-700'
                }`}
              >
                60 นาที
              </button>
            </div>
          </div>
        </div>

        {/* Preview generated slots */}
        <div className="mt-4 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-4">
          <p className="text-sm font-bold text-slate-600 tabular-nums">
            รอบเวลาที่ลูกค้าจะเลือกได้ ({previewSlots.length} รอบ):
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {previewSlots.map((slot) => (
              <span
                key={slot}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold tabular-nums text-[#0F172A]"
              >
                {slot} น.
              </span>
            ))}
          </div>
        </div>

        {/* Capacity per slot */}
        <div className="mt-5 border-t border-slate-200 pt-5">
          <p className="text-base font-bold text-[#0F172A]">จำนวนช่องจอดรับรถสูงสุดต่อรอบ</p>
          <div className="mt-3 flex items-center gap-4">
            <button
              type="button"
              onClick={() => setCapacity((v) => Math.max(1, v - 1))}
              aria-label="ลดจำนวนช่องจอด"
              className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-[#F8FAFC] text-[#0F172A] hover:bg-slate-100"
            >
              <Minus className="h-6 w-6" />
            </button>
            <div className="min-w-[120px] text-center">
              <span className="text-4xl font-bold text-[#1D4ED8] tabular-nums">{capacity}</span>
              <span className="block text-sm font-semibold text-slate-500">คัน / รอบเวลา</span>
            </div>
            <button
              type="button"
              onClick={() => setCapacity((v) => Math.min(20, v + 1))}
              aria-label="เพิ่มจำนวนช่องจอด"
              className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-[#F8FAFC] text-[#0F172A] hover:bg-slate-100"
            >
              <Plus className="h-6 w-6" />
            </button>
          </div>
        </div>

        {/* Closed Weekdays */}
        <div className="mt-5 border-t border-slate-200 pt-5">
          <p className="text-base font-bold text-[#0F172A]">
            วันหยุดประจำสัปดาห์ (กดเลือกวันที่ร้านปิดทุกสัปดาห์)
          </p>
          <p className="mt-0.5 text-sm text-slate-500">
            ค่าเริ่มต้นปิดทุกวันจันทร์ • วันที่เลือกเป็นสีแดงลูกค้าจะจองคิวไม่ได้
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {WEEKDAY_BUTTONS.map((day) => {
              const isClosed = closedWeekdays.includes(day.idx);
              return (
                <button
                  key={day.idx}
                  type="button"
                  onClick={() => toggleWeekday(day.idx)}
                  className={`min-h-[50px] rounded-2xl border px-3 py-2 text-base font-bold transition-colors ${
                    isClosed
                      ? 'border-rose-500 bg-rose-50 text-rose-800'
                      : 'border-slate-200 bg-[#F8FAFC] text-[#0F172A] hover:bg-slate-100'
                  }`}
                >
                  {day.label} {isClosed ? '(ปิด)' : '(เปิด)'}
                </button>
              );
            })}
          </div>
          {closedWeekdays.length > 0 && (
            <p className="mt-2.5 text-sm font-semibold text-rose-700">
              หยุดประจำทุก:{' '}
              {closedWeekdays.map((idx) => `วัน${THAI_WEEKDAYS_FULL[idx]}`).join(', ')}
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={savingSlots}
          onClick={() => void handleSaveSlotsAndHolidays()}
          className="mt-6 inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-lg font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60 sm:w-auto"
        >
          {savingSlots ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
          <span>บันทึกเวลาจอง ช่องจอด และวันหยุดประจำสัปดาห์</span>
        </button>
      </section>

      {/* 3. Calendar for Special Closed Dates */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <CalendarOff className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">ปฏิทินจัดการวันหยุดพิเศษ</h2>
            <p className="mt-1 text-base text-slate-600">
              กดเลือกวันที่ต้องการ &quot;ปิดรับคิว&quot; (เช่น วันหยุดนักขัตฤกษ์ หรือวันที่ช่างไม่อยู่) และยกเลิกวันหยุดได้ง่ายๆ
            </p>
          </div>
        </div>

        <div className="mt-5">
          <ThaiCalendar
            selectedDate={newClosedDate}
            onSelectDate={setNewClosedDate}
            closedDates={closedDates}
            closedWeekdays={closedWeekdays}
          />
        </div>

        <form
          onSubmit={handleAddClosedDate}
          className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 sm:grid-cols-3"
        >
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
              วันที่เลือกปิดรับคิว
            </label>
            <input
              type="date"
              required
              min={getTodayBangkok()}
              value={newClosedDate}
              onChange={(e) => setNewClosedDate(e.target.value)}
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base font-bold text-[#0F172A] outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
              เหตุผล (แสดงให้ลูกค้าเห็น)
            </label>
            <input
              type="text"
              value={newClosedReason}
              onChange={(e) => setNewClosedReason(e.target.value)}
              placeholder="เช่น ช่างไม่อยู่ / วันหยุดพิเศษ"
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={savingClosedDate}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-base font-bold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {savingClosedDate ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <CalendarOff className="h-5 w-5" />
              )}
              <span>ปิดรับคิววันที่เลือก</span>
            </button>
          </div>
        </form>

        <div className="mt-5">
          <h3 className="text-base font-bold text-[#0F172A]">
            รายการวันหยุดพิเศษที่ตั้งไว้ ({closedDates.length} วัน)
          </h3>

          {closedDates.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">ยังไม่มีวันหยุดพิเศษที่ตั้งไว้</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {closedDates.map((item) => (
                <div
                  key={item.id || item.closed_date}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/50 p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-base font-bold text-[#0F172A]">
                      {formatThaiDate(item.closed_date, 'long')}
                    </p>
                    <p className="text-sm text-rose-700">เหตุผล: {item.reason}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleRemoveClosedDate(item.closed_date)}
                    className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-base font-bold text-[#0F172A] hover:bg-slate-50"
                  >
                    <Trash2 className="h-4 w-4 text-rose-600" />
                    <span>ยกเลิกวันหยุด (เปิดรับคิว)</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. Change Admin PIN */}
      <form
        onSubmit={handleChangePin}
        className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-[#0F172A]">
            <KeyRound className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">เปลี่ยนรหัส PIN เข้าระบบเจ้าของร้าน</h2>
            <p className="mt-1 text-base text-slate-600">
              ตั้งรหัสตัวเลข 4–10 หลักที่จำง่ายสำหรับคนที่บ้าน
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
              รหัส PIN ปัจจุบัน
            </label>
            <input
              type="password"
              inputMode="numeric"
              required
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value)}
              placeholder="กรอกรหัสเดิม"
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-lg font-bold tracking-widest text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
              รหัส PIN ใหม่ (4–10 หลัก)
            </label>
            <input
              type="password"
              inputMode="numeric"
              required
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="เช่น 246810"
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-lg font-bold tracking-widest text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
              ยืนยันรหัส PIN ใหม่
            </label>
            <input
              type="password"
              inputMode="numeric"
              required
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value)}
              placeholder="กรอกซ้ำอีกครั้ง"
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-lg font-bold tracking-widest text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingPin}
          className="mt-5 inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F172A] px-6 py-3 text-lg font-bold text-white hover:bg-slate-800 disabled:opacity-60 sm:w-auto"
        >
          {savingPin ? <Loader2 className="h-5 w-5 animate-spin" /> : <KeyRound className="h-5 w-5" />}
          <span>บันทึกรหัส PIN ใหม่</span>
        </button>
      </form>
    </div>
  );
}
