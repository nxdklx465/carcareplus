'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  createPromoCode,
  deletePromoCode,
  listPromoCodes,
  togglePromoCode,
} from '@/lib/client-store';
import { formatCurrency } from '@/lib/date-utils';
import type { PromoCode, PromoDiscountType } from '@/types/booking';

export function PromoManager() {
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<PromoDiscountType>('fixed');
  const [discountValue, setDiscountValue] = useState('50');
  const [minSpend, setMinSpend] = useState('200');
  const [maxUses, setMaxUses] = useState('');
  const [expiresAt, setExpiresAt] = useState('');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPromos = useCallback(async () => {
    setLoading(true);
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const created = await createPromoCode({
        code,
        description,
        discount_type: discountType,
        discount_value: Number(discountValue),
        min_spend: Number(minSpend || 0),
        max_uses: maxUses.trim() ? Number(maxUses) : null,
        expires_at: expiresAt.trim() || null,
      });
      setCode('');
      setDescription('');
      setMaxUses('');
      setExpiresAt('');
      setNotice(`สร้างโค้ดส่วนลด "${created.code}" เรียบร้อยแล้ว`);
      await loadPromos();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'สร้างโค้ดส่วนลดไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#1D4ED8]">
            <Tag className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">สร้างโค้ดส่วนลด / คูปองโปรโมชั่น</h2>
            <p className="mt-0.5 text-sm text-slate-600">
              ลูกค้ากรอกโค้ดในหน้าจองคิวเพื่อรับส่วนลดอัตโนมัติ (เช่น ลดเป็นบาท หรือลดเป็น %)
            </p>
          </div>
        </div>

        {notice && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-base font-semibold text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-base font-semibold text-rose-800">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleCreate} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
              รหัสคูปอง (ภาษาอังกฤษ/ตัวเลข) *
            </label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="เช่น WASH50, VIP10"
              className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base font-bold uppercase text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">ประเภทส่วนลด</label>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as PromoDiscountType)}
              className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base font-bold text-[#0F172A] outline-none focus:border-[#1D4ED8]"
            >
              <option value="fixed">ลดเป็นเงิน (บาท)</option>
              <option value="percent">ลดเป็นเปอร์เซ็นต์ (%)</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
              มูลค่าส่วนลด ({discountType === 'percent' ? '%' : 'บาท'}) *
            </label>
            <input
              type="number"
              min={1}
              required
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base font-bold tabular-nums text-[#1D4ED8] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">ยอดขั้นต่ำ (บาท)</label>
            <input
              type="number"
              min={0}
              value={minSpend}
              onChange={(e) => setMinSpend(e.target.value)}
              className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base tabular-nums text-[#0F172A] outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
              จำกัดจำนวนสิทธิ์ (เว้นว่าง = ไม่จำกัด)
            </label>
            <input
              type="number"
              min={1}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              placeholder="ไม่จำกัด"
              className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base tabular-nums text-[#0F172A] outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
              วันหมดอายุ (เว้นว่าง = ไม่มีวันหมด)
            </label>
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">คำอธิบายสั้นๆ</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="เช่น โปรโมชั่นล้างสีดูดฝุ่นวันธรรมดา"
              className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 py-2.5 text-base font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}
              <span>สร้างโค้ดส่วนลด</span>
            </button>
          </div>
        </form>
      </div>

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-12 text-base text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D4ED8]" />
          กำลังโหลดรายการโค้ดส่วนลด...
        </div>
      ) : promos.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-base font-bold text-[#0F172A]">ยังไม่มีโค้ดส่วนลด</p>
        </div>
      ) : (
        <div className="space-y-3">
          {promos.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-xl bg-[#0F172A] px-3 py-1 text-base font-bold tracking-wider text-white">
                    {p.code}
                  </span>
                  <span className="rounded-full bg-[#EFF6FF] px-3 py-0.5 text-sm font-bold text-[#1D4ED8]">
                    ลด {p.discount_type === 'percent' ? `${p.discount_value}%` : `฿${formatCurrency(p.discount_value)}`}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      p.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {p.is_active ? 'เปิดใช้งาน' : 'ปิดชั่วคราว'}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-slate-600">
                  {p.description || 'โค้ดส่วนลดหน้าร้าน'} • ขั้นต่ำ ฿{formatCurrency(p.min_spend)} • ใช้แล้ว{' '}
                  {p.used_count}
                  {p.max_uses ? `/${p.max_uses}` : ''} ครั้ง
                  {p.expires_at ? ` • หมดอายุ ${p.expires_at}` : ''}
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await togglePromoCode(p.id, !p.is_active);
                    await loadPromos();
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-1.5 text-sm font-bold text-[#0F172A] hover:bg-slate-100"
                >
                  {p.is_active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  <span>{p.is_active ? 'ปิด' : 'เปิด'}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deletePromoCode(p.id);
                    await loadPromos();
                  }}
                  aria-label="ลบโค้ด"
                  className="flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
