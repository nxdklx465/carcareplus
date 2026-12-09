'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BellRing,
  CalendarOff,
  Check,
  CheckCircle2,
  Clock,
  Copy,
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
  ShieldCheck,
  Store,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  addClosedDate,
  getAdminShopSettings,
  listClosedDates,
  removeClosedDate,
  stripSecretSettings,
  updateShopSettings,
} from '@/lib/client-store';
import { updateOwnerPassword } from '@/lib/admin-auth';
import {
  THAI_WEEKDAYS_FULL,
  formatThaiDate,
  generateTimeSlots,
  getTodayBangkok,
} from '@/lib/date-utils';
import { downloadShopQrPosterPng, getPublicBookingUrl } from '@/lib/qr-poster';
import { testTelegramConnection } from '@/lib/telegram';
import {
  ALLOWED_SLOT_INTERVALS,
  type ClosedDate,
  type PublicShopSettings,
  type SlipVerifyProvider,
  type SlotIntervalMinutes,
} from '@/types/booking';
import { ThaiCalendar } from '../booking/ThaiCalendar';

export type SettingsSectionId = 'shop' | 'schedule' | 'payment' | 'advanced';

interface ShopSettingsManagerProps {
  onUnauthorized: () => void;
  onSettingsUpdated: (settings: PublicShopSettings) => void;
  initialSection?: SettingsSectionId;
}

const WEEKDAY_BUTTONS = [
  { idx: 1, label: 'จันทร์' },
  { idx: 2, label: 'อังคาร' },
  { idx: 3, label: 'พุธ' },
  { idx: 4, label: 'พฤหัสฯ' },
  { idx: 5, label: 'ศุกร์' },
  { idx: 6, label: 'เสาร์' },
  { idx: 0, label: 'อาทิตย์' },
];

const SETTINGS_TABS: Array<{
  id: SettingsSectionId;
  label: string;
  desc: string;
  icon: typeof Store;
}> = [
  { id: 'shop', label: 'ข้อมูลร้าน & QR', desc: 'ชื่อร้าน เบอร์ แผนที่', icon: Store },
  { id: 'schedule', label: 'วันหยุด & เวลา', desc: 'ปิดร้าน ช่องล้าง รอบคิว', icon: CalendarOff },
  { id: 'payment', label: 'พร้อมเพย์', desc: 'รับโอน PromptPay', icon: QrCode },
  { id: 'advanced', label: 'ขั้นสูง', desc: 'Telegram Push รหัสผ่าน', icon: Wrench },
];

