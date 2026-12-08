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
import { AnimatedCounter, SpecularSheen } from '../MotionPrimitives';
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
      badgeClass: 'bg-blue-400/20 text-blue-200 border-blue-400/40',
      nextLabel: `อีก ${8 - completedCount} ครั้งอัปเกรดเป็น Gold VIP`,
    };
  }
  return {
    label: 'CARCARE MEMBER',
    badgeClass: 'bg-white/10 text-slate-200 border-white/20',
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
      <div className="mx-auto flex max-w-2xl items-center justify-center px-4 py-16 text-sm text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D4ED8]" />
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
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-3xl bg-[#0F172A] p-6 text-white shadow-lg"
      >
        <SpecularSheen />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-[#1D4ED8]/25 blur-2xl"
        />

        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <motion.div
              whileHover={{ scale: 1.05 }}
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/20 text-xl font-bold text-white shadow-sm"
              style={{ backgroundColor: member.avatar_color || '#1D4ED8' }}
            >
              {initial}
            </motion.div>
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
              <p className="text-xs text-slate-300 tabular-nums">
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

        {/* Mini Loyalty Progress inside Card */}
        {loyalty && shop.loyalty_enabled && (
          <div className="relative z-10 mt-5 rounded-2xl border border-white/10 bg-white/5 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-blue-200">
                <Award className="h-4 w-4" />
                แต้มสะสมรอบนี้: <AnimatedCounter value={loyalty.currentStamps} /> / {loyalty.target} แต้ม
              </span>
              <span className="text-slate-300">{tier.nextLabel}</span>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/10">
              <motion.div
                initial={{ width: 0 }}
                animate={{
                  width: `${Math.min(100, Math.round((loyalty.currentStamps / Math.max(1, loyalty.target)) * 100))}%`,
                }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                className="h-full rounded-full bg-[#3B82F6]"
              />
            </div>
          </div>
        )}
      </motion.section>

      {/* Unverified Email OTP Banner */}
      {!member.email_verified && (
        <div className="rounded-3xl border border-amber-200 bg-amber-50/90 p-5">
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
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-amber-600 px-5 py-2.5 text-base font-bold text-white transition-colors hover:bg-amber-700 disabled:opacity-60"
            >
              {sendingOtp ? <Loader2 className="h-5 w-5 animate-spin" /> : <MailCheck className="h-5 w-5" />}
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
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 py-3 text-base font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60"
                >
                  {sendingOtp ? <Loader2 className="h-5 w-5 animate-spin" /> : <MailCheck className="h-5 w-5" />}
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
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-base font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {verifyingOtp ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}
                      <span>ยืนยันรหัส OTP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOtpPanelOpen(false)}
                      className="min-h-[48px] rounded-2xl border border-amber-300 bg-white px-4 text-base font-semibold text-amber-900 hover:bg-amber-100"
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
          className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-4 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#1E40AF] active:scale-[0.98]"
        >
          <CalendarCheck2 className="h-4 w-4" />
          <span>จองคิวล้างรถเลย</span>
        </Link>
        <Link
          href={`/status?phone=${encodeURIComponent(member.phone)}`}
          className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-[#0F172A] transition-all hover:border-[#1D4ED8] hover:text-[#1D4ED8] active:scale-[0.98]"
        >
          <SearchCheck className="h-4 w-4 text-[#1D4ED8]" />
          <span>เช็กสถานะคิวสด</span>
        </Link>
        {!isStandalone && (
          <button
            type="button"
            onClick={() => void triggerInstall()}
            className="col-span-2 flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-[#0F172A] transition-all hover:border-[#1D4ED8] hover:text-[#1D4ED8] active:scale-[0.98] sm:col-span-1"
          >
            <Download className="h-4 w-4 text-[#1D4ED8]" />
            <span>ติดตั้งแอปลงมือถือ</span>
          </button>
        )}
      </div>

      {/* Animated Sub-Tab Bar */}
      <div className="relative grid grid-cols-3 rounded-2xl border border-slate-200 bg-white p-1.5">
        {(
          [
            { id: 'garage', label: `โรงรถ (${vehicles.length})`, icon: CarFront },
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
              className={`relative z-10 flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-colors sm:text-sm ${active ? 'text-white' : 'text-slate-600 hover:text-[#0F172A]'
                }`}
            >
              {active && (
                <motion.span
                  layoutId="account-tab-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 -z-10 rounded-xl bg-[#0F172A]"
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
            className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800"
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
            className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TAB 1: CLOUD GARAGE */}
      {activeTab === 'garage' && (
        <motion.section
          key="tab-garage"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#0F172A]">โรงรถส่วนตัวของฉัน</h2>
              <p className="text-xs text-slate-500">
                รถที่บันทึกไว้จะถูกเลือกอัตโนมัติในหน้าจองคิว และซิงก์ข้ามทุกอุปกรณ์
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddCar((v) => !v)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1E40AF] active:scale-95"
            >
              <Plus className="h-4 w-4" />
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
                className="overflow-hidden rounded-2xl border border-blue-200 bg-white p-5 shadow-sm"
              >
                <h3 className="text-base font-bold text-[#0F172A]">เพิ่มข้อมูลรถคันใหม่</h3>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {CAR_TYPES.map((ct) => (
                    <button
                      key={ct.id}
                      type="button"
                      onClick={() => setNewCarType(ct.id)}
                      className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${newCarType === ct.id
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-slate-200 bg-[#F8FAFC] text-slate-700'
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
                    className="min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                  <input
                    type="text"
                    value={newCarModel}
                    onChange={(e) => setNewCarModel(e.target.value)}
                    placeholder="ยี่ห้อ / รุ่น / สี *"
                    className="min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                  <input
                    type="text"
                    value={newLicensePlate}
                    onChange={(e) => setNewLicensePlate(e.target.value)}
                    placeholder="ทะเบียนรถ (เช่น กข 1234)"
                    className="min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>
                <div className="mt-4 flex gap-2">
                  <button
                    type="submit"
                    disabled={savingCar}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60"
                  >
                    {savingCar ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    <span>บันทึกรถคันนี้</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddCar(false)}
                    className="min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    ยกเลิก
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {vehicles.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <CarFront className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-2 text-base font-bold text-[#0F172A]">ยังไม่มีรถในโรงรถของคุณ</p>
              <p className="mt-1 text-xs text-slate-500">
                กดปุ่ม &quot;เพิ่มรถใหม่&quot; ด้านบนเพื่อให้การจองครั้งต่อไปเสร็จไวใน 1 คลิก
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {vehicles.map((v) => (
                <motion.div
                  key={v.id}
                  layout
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className={`flex flex-col justify-between rounded-2xl border bg-white p-4 transition-all ${v.is_default ? 'border-[#1D4ED8] ring-1 ring-[#1D4ED8]/15' : 'border-slate-200'
                    }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                          <CarFront className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="text-sm font-bold text-[#0F172A]">
                            {v.car_model || v.label || CAR_TYPE_LABELS[v.car_type]}
                          </p>
                          <p className="text-xs text-slate-500">
                            {CAR_TYPE_LABELS[v.car_type]}
                            {v.license_plate ? ` • ${v.license_plate}` : ''}
                          </p>
                        </div>
                      </div>
                      {v.is_default && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1D4ED8]">
                          <Star className="h-3 w-3 fill-[#1D4ED8]" />
                          คันหลัก
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <Link
                      href={`/?vehicleId=${encodeURIComponent(v.id)}`}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl bg-[#0F172A] px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      <CalendarCheck2 className="h-3.5 w-3.5" />
                      <span>จองคิวด้วยคันนี้</span>
                    </Link>
                    {!v.is_default && (
                      <button
                        type="button"
                        onClick={() => void handleSetDefault(v.id)}
                        className="min-h-[38px] rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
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
                </motion.div>
              ))}
            </div>
          )}
        </motion.section>
      )}

      {/* TAB 2: HISTORY & LOYALTY */}
      {activeTab === 'history' && (
        <motion.section
          key="tab-history"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          {loyalty && shop.loyalty_enabled && Boolean(0) && (
            <div className="rounded-2xl border border-blue-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                  <Award className="h-5 w-5 text-[#1D4ED8]" />
                  <span>บัตรสะสมแต้มสมาชิก ({loyalty.currentStamps}/{loyalty.target})</span>
                </h2>
                {loyalty.freeWashesEarned > 0 && (
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                    รับสิทธิ์ฟรีสะสม {loyalty.freeWashesEarned} ครั้ง
                  </span>
                )}
              </div>
              <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10">
                {Array.from({ length: loyalty.target }, (_, idx) => {
                  const filled = idx < loyalty.currentStamps;
                  return (
                    <motion.div
                      key={idx}
                      initial={{ scale: 0.85, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: idx * 0.03 }}
                      className={`flex h-10 items-center justify-center rounded-xl border text-xs font-bold tabular-nums ${filled
                        ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                        : 'border-dashed border-slate-300 bg-[#F8FAFC] text-slate-400'
                        }`}
                    >
                      {filled ? <Check className="h-4 w-4" /> : idx + 1}
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          {loadingData ? (
            <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-12 text-sm text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D4ED8]" />
              กำลังโหลดประวัติการจอง...
            </div>
          ) : bookings.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <p className="text-base font-bold text-[#0F172A]">ยังไม่มีประวัติการจอง</p>
              <p className="mt-1 text-xs text-slate-500">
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
                    className="block rounded-2xl border border-slate-200 bg-white p-4 transition-all hover:border-[#1D4ED8] hover:shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold text-slate-500 tabular-nums">
                          {b.booking_code} • {formatThaiDate(b.booking_date, 'short')}
                        </span>
                        <h3 className="mt-0.5 text-base font-bold text-[#0F172A]">{b.service_name}</h3>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${meta.badgeClass}`}
                      >
                        <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                        {meta.label}
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {b.time_slot} น. • {CAR_TYPE_LABELS[b.car_type]}
                        {b.bay_number ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#0F172A] px-2 py-0.5 font-bold text-white">
                            <Wrench className="h-3 w-3 text-blue-300" /> ช่อง {b.bay_number}
                          </span>
                        ) : null}
                      </span>
                      <span className="font-bold text-[#1D4ED8] tabular-nums">
                        ฿{formatCurrency(b.total_price)}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </motion.section>
      )}

      {/* TAB 3: PROFILE SETTINGS */}
      {activeTab === 'profile' && (
        <motion.form
          key="tab-profile"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
        >
          <h2 className="text-lg font-bold text-[#0F172A]">แก้ไขข้อมูลส่วนตัว</h2>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">เบอร์โทรศัพท์ (รหัสสมาชิก)</label>
            <input
              type="text"
              disabled
              value={formatPhoneDisplay(member.phone)}
              className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-100 px-4 text-base text-slate-500 tabular-nums"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">ชื่อ-นามสกุล</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">อีเมล (ไม่บังคับ)</label>
            <input
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              placeholder="name@email.com"
              className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
              เปลี่ยนรหัสผ่านใหม่ (เว้นว่างหากไม่เปลี่ยน)
            </label>
            <input
              type="password"
              value={editPassword}
              onChange={(e) => setEditPassword(e.target.value)}
              placeholder="กรอกรหัสผ่านใหม่ (อย่างน้อย 4 ตัว)"
              className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-base font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60"
          >
            {savingProfile ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}
            <span>บันทึกการเปลี่ยนแปลง</span>
          </button>
        </motion.form>
      )}
    </div>
  );
}
