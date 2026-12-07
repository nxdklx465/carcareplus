'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  MailCheck,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  sendOwnerEmailOtp,
  sendOwnerPasswordResetEmail,
  signInOwnerWithGoogle,
  signInOwnerWithPassword,
  verifyOwnerEmailOtp,
} from '@/lib/admin-auth';

interface OwnerEmailLoginProps {
  shopName: string;
  onSuccess: () => void;
}

type LoginMethod = 'email_otp' | 'password';

export function OwnerEmailLogin({ shopName, onSuccess }: OwnerEmailLoginProps) {
  const [method, setMethod] = useState<LoginMethod>('password');
  const [email, setEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const errDesc =
      params.get('error_description') || hashParams.get('error_description');
    if (errDesc) {
      setErrorMsg(
        errDesc.toLowerCase().includes('expired')
          ? 'ลิงก์ยืนยันทางอีเมลหมดอายุแล้ว กรุณากดส่งลิงก์/รหัสยืนยันเข้าอีเมลใหม่อีกครั้ง'
          : `การยืนยันตัวตนไม่สำเร็จ: ${errDesc}`,
      );
    }
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      await sendOwnerEmailOtp(email);
      setOtpSent(true);
      setCooldown(60);
      setInfoMsg(
        'ส่งอีเมลยืนยันตัวตนแล้ว! กรุณาเปิดกล่องจดหมายเพื่อกดลิงก์ยืนยัน หรือนำรหัสตัวเลขมากรอกด้านล่าง',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ส่งอีเมลยืนยันไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      await verifyOwnerEmailOtp(email, otpCode);
      onSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ยืนยันรหัสไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      await signInOwnerWithPassword(email, password);
      onSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await signInOwnerWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เข้าสู่ระบบด้วย Google ไม่สำเร็จ');
      setLoading(false);
    }
  };

  const handleSendResetLink = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await sendOwnerPasswordResetEmail(email);
      setCooldown(60);
      setInfoMsg('ส่งลิงก์ตั้งรหัสผ่านใหม่เข้าอีเมลแล้ว กรุณาเปิดกล่องจดหมายเพื่อกดลิงก์ครับ');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ส่งลิงก์ตั้งรหัสผ่านไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-8 sm:py-12">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
      >
        {/* Dark Security Header */}
        <div className="bg-[#0F172A] px-6 py-6 text-white">
          <div className="flex items-center gap-3.5">
            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[#1D4ED8] p-3 text-white">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                Email Verification Required
              </span>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight">เข้าสู่ระบบเจ้าของร้าน</h1>
              <p className="text-sm text-slate-300">{shopName}</p>
            </div>
          </div>

          <p className="mt-4 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm leading-relaxed text-slate-200">
            ระบบล็อกสิทธิ์เฉพาะอีเมลเจ้าของร้านที่ได้รับอนุญาตเท่านั้น (เข้าสู่ระบบด้วยรหัสผ่าน หรือยืนยันผ่านกล่องจดหมาย)
          </p>
        </div>

        <div className="p-6">
          {/* Google Sign-In Button */}
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGoogleLogin()}
            className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base font-bold text-[#0F172A] shadow-xs transition hover:bg-slate-50 disabled:opacity-60"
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
            <span>เข้าสู่ระบบเจ้าของร้านด้วย Google</span>
          </button>

          <div className="my-4 flex items-center gap-3 text-xs font-semibold text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            <span>หรือเข้าสู่ระบบด้วยอีเมล</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          {/* Method Toggle */}
          <div className="relative grid grid-cols-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-1.5">
            {(
              [
                { id: 'password', label: 'รหัสผ่าน', icon: KeyRound },
                { id: 'email_otp', label: 'ยืนยันทางอีเมล', icon: MailCheck },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = method === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMethod(tab.id);
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`relative z-10 flex min-h-[48px] items-center justify-center gap-2 rounded-xl text-base font-bold transition-colors ${
                    active ? 'text-[#0F172A]' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="admin-auth-method-pill"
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
                key="admin-err"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-base font-semibold text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </motion.div>
            )}

            {infoMsg && (
              <motion.div
                key="admin-info"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-base font-semibold text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <span>{infoMsg}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {method === 'email_otp' ? (
            <div className="mt-5 space-y-5">
              <form onSubmit={handleSendOtp} className="space-y-4">
                <div>
                  <label
                    htmlFor="ownerEmailInput"
                    className="mb-1.5 block text-base font-bold text-[#0F172A]"
                  >
                    อีเมลเจ้าของร้าน
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input
                      id="ownerEmailInput"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="min-h-[56px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-4 text-lg font-medium text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || cooldown > 0}
                  className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-lg font-bold text-white shadow-sm transition-colors hover:bg-[#1E40AF] disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Send className="h-5 w-5" />
                  )}
                  <span>
                    {cooldown > 0
                      ? `ส่งอีเมลอีกครั้งได้ใน ${cooldown} วินาที`
                      : otpSent
                        ? 'ส่งอีเมลยืนยันอีกครั้ง'
                        : 'ส่งลิงก์ / รหัสยืนยันเข้าอีเมล'}
                  </span>
                </button>
              </form>

              {otpSent && (
                <motion.form
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  onSubmit={handleVerifyOtp}
                  className="space-y-3 rounded-2xl border border-blue-200 bg-[#EFF6FF]/60 p-4"
                >
                  <div>
                    <label
                      htmlFor="ownerOtpCode"
                      className="mb-1 block text-sm font-bold text-[#0F172A]"
                    >
                      กรอกรหัสยืนยันจากอีเมล (ถ้าไม่ได้กดลิงก์)
                    </label>
                    <p className="text-xs text-slate-600">
                      เช็กกล่องจดหมาย (หรือ Junk/Spam) ของคุณ แล้วกดลิงก์ยืนยัน
                      หรือกรอกรหัสตัวเลขที่ได้รับด้านล่าง
                    </p>
                  </div>
                  <input
                    id="ownerOtpCode"
                    type="text"
                    inputMode="numeric"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="กรอกรหัส 6–8 หลักจากอีเมล"
                    className="min-h-[52px] w-full rounded-xl border border-blue-200 bg-white px-4 text-center text-xl font-bold tracking-[0.25em] text-[#0F172A] outline-none focus:border-[#1D4ED8] tabular-nums"
                  />
                  <button
                    type="submit"
                    disabled={loading || otpCode.trim().length < 6}
                    className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2.5 text-base font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {loading ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-5 w-5" />
                    )}
                    <span>ยืนยันรหัสเพื่อเข้าจัดการร้าน</span>
                  </button>
                </motion.form>
              )}
            </div>
          ) : (
            <form onSubmit={handlePasswordLogin} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
                  อีเมลเจ้าของร้าน
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="min-h-[56px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-4 text-lg text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
                  รหัสผ่านเจ้าของร้าน
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่านที่ตั้งไว้"
                    className="min-h-[56px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-11 pr-12 text-lg text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                    className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
                <p className="mt-2 text-sm text-slate-600">
                  * หากยังไม่ได้ตั้งรหัสผ่าน สามารถตั้งได้ในหน้า Supabase Auth Users หรือเข้าผ่านแท็บยืนยันทางอีเมลก่อนครับ
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F172A] px-6 py-3 text-lg font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ShieldCheck className="h-5 w-5" />}
                <span>เข้าสู่ระบบด้วยรหัสผ่าน</span>
              </button>

              <button
                type="button"
                disabled={loading || cooldown > 0 || !email.trim()}
                onClick={() => void handleSendResetLink()}
                className="inline-flex min-h-[46px] w-full items-center justify-center rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-2 text-sm font-bold text-[#1D4ED8] hover:bg-blue-50 disabled:opacity-50"
              >
                {cooldown > 0
                  ? `ส่งลิงก์ตั้งรหัสผ่านอีกครั้งได้ใน ${cooldown} วิ`
                  : 'ลืมรหัสผ่าน / ส่งลิงก์ตั้งรหัสผ่านเข้าอีเมล'}
              </button>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
