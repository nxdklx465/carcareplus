'use client';

import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Download,
  ImagePlus,
  Loader2,
  QrCode,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatCurrency } from '@/lib/date-utils';
import {
  formatPromptPayDisplay,
  generatePromptPayQrDataUrl,
} from '@/lib/promptpay';
import { uploadMediaImage } from '@/lib/storage';

interface PromptPayPanelProps {
  promptpayId: string;
  promptpayName: string;
  amount: number;
  slipDataUrl: string;
  onSlipChange: (nextDataUrl: string) => void;
  onError?: (message: string) => void;
  compact?: boolean;
}

export function PromptPayPanel({
  promptpayId,
  promptpayName,
  amount,
  slipDataUrl,
  onSlipChange,
  onError,
  compact = false,
}: PromptPayPanelProps) {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [compressing, setCompressing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    if (!promptpayId.trim()) return;
    void generatePromptPayQrDataUrl(promptpayId, amount)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [promptpayId, amount]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    try {
      const uploaded = await uploadMediaImage(file, 'slips', { maxWidth: 920, quality: 0.76 });
      onSlipChange(uploaded.url);
    } catch (err) {
      if (onError) {
        onError(err instanceof Error ? err.message : 'อัปโหลดรูปสลิปไม่สำเร็จ');
      }
    } finally {
      setCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadQr = () => {
    if (!qrUrl) return;
    const link = document.createElement('a');
    link.href = qrUrl;
    link.download = `promptpay-${amount}thb.png`;
    link.click();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="rounded-2xl border border-neutral-200 bg-[#FAFAF9] p-4 sm:p-5"
    >
      <div className={`grid grid-cols-1 gap-4 ${compact ? '' : 'sm:grid-cols-2 sm:items-center'}`}>
        {/* Left: Official Thai PromptPay QR */}
        <div className="flex flex-col items-center rounded-2xl border border-neutral-200 bg-white p-4 text-center">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-3 py-1 text-[11px] font-bold text-white">
            <QrCode className="h-3.5 w-3.5 text-[#F97316]" />
            <span>Thai QR PromptPay</span>
          </div>

          {qrUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qrUrl}
              alt="QR พร้อมเพย์ชำระเงิน"
              className="h-44 w-44 rounded-xl border border-neutral-100 bg-white p-1"
            />
          ) : (
            <div className="flex h-44 w-44 items-center justify-center rounded-xl bg-neutral-100">
              <Loader2 className="h-6 w-6 animate-spin text-[#EA580C]" />
            </div>
          )}

          <p className="mt-2 text-xl font-bold text-[#EA580C] tabular-nums">
            ฿{formatCurrency(amount)}
          </p>
          <p className="text-xs font-bold text-[#111111]">{promptpayName}</p>
          <p className="text-[11px] text-neutral-500 tabular-nums">
            พร้อมเพย์: {formatPromptPayDisplay(promptpayId)}
          </p>

          <button
            type="button"
            onClick={handleDownloadQr}
            className="mt-2.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-neutral-200 bg-[#FAFAF9] px-3 py-1.5 text-xs font-bold text-[#111111] hover:bg-neutral-100"
          >
            <Download className="h-3.5 w-3.5 text-[#EA580C]" />
            <span>บันทึกรูป QR ไว้สแกน</span>
          </button>
        </div>

        {/* Right: Slip Upload Box */}
        <div className="space-y-3">
          <div>
            <p className="text-sm font-bold text-[#111111]">แนบสลิปโอนเงิน (เพื่อยืนยันยอด)</p>
            <p className="mt-0.5 text-xs leading-relaxed text-neutral-600">
              สแกนจ่ายด้วยแอปธนาคารใดก็ได้ (ยอดเงิน ฿{formatCurrency(amount)} ขึ้นให้อัตโนมัติ)
              แล้วอัปโหลดรูปสลิปด้านล่าง หรือจะแนบทีหลังในหน้าเช็กคิวก็ได้ครับ
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          {slipDataUrl ? (
            <div className="rounded-2xl border border-emerald-200 bg-white p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  แนบสลิปเรียบร้อยแล้ว
                </span>
                <button
                  type="button"
                  onClick={() => onSlipChange('')}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  ลบ
                </button>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={slipDataUrl}
                alt="ตัวอย่างสลิปโอนเงิน"
                className="mt-2 max-h-44 w-full rounded-xl border border-neutral-100 bg-neutral-50 object-contain"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-2 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-[#FAFAF9] px-3 py-1.5 text-xs font-bold text-neutral-700 hover:bg-neutral-100"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>เปลี่ยนรูปสลิป</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={compressing}
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[112px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-neutral-300 bg-white p-4 text-center transition-colors hover:border-[#111111] hover:bg-neutral-50"
            >
              {compressing ? (
                <>
                  <Loader2 className="h-6 w-6 animate-spin text-[#EA580C]" />
                  <span className="text-xs font-bold text-[#EA580C]">กำลังย่อและเตรียมรูปสลิป...</span>
                </>
              ) : (
                <>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#EA580C]">
                    <ImagePlus className="h-5 w-5" />
                  </span>
                  <span className="text-sm font-bold text-[#111111]">แตะเพื่ออัปโหลดรูปสลิปโอนเงิน</span>
                  <span className="text-[11px] text-neutral-500">รองรับ JPG / PNG จากเครื่องมือถือ</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
