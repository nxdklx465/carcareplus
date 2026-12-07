'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CarFront,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { loginMember, registerMember } from '@/lib/member-store';
import { CAR_TYPES, type CarType } from '@/types/booking';
import { useShop } from '../ShopProvider';

type AuthMode = 'login' | 'register';

export function LoginRegisterView({ redirectTo = '/account' }: { redirectTo?: string }) {
  const router = useRouter();
  const { shop } = useShop();

  const [mode, setMode] = useState<AuthMode>('login');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Register extra fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [addFirstCar, setAddFirstCar] = useState(true);
  const [carType, setCarType] = useState<CarType>('sedan');
  const [carModel, setCarModel] = useState('');
  const [licensePlate, setLicensePlate] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const member = await loginMember(phone, password);
        setSuccessMsg(`ยินดีต้อนรับกลับมาครับ ${member.full_name}`);
        setTimeout(() => router.push(redirectTo), 350);
      } else {
        const member = await registerMember({
          fullName,
          phone,
          email,
          password,
          initialVehicle: addFirstCar
            ? { carType, carModel, licensePlate }
            : undefined,
        });
        setSuccessMsg(`สมัครสมาชิกสำเร็จ ยินดีต้อนรับ ${member.full_name}!`);
        setTimeout(() => router.push(redirectTo), 400);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ดำเนินการไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setErrorMsg(null);
    setPhone('0812345678');
    setPassword('123456');
    setSubmitting(true);
    try {
      const member = await loginMember('0812345678', '123456');
      setSuccessMsg(`เข้าสู่ระบบด้วยบัญชีตัวอย่าง: ${member.full_name}`);
      setTimeout(() => router.push(redirectTo), 350);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-7 sm:py-10">
      {/* Premium Charcoal App Header Card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="bg-[#0F172A] px-6 py-6 text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1D4ED8] text-white shadow-sm">
              <CarFront className="h-6 w-6" />
            </span>
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-blue-200">
                <Sparkles className="h-3 w-3" />
                สมาชิก {shop.shop_name}
              </span>
              <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">
                {mode === 'login' ? 'เข้าสู่ระบบสมาชิก' : 'สมัครสมาชิกฟรี'}
              </h1>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px] text-slate-300">
            <div className="rounded-xl bg-white/5 px-2 py-2">
              <CarFront className="mx-auto mb-1 h-4 w-4 text-blue-300" />
              <span>จำรถข้ามเครื่อง</span>
            </div>
            <div className="rounded-xl bg-white/5 px-2 py-2">
              <Award className="mx-auto mb-1 h-4 w-4 text-blue-300" />
              <span>สะสมแต้มฟรี</span>
            </div>
            <div className="rounded-xl bg-white/5 px-2 py-2">
              <ShieldCheck className="mx-auto mb-1 h-4 w-4 text-blue-300" />
              <span>จองไวใน 10 วิ</span>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6">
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
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`relative z-10 flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition-colors ${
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
                className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </motion.div>
            )}

            {successMsg && (
              <motion.div
                key="ok"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mt-4 flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{successMsg}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <AnimatePresence mode="popLayout">
              {mode === 'register' && (
                <motion.div
                  key="name-field"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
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
                </motion.div>
              )}
            </AnimatePresence>

            <div>
              <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                เบอร์โทรศัพท์ (ใช้เป็นรหัสเข้าสู่ระบบ) <span className="text-rose-600">*</span>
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
                รหัสผ่าน {mode === 'register' && '(อย่างน้อย 4 ตัวอักษร)'}{' '}
                <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'login' ? 'กรอกรหัสผ่านของคุณ' : 'ตั้งรหัสผ่านที่จำง่าย เช่น 123456'}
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

            <AnimatePresence mode="popLayout">
              {mode === 'register' && (
                <motion.div
                  key="register-extra"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.22 }}
                  className="space-y-4 overflow-hidden"
                >
                  <div>
                    <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                      อีเมล (ไม่บังคับ)
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="เช่น name@email.com"
                      className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
                    />
                  </div>

                  {/* Optional first car registration */}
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
                </motion.div>
              )}
            </AnimatePresence>

            <motion.button
              whileTap={{ scale: 0.98 }}
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#1E40AF] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : mode === 'login' ? (
                <LogIn className="h-5 w-5" />
              ) : (
                <UserPlus className="h-5 w-5" />
              )}
              <span>{mode === 'login' ? 'เข้าสู่ระบบทันที' : 'สมัครสมาชิกและเข้าใช้งาน'}</span>
            </motion.button>
          </form>

          {mode === 'login' && (
            <div className="mt-4 rounded-2xl border border-blue-100 bg-[#EFF6FF]/70 p-3.5">
              <p className="text-xs font-semibold text-slate-600">
                อยากลองใช้งานระบบสมาชิกทันที? กดปุ่มด้านล่างได้เลย:
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDemoLogin()}
                className="mt-2 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-[#1D4ED8] transition-colors hover:bg-blue-50 active:scale-[0.99]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>เข้าสู่ระบบบัญชีตัวอย่าง (081-234-5678 / 123456)</span>
              </button>
            </div>
          )}

          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
            <span>ไม่อยากสมัครสมาชิก?</span>
            <Link
              href="/"
              className="inline-flex items-center gap-1 font-bold text-[#1D4ED8] hover:underline"
            >
              <span>จองคิวแบบ Guest ได้เลย</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
