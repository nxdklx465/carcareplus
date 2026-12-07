'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BellRing,
  CalendarOff,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  Mail,
  Minus,
  Plus,
  QrCode,
  Save,
  Send,
  Store,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  addClosedDate,
  deletePromoCode,
  getAdminShopSettings,
  listClosedDates,
  listPromoCodes,
  removeClosedDate,
  stripSecretSettings,
  updateShopSettings,
  upsertPromoCode,
} from '@/lib/client-store';
import { updateOwnerPassword } from '@/lib/admin-auth';
import {
  THAI_WEEKDAYS_FULL,
  formatCurrency,
  formatThaiDate,
  generateTimeSlots,
  getTodayBangkok,
} from '@/lib/date-utils';
import { downloadShopQrPosterPng, getPublicBookingUrl } from '@/lib/qr-poster';
import { testTelegramConnection } from '@/lib/telegram';
import type { ClosedDate, PromoCode, PublicShopSettings, SlipVerifyProvider } from '@/types/booking';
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
  onUnauthorized: _onUnauthorized,
  onSettingsUpdated,
}: ShopSettingsManagerProps) {
  void _onUnauthorized;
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

  const [loyaltyEnabled, setLoyaltyEnabled] = useState(true);
  const [loyaltyTarget, setLoyaltyTarget] = useState(10);

  const [promptpayEnabled, setPromptpayEnabled] = useState(true);
  const [promptpayId, setPromptpayId] = useState('0881876998');
  const [promptpayName, setPromptpayName] = useState('ร้านเล็กคาร์แคร์และประดับยนต์');

  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [telegramToken, setTelegramToken] = useState('');
  const [telegramChatId, setTelegramChatId] = useState('');

  const [slipVerifyEnabled, setSlipVerifyEnabled] = useState(false);
  const [slipVerifyProvider, setSlipVerifyProvider] = useState<SlipVerifyProvider>('local');
  const [slipVerifyEndpoint, setSlipVerifyEndpoint] = useState('');
  const [slipVerifyApiKey, setSlipVerifyApiKey] = useState('');

  const [closedDates, setClosedDates] = useState<ClosedDate[]>([]);
  const [newClosedDate, setNewClosedDate] = useState<string>(() => getTodayBangkok());
  const [newClosedReason, setNewClosedReason] = useState('วันหยุดร้าน');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [savingInfo, setSavingInfo] = useState(false);
  const [savingSlots, setSavingSlots] = useState(false);
  const [savingLoyaltyTelegram, setSavingLoyaltyTelegram] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [downloadingPoster, setDownloadingPoster] = useState(false);
  const [savingClosedDate, setSavingClosedDate] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoDescInput, setPromoDescInput] = useState('');
  const [promoTypeInput, setPromoTypeInput] = useState<'fixed' | 'percent'>('fixed');
  const [promoValueInput, setPromoValueInput] = useState('50');
  const [promoMinSpendInput, setPromoMinSpendInput] = useState('200');
  const [savingPromo, setSavingPromo] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, closedList, promoList] = await Promise.all([
        getAdminShopSettings(),
        listClosedDates(),
        listPromoCodes().catch(() => [] as PromoCode[]),
      ]);
      setPromos(promoList);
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
      setLoyaltyEnabled(Boolean(s.loyalty_enabled));
      setLoyaltyTarget(Number(s.loyalty_target ?? 10));
      setPromptpayEnabled(s.promptpay_enabled !== undefined ? Boolean(s.promptpay_enabled) : true);
      setPromptpayId(s.promptpay_id || s.shop_phone || '0881876998');
      setPromptpayName(s.promptpay_name || s.shop_name);
      setTelegramEnabled(Boolean(s.telegram_enabled));
      setTelegramToken(s.telegram_bot_token ?? '');
      setTelegramChatId(s.telegram_chat_id ?? '');
      setSlipVerifyEnabled(Boolean(s.slip_verify_enabled));
      setSlipVerifyProvider(s.slip_verify_provider ?? 'local');
      setSlipVerifyEndpoint(s.slip_verify_endpoint ?? '');
      setSlipVerifyApiKey(s.slip_verify_api_key ?? '');
      setClosedDates(closedList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดการตั้งค่าร้านไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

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
      const updated = await updateShopSettings({
        shop_name: shopName,
        shop_address: shopAddress,
        shop_phone: shopPhone,
        google_maps_url: googleMapsUrl,
        business_hours_text: businessHoursText,
      });

      onSettingsUpdated(updated);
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
      const updated = await updateShopSettings({
        slot_start_time: slotStartTime,
        slot_end_time: slotEndTime,
        slot_interval_minutes: slotInterval,
        capacity_per_slot: capacity,
        closed_weekdays: closedWeekdays,
      });

      onSettingsUpdated(updated);
      setNotice('บันทึกเวลาเปิดรับคิว ช่องจอด และวันหยุดประจำสัปดาห์เรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSavingSlots(false);
    }
  };

  const handleSaveLoyaltyAndTelegram = async () => {
    setSavingLoyaltyTelegram(true);
    setNotice(null);
    setError(null);

    try {
      const updated = await updateShopSettings({
        loyalty_enabled: loyaltyEnabled,
        loyalty_target: loyaltyTarget,
        promptpay_enabled: promptpayEnabled,
        promptpay_id: promptpayId,
        promptpay_name: promptpayName,
        telegram_enabled: telegramEnabled,
        telegram_bot_token: telegramToken,
        telegram_chat_id: telegramChatId,
        slip_verify_enabled: slipVerifyEnabled,
        slip_verify_provider: slipVerifyProvider,
        slip_verify_endpoint: slipVerifyEndpoint,
        slip_verify_api_key: slipVerifyApiKey,
      });

      onSettingsUpdated(updated);
      setNotice('บันทึกตั้งค่า PromptPay บัตรสะสมแต้ม และ Telegram เรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSavingLoyaltyTelegram(false);
    }
  };

  const handleTestTelegram = async () => {
    setTestingTelegram(true);
    setNotice(null);
    setError(null);
    try {
      await testTelegramConnection(telegramToken, telegramChatId, shopName || 'ร้านเล็กคาร์แคร์');
      setNotice('ส่งข้อความทดสอบเข้า Telegram สำเร็จ! เช็กในแชทได้เลยครับ');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ส่งข้อความทดสอบไม่สำเร็จ');
    } finally {
      setTestingTelegram(false);
    }
  };

  const handleDownloadPoster = async () => {
    setDownloadingPoster(true);
    try {
      const latest = await getAdminShopSettings();
      await downloadShopQrPosterPng(stripSecretSettings(latest), getPublicBookingUrl());
    } finally {
      setDownloadingPoster(false);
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
      await addClosedDate(newClosedDate, newClosedReason.trim() || 'วันหยุดร้าน');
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
      await removeClosedDate(dateStr);
      setNotice(`ยกเลิกวันหยุด ${formatThaiDate(dateStr, 'short')} แล้ว`);
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ยกเลิกวันหยุดไม่สำเร็จ');
    }
  };

  const handleUpdateOwnerPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);

    if (newPassword.trim().length < 6) {
      setError('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setError('รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }

    setSavingPassword(true);
    try {
      await updateOwnerPassword(newPassword.trim());
      setNewPassword('');
      setConfirmPassword('');
      setNotice('ตั้งรหัสผ่านเจ้าของร้านเรียบร้อยแล้ว สามารถใช้ควบคู่กับการยืนยันอีเมลได้');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ตั้งรหัสผ่านไม่สำเร็จ');
    } finally {
      setSavingPassword(false);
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

      {/* 0. Print-Ready QR Code Poster */}
      <section className="rounded-3xl border border-blue-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#1D4ED8]">
              <QrCode className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#0F172A]">ป้าย QR Code ตั้งหน้าร้าน (พร้อมพิมพ์)</h2>
              <p className="mt-1 text-base text-slate-600">
                ดาวน์โหลดรูปโปสเตอร์ QR Code ไปปริ้นต์วางที่เคาน์เตอร์ให้ลูกค้าสแกนจองคิวครั้งถัดไปได้ทันที
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={downloadingPoster}
            onClick={() => void handleDownloadPoster()}
            className="inline-flex min-h-[54px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-base font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60"
          >
            {downloadingPoster ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Download className="h-5 w-5" />
            )}
            <span>ดาวน์โหลดป้าย QR (.png)</span>
          </button>
        </div>
      </section>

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

      {/* 3. Loyalty Card & Telegram Notifications */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="space-y-6">
          {/* Loyalty Card */}
          <div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-[#1D4ED8]">
                  <Award className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[#0F172A]">
                    บัตรสะสมแต้มออนไลน์ (ผูกเบอร์โทร)
                  </h2>
                  <p className="mt-1 text-base text-slate-600">
                    นับแต้มให้อัตโนมัติทุกครั้งที่กด &quot;ล้างเสร็จแล้ว&quot; ลูกค้าดูแต้มได้ที่หน้าเช็กสถานะ
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setLoyaltyEnabled((v) => !v)}
                className={`min-h-[48px] shrink-0 rounded-2xl border px-5 py-2 text-base font-bold ${
                  loyaltyEnabled
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-300 bg-slate-100 text-slate-700'
                }`}
              >
                {loyaltyEnabled ? 'เปิดใช้งานสะสมแต้ม' : 'ปิดสะสมแต้ม'}
              </button>
            </div>

            {loyaltyEnabled && (
              <div className="mt-4 flex items-center gap-4 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-4">
                <span className="text-base font-bold text-[#0F172A]">รับบริการครบ:</span>
                <button
                  type="button"
                  onClick={() => setLoyaltyTarget((v) => Math.max(3, v - 1))}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white"
                >
                  <Minus className="h-5 w-5" />
                </button>
                <span className="text-2xl font-bold text-[#1D4ED8] tabular-nums">
                  {loyaltyTarget} ครั้ง
                </span>
                <button
                  type="button"
                  onClick={() => setLoyaltyTarget((v) => Math.min(30, v + 1))}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white"
                >
                  <Plus className="h-5 w-5" />
                </button>
                <span className="text-sm font-semibold text-slate-600">ฟรี 1 ครั้ง</span>
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 pt-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                  <BellRing className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[#0F172A]">
                    แจ้งเตือนคิวใหม่เข้ามือถือผ่าน Telegram (ฟรี)
                  </h2>
                  <p className="mt-1 text-base text-slate-600">
                    เมื่อลูกค้าจองคิวเข้ามา ระบบจะส่งรายละเอียดแจ้งเตือนเข้า Telegram ของเจ้าของร้านทันที
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setTelegramEnabled((v) => !v)}
                className={`min-h-[48px] shrink-0 rounded-2xl border px-5 py-2 text-base font-bold ${
                  telegramEnabled
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-300 bg-slate-100 text-slate-700'
                }`}
              >
                {telegramEnabled ? 'เปิดแจ้งเตือน Telegram' : 'ปิดแจ้งเตือน'}
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                  Telegram Bot Token (จาก @BotFather)
                </label>
                <input
                  type="text"
                  value={telegramToken}
                  onChange={(e) => setTelegramToken(e.target.value)}
                  placeholder="เช่น 123456789:ABCdefGHIjklMNO..."
                  className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                  Chat ID (จาก @userinfobot)
                </label>
                <input
                  type="text"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder="เช่น 987654321"
                  className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm tabular-nums text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                disabled={savingLoyaltyTelegram}
                onClick={() => void handleSaveLoyaltyAndTelegram()}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-base font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60"
              >
                {savingLoyaltyTelegram ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Save className="h-5 w-5" />
                )}
                <span>บันทึกสะสมแต้มและแจ้งเตือน</span>
              </button>

              <button
                type="button"
                disabled={testingTelegram || !telegramToken || !telegramChatId}
                onClick={() => void handleTestTelegram()}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-5 py-3 text-base font-bold text-[#0F172A] hover:bg-slate-100 disabled:opacity-50"
              >
                {testingTelegram ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Send className="h-5 w-5 text-[#1D4ED8]" />
                )}
                <span>ทดสอบส่งข้อความ Telegram</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Calendar for Special Closed Dates */}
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

      {/* 5. Owner Account Email Security & Optional Password */}
      <section className="rounded-3xl border border-blue-200 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#1D4ED8]">
            <QrCode className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              ตั้งค่ารับสแกนจ่ายเงิน PromptPay QR ผ่านเว็บ
            </h2>
            <p className="mt-1 text-base text-slate-600">
              กรอกเบอร์พร้อมเพย์หรือเลขบัตรประชาชน/ผู้เสียภาษี เพื่อให้เว็บสร้าง QR พร้อมเพย์ฝังยอดเงินให้ลูกค้าสแกนจ่ายได้ทันที
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
            <div>
              <p className="text-base font-bold text-[#0F172A]">เปิดรับชำระผ่าน PromptPay QR บนเว็บ</p>
              <p className="text-xs text-slate-500">
                ลูกค้าสามารถเลือกสแกนจ่ายพร้อมแนบสลิป หรือเลือกชำระเงินสดหน้าร้านได้
              </p>
            </div>
            <input
              type="checkbox"
              checked={promptpayEnabled}
              onChange={(e) => setPromptpayEnabled(e.target.checked)}
              className="h-6 w-6 accent-[#1D4ED8]"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
                เบอร์พร้อมเพย์ (10 หลัก) หรือ เลขผู้เสียภาษี (13 หลัก)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={promptpayId}
                onChange={(e) => setPromptpayId(e.target.value)}
                placeholder="เช่น 0881876998"
                className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base font-bold tabular-nums text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
                ชื่อบัญชีรับเงิน (แสดงใต้ QR)
              </label>
              <input
                type="text"
                value={promptpayName}
                onChange={(e) => setPromptpayName(e.target.value)}
                placeholder="เช่น ร้านเล็กคาร์แคร์และประดับยนต์"
                className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <p className="text-base font-bold text-[#0F172A]">ระบบตรวจสลิปอัตโนมัติ (กันสลิปซ้ำ / SlipOK / EasySlip)</p>
                <p className="text-xs text-slate-500">
                  โหมด Local ตรวจจับสลิปซ้ำอัตโนมัติฟรี หรือเชื่อมต่อ API ของ SlipOK / EasySlip เพื่อตรวจยอดเงินจริง
                </p>
              </div>
              <input
                type="checkbox"
                checked={slipVerifyEnabled}
                onChange={(e) => setSlipVerifyEnabled(e.target.checked)}
                className="h-5 w-5 accent-[#1D4ED8]"
              />
            </label>

            {slipVerifyEnabled && (
              <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">ผู้ให้บริการตรวจสลิป</label>
                  <select
                    value={slipVerifyProvider}
                    onChange={(e) => setSlipVerifyProvider(e.target.value as SlipVerifyProvider)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#0F172A]"
                  >
                    <option value="local">Local (ตรวจสลิปซ้ำฟรี)</option>
                    <option value="slipok">SlipOK API</option>
                    <option value="easyslip">EasySlip API</option>
                    <option value="custom">Custom Endpoint</option>
                  </select>
                </div>

                {slipVerifyProvider !== 'local' && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">API Endpoint URL</label>
                      <input
                        type="url"
                        value={slipVerifyEndpoint}
                        onChange={(e) => setSlipVerifyEndpoint(e.target.value)}
                        placeholder={
                          slipVerifyProvider === 'slipok'
                            ? 'https://api.slipok.com/api/line/apikey/...'
                            : 'https://developer.easyslip.com/api/v1/verify'
                        }
                        className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">API Key / Secret</label>
                      <input
                        type="password"
                        value={slipVerifyApiKey}
                        onChange={(e) => setSlipVerifyApiKey(e.target.value)}
                        placeholder="กรอก API Key (เก็บใน shop_secrets)"
                        className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A]"
                      />
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={savingLoyaltyTelegram}
            onClick={() => void handleSaveLoyaltyAndTelegram()}
            className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-lg font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60 sm:w-auto"
          >
            {savingLoyaltyTelegram ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Save className="h-5 w-5" />
            )}
            <span>บันทึกการตั้งค่า PromptPay และตรวจสลิป</span>
          </button>
        </div>
      </section>

      {/* 6. Owner Account Email Security & Optional Password */}
      <form
        onSubmit={handleUpdateOwnerPassword}
        className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-[#0F172A]">
            <KeyRound className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              ความปลอดภัยบัญชีเจ้าของร้าน (ยืนยันผ่านอีเมล)
            </h2>
            <p className="mt-1 text-base text-slate-600">
              ล็อกสิทธิ์เข้าจัดการร้านเฉพาะบัญชีอีเมลเจ้าของร้านที่ได้รับอนุญาตเท่านั้น
              (สามารถตั้งรหัสผ่านเสริมเพื่อใช้ล็อกอินควบคู่กับการยืนยันอีเมลได้)
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
              ตั้ง / เปลี่ยนรหัสผ่านเจ้าของร้าน (อย่างน้อย 6 ตัว)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="กรอกรหัสผ่านใหม่"
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
              ยืนยันรหัสผ่านใหม่
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="กรอกรหัสผ่านซ้ำอีกครั้ง"
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingPassword}
          className="mt-5 inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F172A] px-6 py-3 text-lg font-bold text-white hover:bg-slate-800 disabled:opacity-60 sm:w-auto"
        >
          {savingPassword ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <KeyRound className="h-5 w-5" />
          )}
          <span>บันทึกรหัสผ่านเจ้าของร้าน</span>
        </button>

        <div className="mt-5 flex flex-col gap-2 rounded-2xl border border-blue-200 bg-[#EFF6FF] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#1D4ED8]" />
            <div>
              <p className="text-sm font-bold text-[#0F172A]">
                ตั้งค่า Custom SMTP (ส่งอีเมล OTP ไม่จำกัด)
              </p>
              <p className="text-xs text-slate-600">
                ค่าเริ่มต้นของ Supabase ฟรีส่ง OTP ได้ 2 ฉบับ/ชม. หากต้องการส่งไม่จำกัดสามารถตั้งค่า SMTP (เช่น Resend/Gmail) ใน Supabase ได้เลย
              </p>
            </div>
          </div>
          <a
            href="https://supabase.com/dashboard/project/sssfjeoryvzxtcaopazn/auth/smtp"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 text-sm font-bold text-white hover:bg-[#1E40AF]"
          >
            <span>เปิดหน้า SMTP</span>
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </form>

      {/* 6. Promo Codes Manager */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-[#1D4ED8]">
            <Tag className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              จัดการโค้ดส่วนลด / คูปองโปรโมชั่น
            </h2>
            <p className="mt-1 text-base text-slate-600">
              สร้างโค้ดส่วนลดให้ลูกค้ากรอกในหน้าจองคิว (ลดเป็นบาท หรือ ลดเป็นเปอร์เซ็นต์)
            </p>
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            setNotice(null);
            setSavingPromo(true);
            try {
              await upsertPromoCode({
                code: promoCodeInput,
                description: promoDescInput,
                discount_type: promoTypeInput,
                discount_value: Number(promoValueInput),
                min_spend: Number(promoMinSpendInput || 0),
                is_active: true,
              });
              setPromoCodeInput('');
              setPromoDescInput('');
              setPromos(await listPromoCodes());
              setNotice('เพิ่มโค้ดส่วนลดเรียบร้อยแล้ว');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'เพิ่มโค้ดส่วนลดไม่สำเร็จ');
            } finally {
              setSavingPromo(false);
            }
          }}
          className="mt-5 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 sm:grid-cols-12"
        >
          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs font-bold text-slate-600">รหัสโค้ด *</label>
            <input
              type="text"
              required
              value={promoCodeInput}
              onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
              placeholder="เช่น WASH100"
              className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold uppercase text-[#0F172A]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-600">ประเภท</label>
            <select
              value={promoTypeInput}
              onChange={(e) => setPromoTypeInput(e.target.value as 'fixed' | 'percent')}
              className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#0F172A]"
            >
              <option value="fixed">ลด (บาท)</option>
              <option value="percent">ลด (%)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-600">มูลค่าลด *</label>
            <input
              type="number"
              required
              min={1}
              value={promoValueInput}
              onChange={(e) => setPromoValueInput(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-[#0F172A] tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-600">ขั้นต่ำ (บาท)</label>
            <input
              type="number"
              min={0}
              value={promoMinSpendInput}
              onChange={(e) => setPromoMinSpendInput(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-[#0F172A] tabular-nums"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs font-bold text-slate-600">คำอธิบาย</label>
            <input
              type="text"
              value={promoDescInput}
              onChange={(e) => setPromoDescInput(e.target.value)}
              placeholder="เช่น โปรวันหยุด"
              className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A]"
            />
          </div>
          <div className="sm:col-span-12">
            <button
              type="submit"
              disabled={savingPromo}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {savingPromo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              <span>สร้างโค้ดส่วนลด</span>
            </button>
          </div>
        </form>

        {promos.length > 0 && (
          <div className="mt-4 space-y-2.5">
            {promos.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 py-3"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-[#0F172A] px-2.5 py-0.5 text-sm font-bold tracking-wider text-white">
                      {p.code}
                    </span>
                    <span className="text-sm font-bold text-[#1D4ED8] tabular-nums">
                      {p.discount_type === 'percent'
                        ? `ลด ${p.discount_value}%`
                        : `ลด ฿${formatCurrency(p.discount_value)}`}
                    </span>
                    {p.min_spend > 0 && (
                      <span className="text-xs text-slate-500 tabular-nums">
                        (ขั้นต่ำ ฿{formatCurrency(p.min_spend)})
                      </span>
                    )}
                    <span className="text-xs text-slate-400 tabular-nums">
                      ใช้แล้ว {p.usage_count} ครั้ง
                    </span>
                  </div>
                  {p.description && <p className="mt-0.5 text-xs text-slate-600">{p.description}</p>}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await upsertPromoCode({
                        id: p.id,
                        code: p.code,
                        description: p.description,
                        discount_type: p.discount_type,
                        discount_value: p.discount_value,
                        min_spend: p.min_spend,
                        is_active: !p.is_active,
                      });
                      setPromos(await listPromoCodes());
                    }}
                    className={`min-h-[38px] rounded-xl border px-3 text-xs font-bold ${
                      p.is_active
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-500'
                    }`}
                  >
                    {p.is_active ? 'เปิดใช้งาน' : 'ปิดอยู่'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deletePromoCode(p.id);
                      setPromos(await listPromoCodes());
                    }}
                    aria-label="ลบโค้ดส่วนลด"
                    className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
