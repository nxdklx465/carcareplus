'use client';

import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

interface OtpDigitInputProps {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  errorShakeKey?: number;
}

export function OtpDigitInput({
  value,
  onChange,
  disabled = false,
  errorShakeKey = 0,
}: OtpDigitInputProps) {
  const [length, setLength] = useState<6 | 8>(6);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (value.length > 6 && length === 6) {
      setLength(8);
    }
  }, [value, length]);

  const digits = Array.from({ length }, (_, idx) => value[idx] ?? '');

  const handleBoxChange = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = digits.map((d, i) => (i === idx ? '' : d)).join('');
      onChange(next);
      return;
    }

    // Handle full paste (6 or 8 digits)
    if (clean.length > 1) {
      const nextLen: 6 | 8 = clean.length > 6 ? 8 : length;
      if (nextLen !== length) setLength(nextLen);
      const sliced = clean.slice(0, nextLen);
      onChange(sliced);
      const targetIdx = Math.min(sliced.length, nextLen - 1);
      setTimeout(() => inputRefs.current[targetIdx]?.focus(), 10);
      return;
    }

    const nextArr = [...digits];
    nextArr[idx] = clean;
    onChange(nextArr.join(''));
    if (idx < length - 1) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < length - 1) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    e.preventDefault();
    const nextLen: 6 | 8 = pasted.length > 6 ? 8 : length;
    if (nextLen !== length) setLength(nextLen);
    const sliced = pasted.slice(0, nextLen);
    onChange(sliced);
    const targetIdx = Math.min(sliced.length, nextLen - 1);
    setTimeout(() => inputRefs.current[targetIdx]?.focus(), 10);
  };

  return (
    <div className="space-y-2">
      <motion.div
        key={errorShakeKey}
        animate={errorShakeKey > 0 ? { x: [-6, 6, -4, 4, 0] } : { x: 0 }}
        transition={{ duration: 0.32 }}
        className={`grid gap-2 ${length === 8 ? 'grid-cols-8' : 'grid-cols-6'}`}
      >
        {digits.map((digit, idx) => {
          const filled = Boolean(digit);
          return (
            <motion.div
              key={idx}
              animate={filled ? { scale: [1, 1.07, 1] } : { scale: 1 }}
              transition={{ duration: 0.18 }}
            >
              <input
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                maxLength={length}
                disabled={disabled}
                value={digit}
                onChange={(e) => handleBoxChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={handlePaste}
                aria-label={`รหัส OTP หลักที่ ${idx + 1}`}
                className={`h-13 min-h-[52px] w-full rounded-xl border text-center text-xl font-bold tabular-nums outline-none transition-all ${
                  filled
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] shadow-xs'
                    : 'border-slate-200 bg-white text-[#0F172A] focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100'
                }`}
              />
            </motion.div>
          );
        })}
      </motion.div>

      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span>วาง (Paste) รหัสจากอีเมลทีเดียวได้ทันที</span>
        <button
          type="button"
          onClick={() => {
            const nextLen: 6 | 8 = length === 6 ? 8 : 6;
            setLength(nextLen);
            onChange(value.slice(0, nextLen));
          }}
          className="font-semibold text-[#1D4ED8] hover:underline"
        >
          {length === 6 ? 'ได้รับรหัส 8 หลัก?' : 'สลับกลับ 6 หลัก'}
        </button>
      </div>
    </div>
  );
}
