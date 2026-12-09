import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, FileText, Lock, PhoneCall, ShieldCheck } from 'lucide-react';
import { SHOP_INFO } from '@/lib/shop-info';

export const metadata: Metadata = {
  title: 'นโยบายความเป็นส่วนตัว (PDPA) และเงื่อนไขการจองคิว',
  description: `นโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA) และเงื่อนไขการใช้บริการจองคิวออนไลน์ของ ${SHOP_INFO.name}`,
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-7 pb-24 sm:py-10 lg:pb-12">
      <Link
        href="/"
        className="mb-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 hover:text-[#0F172A]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>กลับหน้าจองคิว</span>
      </Link>

      <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
        <div className="bg-[#0F172A] px-6 py-6 text-white sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1D4ED8] text-white">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <div>
              <p className="text-xs font-semibold text-blue-200">{SHOP_INFO.name}</p>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                นโยบายความเป็นส่วนตัว (PDPA) และเงื่อนไขการจองคิว
              </h1>
            </div>
          </div>
        </div>

        <div className="space-y-6 p-6 text-sm leading-relaxed text-slate-700 sm:p-8">
          <section className="space-y-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
              <Lock className="h-4 w-4 text-[#1D4ED8]" />
              <span>1. ข้อมูลส่วนบุคคลที่ทางร้านจัดเก็บ</span>
            </h2>
            <p>
              เพื่อให้สามารถให้บริการจองคิวล้างรถและประดับยนต์ได้อย่างถูกต้องและรวดเร็ว ทางร้านจัดเก็บเฉพาะข้อมูลที่จำเป็น ได้แก่:
            </p>
            <ul className="list-disc space-y-1 pl-5 text-slate-600">
              <li>ชื่อเล่นหรือชื่อ-นามสกุล และเบอร์โทรศัพท์ สำหรับติดต่อยืนยันคิวและแจ้งรับรถ</li>
              <li>อีเมล (เฉพาะกรณีลูกค้าสมัครสมาชิกหรือเข้าสู่ระบบด้วย Google)</li>
              <li>ข้อมูลรถยนต์ (ประเภทรถ รุ่นรถ ทะเบียนรถ) เพื่อจัดเตรียมช่องบริการและประเมินราคา</li>
              <li>รูปถ่ายสภาพรถก่อน-หลังรับบริการ (Inspection) เพื่อความโปร่งใสในการดูแลรถ</li>
              <li>หลักฐานการโอนเงิน (สลิป PromptPay) เฉพาะกรณีลูกค้าเลือกชำระเงินผ่านการโอน</li>
            </ul>
          </section>

          <section className="space-y-2 border-t border-slate-100 pt-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>2. วัตถุประสงค์การใช้ข้อมูลและการรักษาความปลอดภัย</span>
            </h2>
            <ul className="list-disc space-y-1 pl-5 text-slate-600">
              <li>ใช้เพื่อจัดคิวบริการ แจ้งเตือนสถานะรถ และตรวจสอบประวัติการรับบริการ/แพ็กเกจเหมาของลูกค้า</li>
              <li>ข้อมูลลูกค้าถูกจำกัดสิทธิ์การเข้าถึงด้วยระบบความปลอดภัยฐานข้อมูล (Row Level Security) ไม่มีการเปิดเผยหรือขายข้อมูลให้บุคคลภายนอก</li>
              <li>หน้ากระดานคิวห้องรับรอง (/board) แสดงเฉพาะรหัสคิวและข้อมูลรถเบื้องต้น โดยไม่แสดงเบอร์โทรศัพท์หรือสลิปการโอนเงิน</li>
            </ul>
          </section>

          <section className="space-y-2 border-t border-slate-100 pt-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
              <FileText className="h-4 w-4 text-[#1D4ED8]" />
              <span>3. เงื่อนไขการจองคิว การเลื่อนนัด และความรับผิดชอบทรัพย์สิน</span>
            </h2>
            <ul className="list-disc space-y-1 pl-5 text-slate-600">
              <li>
                <strong>ไม่ต้องมัดจำล่วงหน้า:</strong> ลูกค้าสามารถจองคิวและชำระเงินหน้าร้านหลังรับรถได้ (หรือเลือกโอน PromptPay ล่วงหน้าได้ตามสะดวก)
              </li>
              <li>
                <strong>การมาถึงตามเวลานัด:</strong> กรุณานำรถมาถึงร้านก่อนหรือภายในเวลานัดหมาย หากมาช้ากว่า 15 นาทีโดยไม่แจ้งล่วงหน้า ทางร้านขอสงวนสิทธิ์เลื่อนคิวถัดไปเข้ารับบริการก่อน
              </li>
              <li>
                <strong>การเลื่อนหรือยกเลิกคิว:</strong> สามารถกดเลื่อนเวลาหรือยกเลิกคิวได้ด้วยตนเองผ่านหน้า &ldquo;เช็กสถานะคิว&rdquo; ก่อนถึงเวลานัดหมาย หรือโทรแจ้งทางร้านโดยตรง
              </li>
              <li>
                <strong>ทรัพย์สินมีค่าภายในรถ:</strong> กรุณานำทรัพย์สินมีค่า เงินสด หรือเอกสารสำคัญติดตัวออกก่อนส่งมอบรถ ทางร้านดูแลรถทุกคันอย่างสุดความสามารถ แต่ขอสงวนสิทธิ์ไม่รับผิดชอบต่อทรัพย์สินมีค่าที่สูญหายภายในห้องโดยสาร
              </li>
              <li>
                <strong>ราคาบริการ:</strong> ราคาที่แสดงบนหน้าเว็บเป็นราคาประเมินตามขนาดรถ กรณีรถมีคราบฝังแน่นพิเศษ (เช่น ยางมะตอย ละอองสี ขนสัตว์จำนวนมาก) ทางร้านจะแจ้งประเมินเพิ่มเติมและขออนุญาตลูกค้าก่อนดำเนินการเสมอ
              </li>
            </ul>
          </section>

          <section className="space-y-2 border-t border-slate-100 pt-5">
            <h2 className="text-base font-bold text-[#0F172A]">
              4. สิทธิของเจ้าของข้อมูลส่วนบุคคล (PDPA) และช่องทางติดต่อ
            </h2>
            <p className="text-slate-600">
              ลูกค้าสามารถขอตรวจสอบ แก้ไข หรือขอลบข้อมูลส่วนบุคคลของตนเองออกจากระบบได้ตลอดเวลา โดยติดต่อโดยตรงที่{' '}
              <strong className="text-[#0F172A]">{SHOP_INFO.name}</strong> ({SHOP_INFO.address})
            </p>
            <div className="pt-2">
              <a
                href={SHOP_INFO.phoneHref}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-bold text-white hover:bg-[#1E40AF]"
              >
                <PhoneCall className="h-4 w-4" />
                <span>ติดต่อร้าน โทร {SHOP_INFO.phoneDisplay}</span>
              </a>
            </div>
          </section>
        </div>
      </article>
    </div>
  );
}
