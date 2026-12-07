'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Percent,
  Plus,
  Tag,
  ToggleLeft,
  ToggleRight,
  Trash2,
} from 'lucide-react';
import {
  deletePromoCode,
  listPromoCodes,
  upsertPromoCode,
} from '@/lib/client-store';
import { formatCurrency } from '@/lib/date-utils';
import type { PromoCode } from '@/types/booking';

export function PromoManager() {
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<'fixed' | 'percent'>('fixed');
  const [discountValue, setDiscountValue] = useState('50');
  const [minSpend, setMinSpend] = useState('200');

  const loadPromos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listPromoCodes();
      setPromos(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดโค้ดส่วนลดไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPromos();
  }, [loadPromos]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      await upsertPromoCode({
        code: code.trim().toUpperCase(),
        description: description.trim(),
        discount_type: discountType,
        discount_value: Number(discountValue),
        min_spend: Number(minSpend) || 0,
        is_active: true,
      });
      setCode('');
      setDescription('');
      setDiscountValue('50');
      setMinSpend('200');
      setNotice('สร้างโค้ดส่วนลดเรียบร้อยแล้ว');
      await loadPromos();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกโค้ดส่วนลดไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (promo: PromoCode) => {
    setNotice(null);
    setError(null);
    try {
      await upsertPromoCode({
        id: promo.id,
        code: promo.code,
        description: promo.description,
        discount_type: promo.discount_type,
        discount_value: promo.discount_value,
        min_spend: promo.min_spend,
        is_active: !promo.is_active,
      });
      await loadPromos();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปเดตสถานะโค้ดไม่สำเร็จ');
    }
  };

  const handleDelete = async (id: string) => {
    setNotice(null);
    setError(null);
    try {
      await deletePromoCode(id);
      setNotice('ลบโค้ดส่วนลดเรียบร้อยแล้ว');
      await loadPromos();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ลบโค้ดส่วนลดไม่สำเร็จ');
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
            <Tag className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">สร้างโค้ดส่วนลดใหม่</h2>
            <p className="text-xs text-slate-500">
              ลูกค้าสามารถกรอกโค้ดส่วนลดได้ทันทีในขั้นตอนจองคิวออนไลน์
            </p>
          </div>
        </div>

        {notice && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">รหัสโค้ด *</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="เช่น CARCARE50"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold uppercase text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">ประเภทส่วนลด</label>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'fixed' | 'percent')}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value="fixed">ลดเป็นบาท (฿)</option>
              <option value="percent">ลดเป็นเปอร์เซ็นต์ (%)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              มูลค่าส่วนลด ({discountType === 'percent' ? '%' : 'บาท'}) *
            </label>
            <input
              type="number"
              required
              min={1}
              max={discountType === 'percent' ? 90 : 10000}
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">ยอดขั้นต่ำ (บาท)</label>
            <input
              type="number"
              min={0}
              value={minSpend}
              onChange={(e) => setMinSpend(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">คำอธิบายสั้นๆ</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="เช่น ส่วนลดลูกค้าใหม่"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
            <button
              type="submit"
              disabled={saving || !code.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              <span>บันทึกโค้ดส่วนลด</span>
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h3 className="mb-4 text-base font-bold text-[#0F172A]">
          รายการโค้ดส่วนลดทั้งหมด ({promos.length})
        </h3>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D4ED8]" />
            กำลังโหลดโค้ดส่วนลด...
          </div>
        ) : promos.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
            ยังไม่มีโค้ดส่วนลดในระบบ
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {promos.map((promo) => (
              <div
                key={promo.id}
                className={`flex items-center justify-between gap-3 rounded-xl border p-4 transition ${
                  promo.is_active
                    ? 'border-blue-200 bg-blue-50/40'
                    : 'border-slate-200 bg-slate-50 opacity-70'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-1 text-xs font-bold tracking-wider text-white">
                      {promo.discount_type === 'percent' ? (
                        <Percent className="h-3 w-3 text-blue-300" />
                      ) : (
                        <Tag className="h-3 w-3 text-blue-300" />
                      )}
                      {promo.code}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                      ลด{' '}
                      {promo.discount_type === 'percent'
                        ? `${promo.discount_value}%`
                        : `฿${formatCurrency(promo.discount_value)}`}
                    </span>
                    <span className="text-xs text-slate-500">
                      ใช้แล้ว {promo.usage_count} ครั้ง
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    {promo.description || 'ไม่มีคำอธิบาย'}
                    {promo.min_spend > 0
                      ? ` • ขั้นต่ำ ฿${formatCurrency(promo.min_spend)}`
                      : ' • ไม่มีขั้นต่ำ'}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleToggle(promo)}
                    title={promo.is_active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
                    className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-100"
                  >
                    {promo.is_active ? (
                      <ToggleRight className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <ToggleLeft className="h-5 w-5 text-slate-400" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(promo.id)}
                    title="ลบโค้ด"
                    className="rounded-lg border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
