'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Award,
  CalendarCheck2,
  CarFront,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  History,
  Loader2,
  LogOut,
  MailCheck,
  Plus,
  SearchCheck,
  Settings,
  Star,
  Trash2,
  Wrench,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { findBookingsByPhoneOrCode, getLoyaltySummaryByPhone } from '@/lib/client-store';
import { formatCurrency, formatPhoneDisplay, formatThaiDate } from '@/lib/date-utils';
import {
  addMemberVehicle,
  removeMemberVehicle,
  sendExistingMemberEmailOtp,
  setDefaultMemberVehicle,
  updateMemberProfile,
  verifyExistingMemberEmailOtp,
} from '@/lib/member-store';
import {
  BOOKING_STATUS_META,
  CAR_TYPES,
  CAR_TYPE_LABELS,
  type Booking,
  type CarType,
  type LoyaltySummary,
} from '@/types/booking';
import { useAuth } from '../AuthProvider';
import { usePwaInstall } from '../PwaManager';
import { useShop } from '../ShopProvider';
import { LoginRegisterView } from './LoginRegisterView';
import { OtpDigitInput } from './OtpDigitInput';

type AccountTab = 'garage' | 'history' | 'profile';

function getMemberTier(completedCount: number): {
  label: string;
  badgeClass: string;
  nextLabel: string;
} {
  if (completedCount >= 8) {
    return {
      label: 'GOLD VIP',
      badgeClass: 'bg-amber-400/20 text-amber-200 border-amber-400/40',
      nextLabel: 'ระดับสูงสุดของทางร้าน',
    };
  }
  if (completedCount >= 3) {
    return {
      label: 'SILVER MEMBER',
      badgeClass: 'bg-[#F97316]/20 text-orange-200 border-[#F97316]/40',
      nextLabel: `อีก ${8 - completedCount} ครั้งอัปเกรดเป็น Gold VIP`,
    };
  }
  return {
    label: 'CARCARE MEMBER',
    badgeClass: 'bg-white/10 text-neutral-200 border-white/20',
    nextLabel: `อีก ${Math.max(1, 3 - completedCount)} ครั้งอัปเกรดเป็น Silver`,
  };
}

