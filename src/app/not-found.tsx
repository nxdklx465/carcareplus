import Link from 'next/link';
import { CarFront, Home, PhoneCall, Search } from 'lucide-react';
import { SHOP_INFO } from '@/lib/shop-info';

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center justify-center px-4 py-16 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-blue-50 text-[#1D4ED8]">
        <CarFront className="h-8 w-8" />
      </div>
      <p className="mt-4 text-xs font-bold uppercase tracking-widest text-[#1D4ED8]">404 — ไม่พบหน้าที่ต้องการ</p>
      <h1 className="mt-1 text-2xl font-bold text-[#0F172A]">ไม่พบหน้าเว็บนี้ในระบบ</h1>
      <p className="mt-2 text-sm text-slate-500">
        ลิงก์อาจพิมพ์ผิดหรือถูกย้ายไปแล้ว คุณสามารถกลับไปหน้าจองคิวหรือหน้าเช็กสถานะรถได้เลยครับ
      </p>

      <div className="mt-6 flex w-full flex-col gap-2.5 sm:flex-row sm:justify-center">
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 text-sm font-bold text-white hover:bg-[#1E40AF]"
        >
          <Home className="h-4 w-4" />
          <span>ไปหน้าจองคิว</span>
        </Link>
        <Link
          href="/status"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 text-sm font-bold text-[#0F172A] hover:bg-slate-50"
        >
          <Search className="h-4 w-4 text-[#1D4ED8]" />
          <span>เช็กสถานะคิว</span>
        </Link>
        <a
          href={SHOP_INFO.phoneHref}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-5 text-sm font-bold text-slate-700 hover:bg-slate-100"
        >
          <PhoneCall className="h-4 w-4 text-[#1D4ED8]" />
          <span>โทร {SHOP_INFO.phoneDisplay}</span>
        </a>
      </div>
    </div>
  );
}
