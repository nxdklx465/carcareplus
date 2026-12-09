'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('App runtime error:', error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center justify-center px-4 py-16 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-rose-50 text-rose-600">
        <AlertTriangle className="h-8 w-8" />
      </div>
      <h1 className="mt-4 text-2xl font-bold text-[#0F172A]">เกิดข้อผิดพลาดชั่วคราว</h1>
      <p className="mt-2 text-sm text-slate-500">
        ขออภัยในความไม่สะดวกครับ ลองกดรีโหลดหน้านี้อีกครั้ง หรือกลับไปหน้าแรกเพื่อดำเนินการต่อ
      </p>

      <div className="mt-6 flex w-full flex-col gap-2.5 sm:flex-row sm:justify-center">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 text-sm font-bold text-white hover:bg-[#1E40AF]"
        >
          <RefreshCw className="h-4 w-4" />
          <span>ลองใหม่อีกครั้ง</span>
        </button>
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 text-sm font-bold text-[#0F172A] hover:bg-slate-50"
        >
          <Home className="h-4 w-4 text-[#1D4ED8]" />
          <span>กลับหน้าแรก</span>
        </Link>
      </div>
    </div>
  );
}
