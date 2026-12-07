'use client';

import { useState } from 'react';
import { AlertCircle, Delete, Loader2, LockKeyhole } from 'lucide-react';

interface PinLoginProps {
  shopName: string;
  onSuccess: () => void;
}

export function PinLogin({ shopName, onSuccess }: PinLoginProps) {
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submitPin = async (pinToSubmit: string) => {
    if (!pinToSubmit.trim()) {
      setErrorMsg('กรุณากรอกรหัส PIN');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinToSubmit }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'รหัส PIN ไม่ถูกต้อง');
      }
      onSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  const handleDigit = (digit: string) => {
    if (loading || pin.length >= 10) return;
    setErrorMsg(null);
    setPin((prev) => prev + digit);
  };

  const handleBackspace = () => {
    if (loading) return;
    setPin((prev) => prev.slice(0, -1));
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-200 bg-blue-50 text-[#1D4ED8]">
            <LockKeyhole className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-[#0F172A]">ระบบจัดการสำหรับเจ้าของร้าน</h1>
          <p className="mt-1 text-sm text-slate-600">
            {shopName} • กรอกรหัส PIN เพื่อจัดการร้าน
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitPin(pin);
          }}
          className="mt-6 space-y-4"
        >
          <div>
            <label htmlFor="adminPinInput" className="sr-only">
              รหัส PIN
            </label>
            <input
              id="adminPinInput"
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => {
                setErrorMsg(null);
                setPin(e.target.value);
              }}
              placeholder="กรอกรหัส PIN (ค่าเริ่มต้น 123456)"
              className="min-h-[56px] w-full rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 text-center text-2xl font-bold tracking-[0.3em] text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => handleDigit(digit)}
                className="min-h-[54px] rounded-2xl border border-slate-200 bg-[#F8FAFC] text-xl font-bold text-[#0F172A] transition-colors hover:bg-slate-100 active:bg-slate-200 tabular-nums"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPin('')}
              className="min-h-[54px] rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              ล้างค่า
            </button>
            <button
              type="button"
              onClick={() => handleDigit('0')}
              className="min-h-[54px] rounded-2xl border border-slate-200 bg-[#F8FAFC] text-xl font-bold text-[#0F172A] transition-colors hover:bg-slate-100 active:bg-slate-200 tabular-nums"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="ลบตัวเลข"
              className="flex min-h-[54px] items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <Delete className="h-5 w-5" />
            </button>
          </div>

          <button
            type="submit"
            disabled={loading || !pin}
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-lg font-bold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>กำลังตรวจสอบ...</span>
              </>
            ) : (
              <span>เข้าสู่ระบบ</span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
