'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Banknote,
  Clock,
  HelpCircle,
  MessageCircle,
  Sparkles,
  Tag,
  Wrench,
  X,
} from 'lucide-react';
import { formatCurrency } from '@/lib/date-utils';
import { SHOP_INFO } from '@/lib/shop-info';
import {
  isServiceAvailableForCarType,
  type CarType,
  type PublicShopSettings,
  type ServicePackage,
} from '@/types/booking';
import { SILK_SPRING, SNAPPY_SPRING, triggerHaptic } from '../MotionPrimitives';

interface PriceFaqModalProps {
  open: boolean;
  onClose: () => void;
  services: ServicePackage[];
  shop: PublicShopSettings;
}

const FAQ_ITEMS = [
  {
    q: 'จองคิวออนไลน์ต้องโอนมัดจำไหม?',
    a: 'ไม่ต้องมัดจำครับ! จองคิวฟรี เลือกจ่ายเงินสดหรือสแกนพร้อมเพย์ที่หน้าร้านหลังรับบริการเสร็จได้เลย',
  },
  {
    q: 'ใช้เวลาล้างรถประมาณกี่นาที?',
    a: 'ล้างสี-ดูดฝุ่นปกติใช้เวลาประมาณ 1 – 1.5 ชั่วโมงครับ ส่วนล้างอัดฉีดใช้เวลาประมาณ 1.5 ชั่วโมง (ขึ้นอยู่กับขนาดรถและสภาพคราบ) ลูกค้าเช็กสถานะรถสดๆ ผ่านมือถือได้ตลอดครับ',
  },
  {
    q: 'ถ้าติดธุระ สามารถเลื่อนหรือยกเลิกคิวได้ไหม?',
    a: 'ได้ครับ เข้าหน้า "เช็กคิว" ด้านล่าง ใส่เบอร์โทรที่ใช้จอง แล้วกดเลื่อนรอบเวลาหรือยกเลิกได้ด้วยตัวเองฟรี',
  },
  {
    q: 'อยากสอบถามเรื่องประดับยนต์หรือประเมินคราบ/รอยก่อนจอง?',
    a: 'กดปุ่ม "แชทเพจ" ด้านบนหรือส่งรูปรถมาถามช่างทางแชท Facebook เพจร้านได้ตลอดครับ',
  },
  {
    q: 'ร้านเปิดวันไหนบ้าง หยุดวันไหน?',
    a: 'เปิดบริการทุกวันอังคาร–อาทิตย์ เวลา 07:00 – 17:00 น. (หยุดประจำทุกวันจันทร์)',
  },
];

export function PriceFaqModal({ open, onClose, services, shop }: PriceFaqModalProps) {
  const [tab, setTab] = useState<'prices' | 'faq'>('prices');

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <motion.div
            initial={{ y: 36, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 28, opacity: 0, scale: 0.98 }}
            transition={SILK_SPRING}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">ตารางราคา & คำถามที่พบบ่อย</h2>
                <p className="text-xs text-slate-500">{shop.shop_name}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="ปิดหน้าต่าง"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Sub-tabs */}
            <div className="grid grid-cols-2 gap-2 border-b border-slate-100 bg-[#F8FAFC] px-5 py-2.5">
              {(
                [
                  { id: 'prices', label: 'ตารางราคาบริการ', icon: Tag },
                  { id: 'faq', label: 'คำถามที่พบบ่อย', icon: HelpCircle },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setTab(item.id);
                    }}
                    className={`relative flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
                      active ? 'text-white' : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="price-faq-tab-pill"
                        transition={SNAPPY_SPRING}
                        className="absolute inset-0 rounded-xl bg-[#1D4ED8]"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-5">
              {tab === 'prices' ? (
                <div className="space-y-3">
                  {services.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">
                      กำลังโหลดรายการบริการ...
                    </p>
                  ) : (
                    services.map((svc) => (
                      <div
                        key={svc.id}
                        className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="text-sm font-bold text-[#0F172A]">{svc.name}</h3>
                              {svc.category === 'accessories' ? (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                                  <Wrench className="h-2.5 w-2.5" /> ประดับยนต์
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                  <Sparkles className="h-2.5 w-2.5" /> คาร์แคร์
                                </span>
                              )}
                            </div>
                            {svc.description && (
                              <p className="mt-0.5 text-xs text-slate-500">{svc.description}</p>
                            )}
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 tabular-nums">
                            <Clock className="h-3 w-3 text-[#1D4ED8]" />
                            ~{svc.duration_minutes} นาที
                          </span>
                        </div>

                        <div className="mt-3 grid grid-cols-3 gap-1.5 text-center sm:grid-cols-5">
                          {(
                            [
                              { type: 'motorcycle', label: 'มอเตอร์ไซค์', price: svc.price_motorcycle ?? 80 },
                              { type: 'eco', label: 'เก๋งเล็ก', price: svc.price_eco },
                              { type: 'sedan', label: 'เก๋งกลาง', price: svc.price_sedan },
                              { type: 'suv', label: 'SUV', price: svc.price_suv },
                              { type: 'pickup_van', label: 'กระบะ/ตู้', price: svc.price_pickup_van },
                            ] as Array<{ type: CarType; label: string; price: number }>
                          ).map((col) => {
                            const enabled = isServiceAvailableForCarType(svc, col.type);
                            return (
                              <div
                                key={col.label}
                                className={`rounded-xl border px-1.5 py-2 ${
                                  enabled
                                    ? 'border-slate-200/80 bg-white'
                                    : 'border-dashed border-slate-200 bg-slate-100/70 opacity-60'
                                }`}
                              >
                                <p className="text-[10px] font-semibold text-slate-500">{col.label}</p>
                                {enabled ? (
                                  <p className="mt-0.5 text-sm font-extrabold text-[#1D4ED8] tabular-nums">
                                    ฿{formatCurrency(col.price)}
                                  </p>
                                ) : (
                                  <p className="mt-0.5 text-xs font-bold text-slate-400">—</p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  )}

                  <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                    <Banknote className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>รับทั้งเงินสดและสแกนโอน PromptPay • จองคิวออนไลน์ฟรี ไม่ต้องมัดจำ</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {FAQ_ITEMS.map((item) => (
                    <div
                      key={item.q}
                      className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5"
                    >
                      <p className="text-sm font-bold text-[#0F172A]">{item.q}</p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.a}</p>
                    </div>
                  ))}

                  <a
                    href={SHOP_INFO.messengerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1877F2] px-4 text-sm font-bold text-white hover:bg-[#166FE5]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>มีคำถามเพิ่มเติม? ทักแชทเพจร้านได้เลย</span>
                  </a>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-slate-100 bg-white px-5 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="flex min-h-[46px] w-full items-center justify-center rounded-2xl bg-[#0F172A] text-sm font-bold text-white hover:bg-slate-800"
              >
                ปิดและเริ่มจองคิวเลย
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
