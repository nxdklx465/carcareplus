'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Download, Home, Loader2, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { formatCurrency, formatPhoneDisplay, formatThaiDate } from '@/lib/date-utils';
import {
  downloadBookingReceiptPng,
  getReceiptDateLabel,
  getReceiptDocumentTitle,
  getReceiptTimeRow,
  getReceiptVehicleDisplay,
} from '@/lib/receipt-image';
import {
  PAYMENT_STATUS_META,
  type Booking,
  type PublicShopSettings,
} from '@/types/booking';

interface ReceiptPreviewModalProps {
  booking: Booking | null;
  shop: PublicShopSettings;
  onClose: () => void;
}

export function ReceiptPreviewModal({ booking, shop, onClose }: ReceiptPreviewModalProps) {
  const [saving, setSaving] = useState(false);

  if (!booking) return null;

  const isPaid = booking.payment_status === 'paid';
  const docTitle = getReceiptDocumentTitle(booking);
  const dateLabel = getReceiptDateLabel(booking);
  const [timeLabel, timeValue] = getReceiptTimeRow(booking);
  const vehicleDisplay = getReceiptVehicleDisplay(booking);
  const payMeta = PAYMENT_STATUS_META[booking.payment_status ?? 'unpaid'];

  const rows: Array<[string, string]> = [
    [dateLabel, formatThaiDate(booking.booking_date, 'long')],
    [timeLabel, timeValue],
    ['ชื่อลูกค้า', booking.customer_name],
    ['เบอร์โทรศัพท์', formatPhoneDisplay(booking.customer_phone)],
    ['รถยนต์ / ทะเบียน', vehicleDisplay],
    ['รายการบริการ', booking.service_name],
    ['วิธีชำระเงิน', booking.payment_method === 'promptpay' ? 'สแกนจ่าย PromptPay' : 'เงินสดหน้าร้าน'],
  ];

  if (booking.assigned_staff) {
    rows.push(['ช่างผู้ดูแล', booking.assigned_staff]);
  }
  if (booking.extra_items && booking.extra_items.length > 0) {
    for (const extra of booking.extra_items) {
      rows.push([`+ ${extra.name}`, `฿${formatCurrency(extra.price)}`]);
    }
  }
  if (booking.discount_amount && booking.discount_amount > 0) {
    rows.push([
      `ส่วนลด (${booking.promo_code || 'PROMO'})`,
      `-฿${formatCurrency(booking.discount_amount)}`,
    ]);
  }

  const handleSaveImage = async () => {
    setSaving(true);
    try {
      await downloadBookingReceiptPng(booking, shop);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
        <div onClick={onClose} className="fixed inset-0" />

        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 400, damping: 26 }}
          className="relative z-10 max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-[#F8FAFC] p-3 shadow-2xl sm:p-4"
        >
          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างใบเสร็จ"
            className="absolute right-5 top-5 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xs hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Receipt Document Card */}
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            {/* Dark Header */}
            <div className="bg-[#0F172A] px-5 py-5 text-white">
              <p className="pr-10 text-xs font-semibold text-blue-300">{shop.shop_name}</p>
              <h2 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">{docTitle}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                โทร. {shop.shop_phone}
                {shop.shop_address ? ` • ${shop.shop_address}` : ''}
              </p>
            </div>

            <div className="p-4 sm:p-5">
              {/* Booking Code + Payment Status Badge */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 py-3">
                <div>
                  <p className="text-[11px] font-semibold text-slate-500">เลขที่อ้างอิง / รหัสคิว</p>
                  <p className="text-lg font-bold tracking-tight text-[#0F172A] tabular-nums">
                    {booking.booking_code}
                  </p>
                </div>
                <span
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${payMeta.badgeClass}`}
                >
                  {payMeta.label}
                </span>
              </div>

              {/* Detail Rows */}
              <dl className="mt-4 divide-y divide-slate-100 text-sm">
                {rows.map(([label, value]) => (
                  <div key={label} className="flex items-start justify-between gap-3 py-2.5">
                    <dt className="shrink-0 text-xs font-medium text-slate-500 sm:text-sm">
                      {label}
                    </dt>
                    <dd className="min-w-0 break-words text-right text-xs font-bold text-[#0F172A] sm:text-sm">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>

              {/* Total Net Box */}
              <div className="mt-4 flex items-center justify-between rounded-2xl border border-blue-200 bg-[#EFF6FF] px-4 py-3.5">
                <span className="text-sm font-bold text-[#1E3A8A]">
                  {isPaid ? 'ยอดชำระสุทธิ' : 'ยอดชำระโดยประมาณ'}
                </span>
                <span className="text-2xl font-bold text-[#1D4ED8] tabular-nums">
                  ฿{formatCurrency(booking.total_price)}
                </span>
              </div>

              <p className="mt-3 text-center text-[11px] text-slate-500">
                ขอบคุณที่ใช้บริการ {shop.shop_name} • โปรดเก็บไว้เป็นหลักฐาน
              </p>
            </div>
          </div>

          {/* Action Buttons directly below the receipt card */}
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveImage()}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#1E40AF] disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>{saving ? 'กำลังสร้างรูป...' : 'บันทึกรูปภาพใบเสร็จ'}</span>
            </button>

            <Link
              href="/"
              onClick={onClose}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-[#0F172A] shadow-xs hover:bg-slate-50"
            >
              <Home className="h-4 w-4 text-[#1D4ED8]" />
              <span>กลับหน้าหลัก</span>
            </Link>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