export function ShopSettingsManager({
  onUnauthorized: _onUnauthorized,
  onSettingsUpdated,
  initialSection = 'shop',
}: ShopSettingsManagerProps) {
  void _onUnauthorized;
  const [section, setSection] = useState<SettingsSectionId>(initialSection);
  const [loading, setLoading] = useState(true);

  const [shopName, setShopName] = useState('');
  const [shopAddress, setShopAddress] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');
  const [businessHoursText, setBusinessHoursText] = useState('');

  const [slotStartTime, setSlotStartTime] = useState('07:30');
  const [slotEndTime, setSlotEndTime] = useState('16:30');
  const [slotInterval, setSlotInterval] = useState<SlotIntervalMinutes>(60);
  const [capacity, setCapacity] = useState(2);
  const [maxBookingsPerDay, setMaxBookingsPerDay] = useState(0);
  const [closedWeekdays, setClosedWeekdays] = useState<number[]>([1]);

  const [loyaltyEnabled, setLoyaltyEnabled] = useState(true);
  const [loyaltyTarget, setLoyaltyTarget] = useState(10);

  const [promptpayEnabled, setPromptpayEnabled] = useState(true);
  const [promptpayId, setPromptpayId] = useState('0881876998');
  const [promptpayName, setPromptpayName] = useState('ร้านเล็กคาร์แคร์และประดับยนต์');

  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [telegramToken, setTelegramToken] = useState('');
  const [telegramChatId, setTelegramChatId] = useState('');

  const [vapidPublicKey, setVapidPublicKey] = useState('');
  const [vapidPrivateKey, setVapidPrivateKey] = useState('');
  const [vapidSubject, setVapidSubject] = useState('mailto:admin@carcare.local');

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
  const [savingPayment, setSavingPayment] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [downloadingPoster, setDownloadingPoster] = useState(false);
  const [copiedMapsLink, setCopiedMapsLink] = useState(false);
  const [savingClosedDate, setSavingClosedDate] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, closedList] = await Promise.all([getAdminShopSettings(), listClosedDates()]);
      setShopName(s.shop_name);
      setShopAddress(s.shop_address);
      setShopPhone(s.shop_phone);
      setGoogleMapsUrl(s.google_maps_url);
      setBusinessHoursText(s.business_hours_text);
      setSlotStartTime(s.slot_start_time);
      setSlotEndTime(s.slot_end_time);
      setSlotInterval(s.slot_interval_minutes);
      setCapacity(s.capacity_per_slot);
      setMaxBookingsPerDay(Number(s.max_bookings_per_day ?? 0));
      setClosedWeekdays(s.closed_weekdays ?? [1]);
      setLoyaltyEnabled(Boolean(s.loyalty_enabled));
      setLoyaltyTarget(Number(s.loyalty_target ?? 10));
      setPromptpayEnabled(s.promptpay_enabled !== undefined ? Boolean(s.promptpay_enabled) : true);
      setPromptpayId(s.promptpay_id || s.shop_phone || '0881876998');
      setPromptpayName(s.promptpay_name || s.shop_name);
      setTelegramEnabled(Boolean(s.telegram_enabled));
      setTelegramToken(s.telegram_bot_token ?? '');
      setTelegramChatId(s.telegram_chat_id ?? '');
      setVapidPublicKey(s.vapid_public_key || s.web_push_public_key || '');
      setVapidPrivateKey(s.vapid_private_key ?? '');
      setVapidSubject(s.vapid_subject || 'mailto:admin@carcare.local');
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
      setNotice('บันทึกข้อมูลร้านเรียบร้อยแล้ว (อัปเดตหน้าเว็บลูกค้าทันที)');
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
        max_bookings_per_day: maxBookingsPerDay,
        closed_weekdays: closedWeekdays,
      });
      onSettingsUpdated(updated);
      setNotice('บันทึกเวลาเปิดรับคิว ช่องจอด โควตาต่อวัน และวันหยุดประจำสัปดาห์เรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSavingSlots(false);
    }
  };

  const handleSavePaymentAndAdvanced = async () => {
    setSavingPayment(true);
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
        web_push_public_key: vapidPublicKey,
        vapid_public_key: vapidPublicKey,
        vapid_private_key: vapidPrivateKey,
        vapid_subject: vapidSubject,
        slip_verify_enabled: slipVerifyEnabled,
        slip_verify_provider: slipVerifyProvider,
        slip_verify_endpoint: slipVerifyEndpoint,
        slip_verify_api_key: slipVerifyApiKey,
      });
      onSettingsUpdated(updated);
      setNotice('บันทึกการตั้งค่าเรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSavingPayment(false);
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

  const handleCopyBookingLink = async () => {
    try {
      const url = getPublicBookingUrl();
      await navigator.clipboard.writeText(url);
      setCopiedMapsLink(true);
      setTimeout(() => setCopiedMapsLink(false), 2500);
    } catch {
      // ignore clipboard errors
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
      setNotice(`เปิดรับคิววันที่ ${formatThaiDate(dateStr, 'short')} แล้ว`);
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
      setError('รหัสผ่านใหม่ต้องยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setError('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
      return;
    }
    setSavingPassword(true);
    try {
      await updateOwnerPassword(newPassword.trim());
      setNewPassword('');
      setConfirmPassword('');
      setNotice('ตั้งรหัสผ่านเจ้าของร้านเรียบร้อยแล้ว');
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
    <div className="space-y-4">
      {/* 4 Bite-Sized Settings Category Tabs */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SETTINGS_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSection(tab.id);
                setNotice(null);
                setError(null);
              }}
              className={`flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-left transition-colors ${
                active
                  ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white shadow-sm'
                  : 'border-slate-200 bg-white text-[#0F172A] hover:border-blue-200 hover:bg-blue-50/40'
              }`}
            >
              <div className="flex items-center gap-2">
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-[#1D4ED8]'}`} />
                <span className="text-sm font-bold">{tab.label}</span>
              </div>
              <span className={`text-[11px] ${active ? 'text-blue-100' : 'text-slate-500'}`}>
                {tab.desc}
              </span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-800">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* SECTION 1: SHOP INFO & QR POSTER */}
      {section === 'shop' && (
        <div className="space-y-4">
          <section className="space-y-3 rounded-3xl border border-blue-200 bg-[#EFF6FF]/60 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1D4ED8] text-white">
                  <QrCode className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">ป้าย QR & ลิงก์สำหรับ Google Maps / LINE</h2>
                  <p className="text-xs text-slate-600">
                    คัดลอกลิงก์ไปใส่ช่อง &quot;เว็บไซต์ / จองออนไลน์&quot; ใน Google Maps หรือโหลดป้าย QR ตั้งหน้าร้าน
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyBookingLink()}
                  className="inline-flex min-h-[46px] flex-1 shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-blue-200 bg-white px-4 text-sm font-bold text-[#1D4ED8] hover:bg-blue-50 sm:flex-none"
                >
                  {copiedMapsLink ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600" />
                      <span className="text-emerald-700">คัดลอกลิงก์แล้ว!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>คัดลอกลิงก์ร้าน</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={downloadingPoster}
                  onClick={() => void handleDownloadPoster()}
                  className="inline-flex min-h-[46px] flex-1 shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-4 text-sm font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60 sm:flex-none"
                >
                  {downloadingPoster ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  <span>โหลดป้าย QR (.png)</span>
                </button>
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(getPublicBookingUrl())}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#1877F2] px-4 text-sm font-bold text-white hover:bg-[#166FE5]"
                >
                  <span>โพสต์ลง Facebook</span>
                </a>
              </div>
            </div>
          </section>

          <form
            onSubmit={handleSaveShopInfo}
            className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6"
          >
            <h2 className="text-lg font-bold text-[#0F172A]">แก้ไขข้อมูลร้าน</h2>
            <p className="mt-0.5 text-xs text-slate-500">แก้แล้วกดบันทึก หน้าเว็บลูกค้าจะเปลี่ยนทันที</p>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">ชื่อร้าน</label>
                <input
                  type="text"
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">เบอร์โทรร้าน</label>
                <input
                  type="tel"
                  required
                  value={shopPhone}
                  onChange={(e) => setShopPhone(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base tabular-nums text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">ที่อยู่ร้าน</label>
                <input
                  type="text"
                  value={shopAddress}
                  onChange={(e) => setShopAddress(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                  เวลาเปิด-ปิด (ข้อความโชว์หน้าเว็บ)
                </label>
                <input
                  type="text"
                  required
                  value={businessHoursText}
                  onChange={(e) => setBusinessHoursText(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                  ลิงก์แผนที่ Google Maps
                </label>
                <input
                  type="url"
                  value={googleMapsUrl}
                  onChange={(e) => setGoogleMapsUrl(e.target.value)}
                  placeholder="https://maps.app.goo.gl/..."
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingInfo}
              className="mt-5 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 text-base font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60 sm:w-auto"
            >
              {savingInfo ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
              <span>บันทึกข้อมูลร้าน</span>
            </button>
          </form>
        </div>
      )}

      {/* SECTION 2: HOLIDAYS & SCHEDULE */}
      {section === 'schedule' && (
        <div className="space-y-4">
          {/* Quick Special Closed Date Picker FIRST (most common action for shop owners!) */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <CalendarOff className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">ปิดร้านชั่วคราว / วันหยุดพิเศษ</h2>
                <p className="text-xs text-slate-500">เลือกวันที่ต้องการปิดร้าน ลูกค้าจะจองวันนั้นไม่ได้ทันที</p>
              </div>
            </div>

            <div className="mt-4">
              <ThaiCalendar
                selectedDate={newClosedDate}
                onSelectDate={setNewClosedDate}
                closedDates={closedDates}
                closedWeekdays={closedWeekdays}
              />
            </div>

            <form
              onSubmit={handleAddClosedDate}
              className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 sm:grid-cols-3"
            >
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">วันที่เลือก</label>
                <input
                  type="date"
                  required
                  min={getTodayBangkok()}
                  value={newClosedDate}
                  onChange={(e) => setNewClosedDate(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">เหตุผลที่ปิด</label>
                <input
                  type="text"
                  value={newClosedReason}
                  onChange={(e) => setNewClosedReason(e.target.value)}
                  placeholder="เช่น ติดธุระ / วันหยุด"
                  className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A]"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={savingClosedDate}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {savingClosedDate ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarOff className="h-4 w-4" />}
                  <span>ปิดร้านวันนี้</span>
                </button>
              </div>
            </form>

            {closedDates.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-bold text-slate-500">วันที่ปิดไว้ ({closedDates.length} วัน)</p>
                {closedDates.map((item) => (
                  <div
                    key={item.id || item.closed_date}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50/50 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#0F172A]">
                        {formatThaiDate(item.closed_date, 'long')}
                      </p>
                      <p className="text-xs text-rose-700">{item.reason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemoveClosedDate(item.closed_date)}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0F172A] hover:bg-slate-50"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      <span>เปิดรับคิว</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Weekly Holidays, Opening Hours & Capacity */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                <Clock className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">เวลารับคิว ช่องจอด และวันหยุดประจำสัปดาห์</h2>
                <p className="text-xs text-slate-500">กดแตะเลือกวันสีแดงคือวันหยุดประจำทุกสัปดาห์</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">รอบแรก</label>
                <input
                  type="time"
                  value={slotStartTime}
                  onChange={(e) => setSlotStartTime(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-base font-bold tabular-nums text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">รอบสุดท้าย</label>
                <input
                  type="time"
                  value={slotEndTime}
                  onChange={(e) => setSlotEndTime(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-base font-bold tabular-nums text-[#0F172A]"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-bold text-slate-600">
                ห่างกันรอบละ (เลือกได้ 30–120 นาที)
              </label>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {ALLOWED_SLOT_INTERVALS.map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => setSlotInterval(min)}
                    className={`min-h-[46px] rounded-xl border text-sm font-bold transition ${
                      slotInterval === min
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] shadow-2xs'
                        : 'border-slate-200 bg-[#F8FAFC] text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {min} นาที
                  </button>
                ))}
              </div>

              {/* Live preview of exact slots customers will see */}
              {previewSlots.length > 0 && (
                <div className="mt-3 rounded-2xl border border-blue-100 bg-[#EFF6FF]/60 p-3">
                  <p className="text-xs font-bold text-[#1D4ED8]">
                    รอบเวลาที่ลูกค้าจะเห็น ({previewSlots.length} รอบ/วัน):
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {previewSlots.map((slot) => (
                      <span
                        key={slot}
                        className="rounded-lg border border-blue-200/80 bg-white px-2.5 py-1 text-xs font-bold tabular-nums text-[#0F172A]"
                      >
                        {slot} น.
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-4">
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">รับรถได้พร้อมกันกี่คัน / รอบ?</p>
                  <p className="text-xs text-slate-500">จำนวนช่องล้างที่ทำพร้อมกันได้</p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCapacity((v) => Math.max(1, v - 1))}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="min-w-[54px] text-center text-xl font-bold text-[#1D4ED8] tabular-nums">
                    {capacity} คัน
                  </span>
                  <button
                    type="button"
                    onClick={() => setCapacity((v) => Math.min(20, v + 1))}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">จำกัดคิวสูงสุดต่อวัน</p>
                    <p className="text-xs text-slate-500">
                      {maxBookingsPerDay > 0
                        ? `ครบ ${maxBookingsPerDay} คันแล้วปิดรับคิววันนั้นอัตโนมัติ`
                        : 'ไม่จำกัด (รับตามจำนวนรอบเวลาที่มี)'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMaxBookingsPerDay((v) => Math.max(0, v - 1))}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="min-w-[72px] text-center text-lg font-bold text-[#1D4ED8] tabular-nums">
                      {maxBookingsPerDay > 0 ? `${maxBookingsPerDay} คัน` : 'ไม่จำกัด'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMaxBookingsPerDay((v) => Math.min(100, v + 1))}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { val: 0, label: 'ไม่จำกัด' },
                    { val: 5, label: '5 คัน/วัน' },
                    { val: 6, label: '6 คัน/วัน' },
                    { val: 8, label: '8 คัน/วัน' },
                    { val: 10, label: '10 คัน/วัน' },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => setMaxBookingsPerDay(preset.val)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                        maxBookingsPerDay === preset.val
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4">
              <p className="text-sm font-bold text-[#0F172A]">วันหยุดประจำทุกสัปดาห์</p>
              <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-7">
                {WEEKDAY_BUTTONS.map((day) => {
                  const isClosed = closedWeekdays.includes(day.idx);
                  return (
                    <button
                      key={day.idx}
                      type="button"
                      onClick={() => toggleWeekday(day.idx)}
                      className={`min-h-[46px] rounded-xl border px-2 text-xs font-bold ${
                        isClosed
                          ? 'border-rose-500 bg-rose-50 text-rose-800'
                          : 'border-slate-200 bg-[#F8FAFC] text-[#0F172A]'
                      }`}
                    >
                      {day.label}
                      <span className="block text-[10px] font-medium">
                        {isClosed ? 'หยุด' : 'เปิด'}
                      </span>
                    </button>
                  );
                })}
              </div>
              {closedWeekdays.length > 0 && (
                <p className="mt-2 text-xs font-semibold text-rose-700">
                  หยุดทุก: {closedWeekdays.map((idx) => `วัน${THAI_WEEKDAYS_FULL[idx]}`).join(', ')}
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={savingSlots}
              onClick={() => void handleSaveSlotsAndHolidays()}
              className="mt-5 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 text-base font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60 sm:w-auto"
            >
              {savingSlots ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
              <span>บันทึกเวลาและวันหยุด</span>
            </button>
          </section>
        </div>
      )}

      {/* SECTION 3: PROMPTPAY & LOYALTY */}
      {section === 'payment' && (
        <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
          {/* PromptPay */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                  <QrCode className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-lg font-bold text-[#0F172A]">รับโอนพร้อมเพย์ (PromptPay QR)</h2>
                  <p className="text-xs text-slate-500">สร้าง QR พร้อมยอดเงินให้ลูกค้าสแกนจ่ายได้ทันที</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPromptpayEnabled((v) => !v)}
                className={`min-h-[42px] shrink-0 rounded-xl px-4 text-xs font-bold ${
                  promptpayEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {promptpayEnabled ? 'เปิดอยู่' : 'ปิดอยู่'}
              </button>
            </div>

            {promptpayEnabled && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    เบอร์พร้อมเพย์ / เลข 13 หลัก
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={promptpayId}
                    onChange={(e) => setPromptpayId(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base font-bold tabular-nums text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">ชื่อบัญชีรับเงิน</label>
                  <input
                    type="text"
                    value={promptpayName}
                    onChange={(e) => setPromptpayName(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base text-[#0F172A]"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-5">
            <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                <Award className="h-5 w-5" />
              </span>
              <div className="text-xs leading-relaxed text-slate-600">
                <p className="font-bold text-[#0F172A]">ระบบบัตรสะสมแต้มปิดแสดงผลตามนโยบายร้าน</p>
                <p className="mt-0.5">
                  ข้อมูลแต้มเดิมถูกเก็บรักษาไว้ครบถ้วนไม่หายครับ และแนะนำให้ใช้ระบบ{' '}
                  <strong className="text-[#0F172A]">แพ็กเกจเหมาล้างรถ (Wash Pass)</strong> ในเมนูร้านแทน ซึ่งเชื่อมกับหน้าจองคิวและตัดสิทธิ์อัตโนมัติแล้ว
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={savingPayment}
            onClick={() => void handleSavePaymentAndAdvanced()}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 text-base font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60 sm:w-auto"
          >
            {savingPayment ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
            <span>บันทึกการตั้งค่าพร้อมเพย์</span>
          </button>
        </section>
      )}

      {/* SECTION 4: ADVANCED / TECHNICAL SETTINGS */}
      {section === 'advanced' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
            💡 ส่วนนี้ตั้งค่าครั้งเดียวตอนเริ่มใช้งาน คนในร้านไม่ต้องเข้ามาปรับทุกวันครับ
          </div>

          {/* Telegram & Auto Slip Verification */}
          <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BellRing className="h-5 w-5 text-amber-600" />
                  <h3 className="text-base font-bold text-[#0F172A]">แจ้งเตือนคิวใหม่ทาง Telegram</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setTelegramEnabled((v) => !v)}
                  className={`min-h-[38px] rounded-xl px-3.5 text-xs font-bold ${
                    telegramEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {telegramEnabled ? 'เปิดอยู่' : 'ปิดอยู่'}
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={telegramToken}
                  onChange={(e) => setTelegramToken(e.target.value)}
                  placeholder="Telegram Bot Token"
                  className="min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm"
                />
                <input
                  type="text"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder="Telegram Chat ID"
                  className="min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm tabular-nums"
                />
              </div>
              <button
                type="button"
                disabled={testingTelegram || !telegramToken || !telegramChatId}
                onClick={() => void handleTestTelegram()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-xs font-bold text-[#0F172A] hover:bg-slate-100 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5 text-[#1D4ED8]" />
                <span>ทดสอบส่ง Telegram</span>
              </button>
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex items-center gap-2">
                <BellRing className="h-5 w-5 text-emerald-600" />
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">
                    แจ้งเตือน Web Push ฟรีไม่จำกัด (VAPID)
                  </h3>
                  <p className="text-xs text-slate-500">
                    แจ้งเตือนลูกค้าตอนรถเสร็จ & แจ้งเตือนร้านตอนมีคิวใหม่แม้ปิดหน้าเว็บ (รันคำสั่ง npx web-push generate-vapid-keys เพื่อสร้างคีย์ฟรี)
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={vapidPublicKey}
                  onChange={(e) => setVapidPublicKey(e.target.value)}
                  placeholder="VAPID Public Key"
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-xs font-mono"
                />
                <input
                  type="password"
                  value={vapidPrivateKey}
                  onChange={(e) => setVapidPrivateKey(e.target.value)}
                  placeholder="VAPID Private Key (เก็บเป็นความลับฝั่ง Server)"
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-xs font-mono"
                />
              </div>
              <input
                type="text"
                value={vapidSubject}
                onChange={(e) => setVapidSubject(e.target.value)}
                placeholder="mailto:your-email@gmail.com"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-xs"
              />
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#1D4ED8]" />
                  <h3 className="text-base font-bold text-[#0F172A]">ตรวจสลิปอัตโนมัติ (กันสลิปซ้ำ / API)</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSlipVerifyEnabled((v) => !v)}
                  className={`min-h-[38px] rounded-xl px-3.5 text-xs font-bold ${
                    slipVerifyEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {slipVerifyEnabled ? 'เปิดอยู่' : 'ปิดอยู่'}
                </button>
              </div>
              {slipVerifyEnabled && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <select
                    value={slipVerifyProvider}
                    onChange={(e) => setSlipVerifyProvider(e.target.value as SlipVerifyProvider)}
                    className="min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm font-semibold"
                  >
                    <option value="local">Local (กันสลิปซ้ำฟรี)</option>
                    <option value="slipok">SlipOK API</option>
                    <option value="easyslip">EasySlip API</option>
                    <option value="custom">Custom Endpoint</option>
                  </select>
                  {slipVerifyProvider !== 'local' && (
                    <>
                      <input
                        type="url"
                        value={slipVerifyEndpoint}
                        onChange={(e) => setSlipVerifyEndpoint(e.target.value)}
                        placeholder="API Endpoint URL"
                        className="min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm"
                      />
                      <input
                        type="password"
                        value={slipVerifyApiKey}
                        onChange={(e) => setSlipVerifyApiKey(e.target.value)}
                        placeholder="API Key"
                        className="min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm"
                      />
                    </>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={savingPayment}
              onClick={() => void handleSavePaymentAndAdvanced()}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 text-sm font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60"
            >
              {savingPayment ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>บันทึกการตั้งค่าขั้นสูง</span>
            </button>
          </section>

          {/* Owner Password & SMTP */}
          <form
            onSubmit={handleUpdateOwnerPassword}
            className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[#0F172A]" />
              <h3 className="text-base font-bold text-[#0F172A]">เปลี่ยนรหัสผ่านเจ้าของร้าน</h3>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="รหัสผ่านใหม่ (อย่างน้อย 6 ตัว)"
                className="min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="ยืนยันรหัสผ่านใหม่"
                className="min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#0F172A] px-5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {savingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                <span>บันทึกรหัสผ่าน</span>
              </button>
              <a
                href="https://supabase.com/dashboard/project/sssfjeoryvzxtcaopazn/auth/smtp"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl border border-blue-200 bg-[#EFF6FF] px-4 text-xs font-bold text-[#1D4ED8] hover:bg-blue-100"
              >
                <Mail className="h-4 w-4" />
                <span>ตั้งค่า Custom SMTP</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
