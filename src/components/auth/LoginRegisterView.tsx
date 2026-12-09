'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  CarFront,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  MailCheck,
  Phone,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  completeGoogleMemberRegistration,
  completeMemberPasswordResetWithOtp,
  completeMemberRegistrationWithOtp,
  loginMember,
  registerMemberDeferredVerification,
  resolveGoogleMemberSession,
  sendMemberPasswordResetOtp,
  sendMemberRegistrationOtp,
  signInMemberWithGoogle,
  subscribeGoogleMemberAuth,
} from '@/lib/member-store';
import { CAR_TYPES, type CarType } from '@/types/booking';
import { SpecularSheen } from '../MotionPrimitives';
import { useShop } from '../ShopProvider';
import { OtpDigitInput } from './OtpDigitInput';

type AuthMode = 'login' | 'register' | 'forgot';
type RegisterStep = 'form' | 'otp';

export function LoginRegisterView({ redirectTo = '/account' }: { redirectTo?: string }) {
  const router = useRouter();
  const { shop } = useShop();

  const [mode, setMode] = useState<AuthMode>('login');
  const [registerStep, setRegisterStep] = useState<RegisterStep>('form');

  // Login fields (phone or email)
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Register fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [addFirstCar, setAddFirstCar] = useState(true);
  const [carType, setCarType] = useState<CarType>('sedan');
  const [carModel, setCarModel] = useState('');
  const [licensePlate, setLicensePlate] = useState('');

  // OTP state
  const [otpCode, setOtpCode] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpErrorShake, setOtpErrorShake] = useState(0);
  const [rateLimitHit, setRateLimitHit] = useState(false);

  // Forgot password state (free Email OTP reset)
  const [forgotStep, setForgotStep] = useState<'email' | 'verify'>('email');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Google OAuth onboarding (for first-time Google users needing a phone number)
  const [googlePending, setGooglePending] = useState<{ email: string; fullName: string } | null>(null);
  const [googleName, setGoogleName] = useState('');
  const [googlePhone, setGooglePhone] = useState('');

  useEffect(() => {
    let active = true;
    let handled = false;

    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      const hs = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const errDesc = qs.get('error_description') || hs.get('error_description');
      if (errDesc) {
        setErrorMsg(`เข้าสู่ระบบด้วย Google ไม่สำเร็จ: ${errDesc}`);
      }
    }

    const handleResolution = (res: Awaited<ReturnType<typeof resolveGoogleMemberSession>>) => {
      if (!active || handled) return;
      if (res.status === 'signed_in') {
        handled = true;
        setSuccessMsg(`เข้าสู่ระบบด้วย Google สำเร็จ! ยินดีต้อนรับ ${res.member.full_name}`);
        setTimeout(() => router.push(redirectTo), 350);
      } else if (res.status === 'needs_phone') {
        handled = true;
        setGooglePending({ email: res.email, fullName: res.fullName });
        setGoogleName(res.fullName);
      }
    };

    void resolveGoogleMemberSession().then(handleResolution).catch(() => {});
    const unsub = subscribeGoogleMemberAuth(handleResolution);

    return () => {
      active = false;
      unsub();
    };
  }, [redirectTo, router]);

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await signInMemberWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เข้าสู่ระบบด้วย Google ไม่สำเร็จ');
      setSubmitting(false);
    }
  };

  const handleCompleteGoogleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googlePending) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const member = await completeGoogleMemberRegistration({
        email: googlePending.email,
        fullName: googleName,
        phone: googlePhone,
      });
      setGooglePending(null);
      setSuccessMsg(`เชื่อมต่อบัญชี Google เรียบร้อย! ยินดีต้อนรับ ${member.full_name}`);
      setTimeout(() => router.push(redirectTo), 350);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เชื่อมต่อบัญชีไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = setInterval(() => {
      setOtpCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);

  const buildRegisterPayload = () => ({
    fullName,
    phone,
    email,
    password,
    initialVehicle: addFirstCar ? { carType, carModel, licensePlate } : undefined,
  });

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const member = await loginMember(loginIdentifier, password);
      setSuccessMsg(`ยินดีต้อนรับกลับมาครับ ${member.full_name}`);
      setTimeout(() => router.push(redirectTo), 320);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendRegOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setRateLimitHit(false);
    setSubmitting(true);

    try {
      await sendMemberRegistrationOtp(buildRegisterPayload());
      setRegisterStep('otp');
      setOtpCode('');
      setOtpCooldown(60);
      setSuccessMsg(
        `ส่งรหัส OTP ยืนยันตัวตนไปที่อีเมล ${email.trim().toLowerCase()} แล้ว กรุณาเช็กกล่องจดหมาย (หรือ Spam)`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ส่งรหัส OTP ไม่สำเร็จ';
      if (msg.startsWith('RATE_LIMIT_EXCEEDED:')) {
        setRateLimitHit(true);
        setErrorMsg(msg.replace('RATE_LIMIT_EXCEEDED:', '').trim());
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeferredRegister = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const member = await registerMemberDeferredVerification(buildRegisterPayload());
      setSuccessMsg(`สมัครสมาชิกเรียบร้อย ยินดีต้อนรับ ${member.full_name}!`);
      setTimeout(() => router.push(redirectTo), 380);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'สมัครสมาชิกไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyRegOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const member = await completeMemberRegistrationWithOtp(buildRegisterPayload(), otpCode);
      setSuccessMsg(`ยืนยันอีเมลและสมัครสมาชิกสำเร็จ! ยินดีต้อนรับ ${member.full_name}`);
      setTimeout(() => router.push(redirectTo), 400);
    } catch (err) {
      setOtpErrorShake((n) => n + 1);
      setErrorMsg(err instanceof Error ? err.message : 'ยืนยันรหัส OTP ไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendForgotOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await sendMemberPasswordResetOtp(forgotEmail);
      setForgotStep('verify');
      setOtpCode('');
      setOtpCooldown(60);
      setSuccessMsg(`ส่งรหัส OTP ไปที่ ${forgotEmail.trim().toLowerCase()} แล้ว กรุณาเช็กกล่องจดหมาย (หรือ Spam)`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ส่งรหัส OTP ไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteForgotReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const member = await completeMemberPasswordResetWithOtp(forgotEmail, otpCode, forgotNewPassword);
      setSuccessMsg(`ตั้งรหัสผ่านใหม่เรียบร้อย! ยินดีต้อนรับ ${member.full_name}`);
      setTimeout(() => router.push(redirectTo), 400);
    } catch (err) {
      setOtpErrorShake((n) => n + 1);
      setErrorMsg(err instanceof Error ? err.message : 'ตั้งรหัสผ่านใหม่ไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-7 sm:py-10">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
      >
        {/* Matte Charcoal Header with Animated Specular Sheen */}
        <div className="relative overflow-hidden bg-[#0F172A] px-6 py-6 text-white">
          <SpecularSheen />
          <div className="relative z-10 flex items-center gap-3.5">
            <motion.span
              animate={{ y: [0, -3, 0] }}
              transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1D4ED8] text-white shadow-md"
            >
              {mode === 'register' && registerStep === 'otp' ? (
                <MailCheck className="h-6 w-6" />
              ) : (
                <CarFront className="h-6 w-6" />
              )}
            </motion.span>
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-blue-200">
                <Sparkles className="h-3 w-3" />
                สมาชิก {shop.shop_name}
              </span>
              <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">
                {mode === 'login'
                  ? 'เข้าสู่ระบบสมาชิก'
                  : mode === 'forgot'
                    ? 'ตั้งรหัสผ่านใหม่ (OTP อีเมล)'
                    : registerStep === 'otp'
                      ? 'ยืนยันรหัส OTP ทางอีเมล'
                      : 'สมัครสมาชิกใหม่ (ยืนยันอีเมล)'}
              </h1>
            </div>
          </div>

          <div className="relative z-10 mt-4 grid grid-cols-3 gap-2 text-center text-[11px] text-slate-300">
            <div className="rounded-xl bg-white/5 px-2 py-2 backdrop-blur-xs">
              <MailCheck className="mx-auto mb-1 h-4 w-4 text-blue-300" />
              <span>ยืนยัน OTP จริง</span>
            </div>
            <div className="rounded-xl bg-white/5 px-2 py-2 backdrop-blur-xs">
              <Award className="mx-auto mb-1 h-4 w-4 text-blue-300" />
              <span>จองซ้ำใน 1 คลิก</span>
            </div>
            <div className="rounded-xl bg-white/5 px-2 py-2 backdrop-blur-xs">
              <ShieldCheck className="mx-auto mb-1 h-4 w-4 text-blue-300" />
              <span>จำรถข้ามเครื่อง</span>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          {/* First-time Google User: Link Phone Number */}
          {googlePending ? (
            <form onSubmit={handleCompleteGoogleSignup} className="space-y-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                <p className="text-sm font-bold text-emerald-900">
                  ยืนยันบัญชี Google สำเร็จแล้ว ({googlePending.email})
                </p>
                <p className="mt-1 text-xs text-emerald-700">
                  กรอกเบอร์โทรศัพท์อีกเพียงขั้นตอนเดียว เพื่อใช้เช็กคิวและจำข้อมูลรถของคุณครับ
                </p>
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label className="mb-1 block text-sm font-bold text-[#0F172A]">ชื่อ-นามสกุล</label>
                <input
                  type="text"
                  required
                  value={googleName}
                  onChange={(e) => setGoogleName(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-bold text-[#0F172A]">
                  เบอร์โทรศัพท์มือถือ (10 หลัก) *
                </label>
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  value={googlePhone}
                  onChange={(e) => setGooglePhone(e.target.value)}
                  placeholder="เช่น 0812345678"
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base font-bold tabular-nums text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 text-base font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60"
              >
                {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />}
                <span>บันทึกและเข้าสู่ระบบ</span>
              </button>
            </form>
          ) : (
            <>
          {/* Google Login Quick Button */}
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleGoogleLogin()}
            className="mb-4 flex min-h-[50px] w-full items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-[#0F172A] shadow-xs transition hover:bg-slate-50 disabled:opacity-60"
          >
            <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.64v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.89z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.01c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.11A12 12 0 0 0 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.99-3.11z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l3.99 3.11c.95-2.85 3.6-4.97 6.72-4.97z"
              />
            </svg>
            <span>เข้าสู่ระบบ / สมัครสมาชิกด้วย Google (ฟรี ไม่ต้องรอ OTP)</span>
          </button>

          <div className="mb-4 flex items-center gap-3 text-xs font-semibold text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            <span>หรือใช้เบอร์โทร / อีเมล</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          {/* Animated Mode Switcher */}
          <div className="relative grid grid-cols-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-1">
            {(
              [
                { id: 'login', label: 'เข้าสู่ระบบ', icon: LogIn },
                { id: 'register', label: 'สมัครสมาชิกใหม่', icon: UserPlus },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setRegisterStep('form');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`relative z-10 flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl text-base font-bold transition-colors ${
                    active ? 'text-[#0F172A]' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="auth-mode-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-xl bg-white shadow-sm"
                    />
                  )}
                  <Icon className={`h-4 w-4 ${active ? 'text-[#1D4ED8]' : ''}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            {errorMsg && (
              <motion.div
                key="err"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mt-4 space-y-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-base font-semibold text-rose-800"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  <span>{errorMsg}</span>
                </div>
                {rateLimitHit && mode === 'register' && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleDeferredRegister()}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>สมัครสมาชิกก่อน (ยืนยันอีเมลภายหลัง)</span>
                  </button>
                )}
              </motion.div>
            )}

            {successMsg && (
              <motion.div
                key="ok"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-base font-semibold text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <span>{successMsg}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {/* MODE 1: LOGIN */}
            {mode === 'login' && (
              <motion.div
                key="mode-login"
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                  <div>
                    <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                      เบอร์โทรศัพท์ หรือ อีเมล <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="เช่น 0812345678 หรือ name@gmail.com"
                        className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-4 text-base text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="block text-sm font-bold text-[#0F172A]">
                        รหัสผ่าน <span className="text-rose-600">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setForgotStep('email');
                          if (loginIdentifier.includes('@')) setForgotEmail(loginIdentifier.trim());
                          setErrorMsg(null);
                          setSuccessMsg(null);
                        }}
                        className="text-xs font-bold text-[#1D4ED8] hover:underline"
                      >
                        ลืมรหัสผ่าน?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่านของคุณ"
                        className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-12 text-base text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                        className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#1E40AF] disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <LogIn className="h-5 w-5" />
                    )}
                    <span>เข้าสู่ระบบทันที</span>
                  </motion.button>
                </form>
              </motion.div>
            )}

            {/* MODE 1B: FORGOT PASSWORD VIA FREE EMAIL OTP */}
            {mode === 'forgot' && (
              <motion.div
                key="mode-forgot"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="mt-5 space-y-4"
              >
                {forgotStep === 'email' ? (
                  <form onSubmit={handleSendForgotOtp} className="space-y-4">
                    <p className="rounded-2xl border border-blue-100 bg-[#EFF6FF] px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
                      กรอกอีเมลที่ใช้สมัครสมาชิก ระบบจะส่งรหัส OTP 6 หลักให้ฟรีเพื่อตั้งรหัสผ่านใหม่ครับ
                    </p>
                    <div>
                      <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                        อีเมลสมาชิก <span className="text-rose-600">*</span>
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="email"
                          required
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder="เช่น name@gmail.com"
                          className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 text-base font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60"
                    >
                      {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                      <span>ส่งรหัส OTP ตั้งรหัสผ่านใหม่</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleCompleteForgotReset} className="space-y-4">
                    <div className="rounded-2xl border border-blue-100 bg-[#EFF6FF] px-3.5 py-2.5 text-xs text-slate-700">
                      ส่งรหัสไปที่ <strong className="text-[#0F172A]">{forgotEmail}</strong> แล้ว กรอกรหัส OTP และตั้งรหัสผ่านใหม่ด้านล่าง
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">รหัส OTP 6 หลัก</label>
                      <OtpDigitInput
                        value={otpCode}
                        onChange={setOtpCode}
                        errorShakeKey={otpErrorShake}
                        disabled={submitting}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                        รหัสผ่านใหม่ (อย่างน้อย 4 ตัวอักษร) *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={4}
                        value={forgotNewPassword}
                        onChange={(e) => setForgotNewPassword(e.target.value)}
                        placeholder="ตั้งรหัสผ่านใหม่ของคุณ"
                        className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting || otpCode.length < 6}
                      className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 text-base font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60"
                    >
                      {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />}
                      <span>ยืนยันและตั้งรหัสผ่านใหม่</span>
                    </button>
                    <button
                      type="button"
                      disabled={submitting || otpCooldown > 0}
                      onClick={() => void handleSendForgotOtp()}
                      className="inline-flex w-full items-center justify-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#1D4ED8] disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>
                        {otpCooldown > 0 ? `ส่งรหัสอีกครั้งได้ใน ${otpCooldown} วินาที` : 'ส่งรหัส OTP อีกครั้ง'}
                      </span>
                    </button>
                  </form>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 text-sm font-bold text-slate-500 hover:text-[#0F172A]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>กลับไปหน้าเข้าสู่ระบบ</span>
                </button>
              </motion.div>
            )}

            {/* MODE 2A: REGISTER FORM -> SEND REAL EMAIL OTP */}
            {mode === 'register' && registerStep === 'form' && (
              <motion.form
                key="mode-reg-form"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                onSubmit={handleSendRegOtp}
                className="mt-5 space-y-4"
              >
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                    ชื่อ-นามสกุล หรือชื่อเล่น <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="เช่น คุณสมชาย ใจดี"
                      className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-4 text-base text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                    เบอร์โทรศัพท์ <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      inputMode="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="เช่น 0812345678"
                      className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-4 text-base tabular-nums text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                    อีเมลของคุณ (ใช้รับรหัส OTP ยืนยันตัวตน){' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="เช่น yourname@gmail.com"
                      className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-4 text-base text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                    ตั้งรหัสผ่าน (อย่างน้อย 4 ตัวอักษร) <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="ตั้งรหัสผ่านที่จำง่าย"
                      className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-12 text-base text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                      className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Optional First Vehicle */}
                <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
                  <label className="flex cursor-pointer items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                      <CarFront className="h-4 w-4 text-[#1D4ED8]" />
                      บันทึกรถคันแรกไว้ในโรงรถเลย
                    </span>
                    <input
                      type="checkbox"
                      checked={addFirstCar}
                      onChange={(e) => setAddFirstCar(e.target.checked)}
                      className="h-5 w-5 accent-[#1D4ED8]"
                    />
                  </label>

                  {addFirstCar && (
                    <div className="mt-3 space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        {CAR_TYPES.map((ct) => (
                          <button
                            key={ct.id}
                            type="button"
                            onClick={() => setCarType(ct.id)}
                            className={`min-h-[42px] rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                              carType === ct.id
                                ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                                : 'border-slate-200 bg-white text-slate-700'
                            }`}
                          >
                            {ct.label}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <input
                          type="text"
                          value={carModel}
                          onChange={(e) => setCarModel(e.target.value)}
                          placeholder="ยี่ห้อ / รุ่น / สี (เช่น Civic ขาว)"
                          className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                        />
                        <input
                          type="text"
                          value={licensePlate}
                          onChange={(e) => setLicensePlate(e.target.value)}
                          placeholder="ทะเบียนรถ (เช่น กข 1234)"
                          className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <motion.button
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#1E40AF] disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Send className="h-5 w-5" />
                  )}
                  <span>ส่งรหัส OTP ยืนยันอีเมล</span>
                </motion.button>
              </motion.form>
            )}

            {/* MODE 2B: VERIFY EMAIL OTP */}
            {mode === 'register' && registerStep === 'otp' && (
              <motion.form
                key="mode-reg-otp"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                onSubmit={handleVerifyRegOtp}
                className="mt-5 space-y-5"
              >
                <div className="rounded-2xl border border-blue-200 bg-[#EFF6FF]/60 p-4 text-center">
                  <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1D4ED8] text-white shadow-sm">
                    <MailCheck className="h-5 w-5" />
                  </span>
                  <h2 className="mt-2.5 text-base font-bold text-[#0F172A]">
                    กรอกรหัส OTP ที่ส่งไปยังอีเมลของคุณ
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    ส่งไปที่ <span className="font-bold text-[#1D4ED8]">{email.trim().toLowerCase()}</span>
                  </p>
                </div>

                <OtpDigitInput
                  value={otpCode}
                  onChange={setOtpCode}
                  disabled={submitting}
                  errorShakeKey={otpErrorShake}
                />

                <motion.button
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  disabled={submitting || otpCode.trim().length < 6}
                  className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-5 w-5" />
                  )}
                  <span>ยืนยันรหัส OTP และเปิดบัญชีสมาชิก</span>
                </motion.button>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setRegisterStep('form');
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-[#0F172A]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>แก้ไขข้อมูล / เปลี่ยนอีเมล</span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting || otpCooldown > 0}
                    onClick={() => void handleSendRegOtp()}
                    className="inline-flex items-center gap-1 font-bold text-[#1D4ED8] hover:underline disabled:text-slate-400"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>
                      {otpCooldown > 0 ? `ส่งรหัสใหม่ใน ${otpCooldown} วิ` : 'ส่งรหัส OTP อีกครั้ง'}
                    </span>
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-sm text-slate-600">
            <span>ไม่อยากสมัครสมาชิก?</span>
            <Link
              href="/"
              className="inline-flex items-center gap-1 font-bold text-[#1D4ED8] hover:underline"
            >
              <span>จองคิวแบบ Guest ได้เลย</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