export function AccountHub() {
  const router = useRouter();
  const { shop } = useShop();
  const { member, vehicles, loading, refreshVehicles, logout } = useAuth();
  const { isStandalone, triggerInstall } = usePwaInstall();

  const [activeTab, setActiveTab] = useState<AccountTab>('garage');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loyalty, setLoyalty] = useState<LoyaltySummary | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Add vehicle form
  const [showAddCar, setShowAddCar] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newCarType, setNewCarType] = useState<CarType>('sedan');
  const [newCarModel, setNewCarModel] = useState('');
  const [newLicensePlate, setNewLicensePlate] = useState('');
  const [savingCar, setSavingCar] = useState(false);

  // Profile form
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Deferred email OTP verification
  const [otpPanelOpen, setOtpPanelOpen] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);

  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMemberBookings = useCallback(async (phone: string) => {
    setLoadingData(true);
    try {
      const [history, loyaltyInfo] = await Promise.all([
        findBookingsByPhoneOrCode({ phone }),
        getLoyaltySummaryByPhone(phone),
      ]);
      setBookings(history);
      setLoyalty(loyaltyInfo);
    } catch {
      // Ignore transient error
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (member) {
      setEditName(member.full_name);
      setEditEmail(member.email);
      void loadMemberBookings(member.phone);
    }
  }, [member, loadMemberBookings]);

  if (loading) {
    return (
      <div className="mx-auto flex max-w-2xl items-center justify-center px-4 py-16 text-sm text-neutral-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#EA580C]" />
        กำลังโหลดข้อมูลสมาชิก...
      </div>
    );
  }

  if (!member) {
    return <LoginRegisterView redirectTo="/account" />;
  }

  const tier = getMemberTier(loyalty?.completedCount ?? 0);
  const initial = member.full_name.trim().charAt(0).toUpperCase() || 'ส';

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNoticeMsg(null);
    setSavingCar(true);
    try {
      await addMemberVehicle(member.id, {
        label: newLabel,
        carType: newCarType,
        carModel: newCarModel,
        licensePlate: newLicensePlate,
        isDefault: vehicles.length === 0,
      });
      setNewLabel('');
      setNewCarModel('');
      setNewLicensePlate('');
      setShowAddCar(false);
      await refreshVehicles();
      setNoticeMsg('เพิ่มรถเข้าโรงรถเรียบร้อยแล้ว');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เพิ่มรถไม่สำเร็จ');
    } finally {
      setSavingCar(false);
    }
  };

  const handleSetDefault = async (vehicleId: string) => {
    setErrorMsg(null);
    try {
      await setDefaultMemberVehicle(member.id, vehicleId);
      await refreshVehicles();
      setNoticeMsg('ตั้งเป็นรถคันหลักเรียบร้อย');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ตั้งค่าไม่สำเร็จ');
    }
  };

  const handleRemoveVehicle = async (vehicleId: string) => {
    setErrorMsg(null);
    try {
      await removeMemberVehicle(member.id, vehicleId);
      await refreshVehicles();
      setNoticeMsg('ลบข้อมูลรถเรียบร้อยแล้ว');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ลบรถไม่สำเร็จ');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNoticeMsg(null);
    setSavingProfile(true);
    try {
      await updateMemberProfile(member.id, {
        fullName: editName,
        email: editEmail,
        newPassword: editPassword || undefined,
        phone: member.phone,
      });
      setEditPassword('');
      setNoticeMsg('บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'บันทึกข้อมูลไม่สำเร็จ');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendDeferredOtp = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    const targetEmail = (member.email || editEmail).trim();
    if (!targetEmail) {
      setErrorMsg('กรุณากรอกอีเมลในแท็บ "ตั้งค่าบัญชี" ก่อนกดส่งรหัส OTP');
      return;
    }
    setSendingOtp(true);
    try {
      await sendExistingMemberEmailOtp(targetEmail);
      setOtpPanelOpen(true);
      setOtpSent(true);
      setOtpCode('');
      setNoticeMsg(`ส่งรหัส OTP ไปยัง ${targetEmail} แล้ว กรุณาตรวจสอบกล่องข้อความ (หรือสแปม)`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ส่งรหัส OTP ไม่สำเร็จ');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyDeferredOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNoticeMsg(null);
    const targetEmail = (member.email || editEmail).trim();
    setVerifyingOtp(true);
    try {
      await verifyExistingMemberEmailOtp(member.id, targetEmail, otpCode);
      setOtpPanelOpen(false);
      setOtpSent(false);
      setOtpCode('');
      setNoticeMsg('ยืนยันอีเมลสำเร็จแล้ว! บัญชีของคุณได้รับการยืนยันตัวตนเรียบร้อย');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'รหัส OTP ไม่ถูกต้อง');
    } finally {
      setVerifyingOtp(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:py-8">
      {/* Digital Member Card */}
      <section className="overflow-hidden rounded-2xl bg-[#111111] p-5 text-white shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-xl bg-[#EA580C] text-xl font-bold text-white">
              {initial}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${tier.badgeClass}`}
                >
                  <Crown className="h-3 w-3" />
                  {tier.label}
                </span>
                {member.email_verified && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                    <MailCheck className="h-3 w-3" />
                    ยืนยันอีเมลแล้ว
                  </span>
                )}
              </div>
              <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">
                {member.full_name}
              </h1>
              <p className="text-xs text-neutral-400 tabular-nums">
                {formatPhoneDisplay(member.phone)}
                {member.email ? ` • ${member.email}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              logout();
              router.push('/login');
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-white/20"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>ออกจากระบบ</span>
          </button>
        </div>
      </section>

      {/* Unverified Email OTP Banner */}
      {!member.email_verified && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-base font-bold text-amber-950">
                อีเมลของคุณยังไม่ได้ยืนยัน OTP
              </p>
              <p className="mt-0.5 text-sm text-amber-800">
                {member.email
                  ? `กดส่งรหัส OTP ไปที่ ${member.email} เพื่อยืนยันตัวตนบัญชีสมาชิก`
                  : 'กรุณาเพิ่มอีเมลในแท็บ "ตั้งค่าบัญชี" เพื่อรับรหัส OTP ยืนยันตัวตน'}
              </p>
            </div>
            <button
              type="button"
              disabled={sendingOtp}
              onClick={() => {
                if (!member.email) {
                  setActiveTab('profile');
                } else if (!otpPanelOpen) {
                  setOtpPanelOpen(true);
                } else {
                  void handleSendDeferredOtp();
                }
              }}
              className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-amber-700 disabled:opacity-60"
            >
              {sendingOtp ? <Loader2 className="h-4 w-4 animate-spin" /> : <MailCheck className="h-4 w-4" />}
              <span>
                {!member.email
                  ? 'ไปเพิ่มอีเมล'
                  : otpPanelOpen
                    ? 'ส่งรหัส OTP อีกครั้ง'
                    : 'ยืนยันอีเมลด้วย OTP'}
              </span>
            </button>
          </div>

          {otpPanelOpen && member.email && (
            <form onSubmit={handleVerifyDeferredOtp} className="mt-4 space-y-3 border-t border-amber-200 pt-4">
              {!otpSent ? (
                <button
                  type="button"
                  disabled={sendingOtp}
                  onClick={() => void handleSendDeferredOtp()}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#C2410C] disabled:opacity-60"
                >
                  {sendingOtp ? <Loader2 className="h-4 w-4 animate-spin" /> : <MailCheck className="h-4 w-4" />}
                  <span>ส่งรหัส OTP ไปยัง {member.email}</span>
                </button>
              ) : (
                <>
                  <p className="text-sm font-semibold text-amber-950">
                    กรอกรหัส OTP 6–8 หลักที่ได้รับในอีเมล {member.email}
                  </p>
                  <OtpDigitInput value={otpCode} onChange={setOtpCode} />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={verifyingOtp || otpCode.trim().length < 6}
                      className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {verifyingOtp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                      <span>ยืนยันรหัส OTP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOtpPanelOpen(false)}
                      className="min-h-[46px] rounded-xl border border-amber-300 bg-white px-4 text-sm font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      ปิด
                    </button>
                  </div>
                </>
              )}
            </form>
          )}
        </div>
      )}

      {/* Quick App Actions */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <Link
          href="/"
          className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#C2410C]"
        >
          <CalendarCheck2 className="h-4 w-4" />
          <span>จองคิวล้างรถเลย</span>
        </Link>
        <Link
          href={`/status?phone=${encodeURIComponent(member.phone)}`}
          className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:border-[#111111]"
        >
          <SearchCheck className="h-4 w-4 text-[#EA580C]" />
          <span>เช็กสถานะคิวสด</span>
        </Link>
        {!isStandalone && (
          <button
            type="button"
            onClick={() => void triggerInstall()}
            className="col-span-2 flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:border-[#111111] sm:col-span-1"
          >
            <Download className="h-4 w-4 text-[#EA580C]" />
            <span>ติดตั้งแอปลงมือถือ</span>
          </button>
        )}
      </div>

      {/* Sub-Tab Bar */}
      <div className="relative grid grid-cols-3 rounded-xl border border-neutral-200 bg-white p-1">
        {(
          [
            { id: 'garage', label: `รถของฉัน (${vehicles.length})`, icon: CarFront },
            { id: 'history', label: `ประวัติ (${bookings.length})`, icon: History },
            { id: 'profile', label: 'ตั้งค่าบัญชี', icon: Settings },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setNoticeMsg(null);
                setErrorMsg(null);
              }}
              className={`relative z-10 flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition-colors sm:text-sm ${active ? 'text-white' : 'text-neutral-600 hover:text-[#111111]'
                }`}
            >
              {active && (
                <motion.span
                  layoutId="account-tab-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 -z-10 rounded-lg bg-[#111111]"
                />
              )}
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {noticeMsg && (
          <motion.div
            key="acc-notice"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{noticeMsg}</span>
          </motion.div>
        )}
        {errorMsg && (
          <motion.div
            key="acc-error"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TAB 1: CLOUD GARAGE */}
      {activeTab === 'garage' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#111111]">รถที่บันทึกไว้</h2>
              <p className="text-xs text-neutral-500">
                รถที่บันทึกไว้จะถูกเลือกอัตโนมัติในหน้าจองคิว
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddCar((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#111111] px-3.5 py-2 text-xs font-bold text-white hover:bg-neutral-800"
            >
              <Plus className="h-4 w-4 text-[#F97316]" />
              <span>เพิ่มรถใหม่</span>
            </button>
          </div>

          <AnimatePresence>
            {showAddCar && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                onSubmit={handleAddVehicle}
                className="overflow-hidden rounded-2xl border border-neutral-300 bg-white p-5 shadow-xs"
              >
                <h3 className="text-base font-bold text-[#111111]">เพิ่มข้อมูลรถคันใหม่</h3>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {CAR_TYPES.map((ct) => (
                    <button
                      key={ct.id}
                      type="button"
                      onClick={() => setNewCarType(ct.id)}
                      className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${newCarType === ct.id
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-neutral-200 bg-[#FAFAF9] text-neutral-700'
                        }`}
                    >
                      {ct.label}
                    </button>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="ชื่อเรียก (เช่น รถทำงาน)"
                    className="min-h-[44px] rounded-xl border border-neutral-300 bg-[#FAFAF9] px-3.5 text-sm outline-none focus:border-[#111111] focus:bg-white"
                  />
                  <input
                    type="text"
                    value={newCarModel}
                    onChange={(e) => setNewCarModel(e.target.value)}
                    placeholder="ยี่ห้อ / รุ่น / สี *"
                    className="min-h-[44px] rounded-xl border border-neutral-300 bg-[#FAFAF9] px-3.5 text-sm outline-none focus:border-[#111111] focus:bg-white"
                  />
                  <input
                    type="text"
                    value={newLicensePlate}
                    onChange={(e) => setNewLicensePlate(e.target.value)}
                    placeholder="ทะเบียนรถ (เช่น กข 1234)"
                    className="min-h-[44px] rounded-xl border border-neutral-300 bg-[#FAFAF9] px-3.5 text-sm outline-none focus:border-[#111111] focus:bg-white"
                  />
                </div>
                <div className="mt-4 flex gap-2">
                  <button
                    type="submit"
                    disabled={savingCar}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#EA580C] px-4 py-2 text-sm font-bold text-white hover:bg-[#C2410C] disabled:opacity-60"
                  >
                    {savingCar ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    <span>บันทึกรถคันนี้</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddCar(false)}
                    className="min-h-[44px] rounded-xl border border-neutral-200 px-4 py-2 text-sm font-semibold text-neutral-600 hover:bg-neutral-50"
                  >
                    ยกเลิก
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {vehicles.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-8 text-center">
              <CarFront className="mx-auto h-10 w-10 text-neutral-300" />
              <p className="mt-2 text-base font-bold text-[#111111]">ยังไม่มีรถที่บันทึกไว้</p>
              <p className="mt-1 text-xs text-neutral-500">
                กดปุ่ม &quot;เพิ่มรถใหม่&quot; ด้านบนเพื่อให้การจองครั้งต่อไปเสร็จไวขึ้น
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {vehicles.map((v) => (
                <div
                  key={v.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-white p-4 ${v.is_default ? 'border-[#111111]' : 'border-neutral-200'
                    }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#EA580C]">
                          <CarFront className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="text-sm font-bold text-[#111111]">
                            {v.car_model || v.label || CAR_TYPE_LABELS[v.car_type]}
                          </p>
                          <p className="text-xs text-neutral-500">
                            {CAR_TYPE_LABELS[v.car_type]}
                            {v.license_plate ? ` • ${v.license_plate}` : ''}
                          </p>
                        </div>
                      </div>
                      {v.is_default && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#111111] px-2.5 py-0.5 text-[11px] font-bold text-white">
                          <Star className="h-3 w-3 fill-[#F97316] text-[#F97316]" />
                          คันหลัก
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-3">
                    <Link
                      href={`/?vehicleId=${encodeURIComponent(v.id)}`}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl bg-[#111111] px-3 py-1.5 text-xs font-bold text-white hover:bg-neutral-800"
                    >
                      <CalendarCheck2 className="h-3.5 w-3.5 text-[#F97316]" />
                      <span>จองคิวด้วยคันนี้</span>
                    </Link>
                    {!v.is_default && (
                      <button
                        type="button"
                        onClick={() => void handleSetDefault(v.id)}
                        className="min-h-[38px] rounded-xl border border-neutral-200 px-2.5 py-1.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-50"
                      >
                        ตั้งหลัก
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleRemoveVehicle(v.id)}
                      aria-label="ลบรถคันนี้"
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
      )}

      {/* TAB 2: HISTORY */}
      {activeTab === 'history' && (
        <section className="space-y-4">
          {loadingData ? (
            <div className="flex items-center justify-center rounded-2xl border border-neutral-200 bg-white py-12 text-sm text-neutral-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#EA580C]" />
              กำลังโหลดประวัติการจอง...
            </div>
          ) : bookings.length === 0 ? (
            <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center">
              <p className="text-base font-bold text-[#111111]">ยังไม่มีประวัติการจอง</p>
              <p className="mt-1 text-xs text-neutral-500">
                เมื่อจองคิวด้วยเบอร์สมาชิก รายการทั้งหมดจะมาแสดงที่นี่อัตโนมัติ
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {bookings.map((b) => {
                const meta = BOOKING_STATUS_META[b.status];
                return (
                  <Link
                    key={b.id}
                    href={`/status?code=${encodeURIComponent(b.booking_code)}`}
                    className="block rounded-2xl border border-neutral-200 bg-white p-4 transition-colors hover:border-[#111111]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold text-neutral-500 tabular-nums">
                          {b.booking_code} • {formatThaiDate(b.booking_date, 'short')}
                        </span>
                        <h3 className="mt-0.5 text-base font-bold text-[#111111]">{b.service_name}</h3>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${meta.badgeClass}`}
                      >
                        <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                        {meta.label}
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
                      <span className="inline-flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5 text-neutral-400" />
                        {b.time_slot} น. • {CAR_TYPE_LABELS[b.car_type]}
                        {b.bay_number ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#111111] px-2 py-0.5 font-bold text-white">
                            <Wrench className="h-3 w-3 text-[#F97316]" /> ช่อง {b.bay_number}
                          </span>
                        ) : null}
                      </span>
                      <span className="font-bold text-[#EA580C] tabular-nums">
                        ฿{formatCurrency(b.total_price)}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: PROFILE SETTINGS */}
      {activeTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6"
        >
          <h2 className="text-lg font-bold text-[#111111]">แก้ไขข้อมูลส่วนตัว</h2>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#111111]">เบอร์โทรศัพท์ (รหัสสมาชิก)</label>
            <input
              type="text"
              disabled
              value={formatPhoneDisplay(member.phone)}
              className="min-h-[48px] w-full rounded-xl border border-neutral-200 bg-neutral-100 px-4 text-base text-neutral-500 tabular-nums"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#111111]">ชื่อ-นามสกุล</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-neutral-300 bg-[#FAFAF9] px-4 text-base text-[#111111] outline-none focus:border-[#111111] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#111111]">อีเมล (ไม่บังคับ)</label>
            <input
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              placeholder="name@email.com"
              className="min-h-[48px] w-full rounded-xl border border-neutral-300 bg-[#FAFAF9] px-4 text-base text-[#111111] outline-none focus:border-[#111111] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#111111]">
              เปลี่ยนรหัสผ่านใหม่ (เว้นว่างหากไม่เปลี่ยน)
            </label>
            <input
              type="password"
              value={editPassword}
              onChange={(e) => setEditPassword(e.target.value)}
              placeholder="กรอกรหัสผ่านใหม่ (อย่างน้อย 4 ตัว)"
              className="min-h-[48px] w-full rounded-xl border border-neutral-300 bg-[#FAFAF9] px-4 text-base text-[#111111] outline-none focus:border-[#111111] focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-6 py-3 text-base font-bold text-white hover:bg-[#C2410C] disabled:opacity-60"
          >
            {savingProfile ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}
            <span>บันทึกการเปลี่ยนแปลง</span>
          </button>
        </form>
      )}
    </div>
  );
}
