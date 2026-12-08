'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Calculator,
  CheckCircle2,
  Loader2,
  QrCode,
  Save,
  TrendingDown,
} from 'lucide-react';
import { getBookingsByDate, listShopExpenses } from '@/lib/client-store';
import { formatCurrency, formatThaiDate, getTodayBangkok } from '@/lib/date-utils';
import { listDailyClosings, saveDailyClosing } from '@/lib/ops-store';
import type { DailyClosing } from '@/types/booking';

export function DailyClosingPanel() {
  const [closingDate, setClosingDate] = useState(() => getTodayBangkok());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [cashSales, setCashSales] = useState(0);
  const [promptpaySales, setPromptpaySales] = useState(0);
  const [unpaidTotal, setUnpaidTotal] = useState(0);
  const [totalExpenses, setTotalExpenses] = useState(0);

  const [openingCash, setOpeningCash] = useState('1000');
  const [actualCash, setActualCash] = useState('');
  const [note, setNote] = useState('');

  const [history, setHistory] = useState<DailyClosing[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadForDate = useCallback(async (dateStr: string) => {
    setLoading(true);
    setError(null);
    try {
      const [{ bookings }, allExpenses, closings] = await Promise.all([
        getBookingsByDate(dateStr),
        listShopExpenses('all').catch(() => []),
        listDailyClosings(10).catch(() => []),
      ]);

      let cash = 0;
      let pp = 0;
      let unpaid = 0;
      for (const b of bookings) {
        if (b.status === 'cancelled') continue;
        if (b.payment_status === 'paid') {
          if (b.payment_method === 'promptpay') pp += Number(b.total_price ?? 0);
          else cash += Number(b.total_price ?? 0);
        } else {
          unpaid += Number(b.total_price ?? 0);
        }
      }

      const expDay = allExpenses
        .filter((e) => e.expense_date === dateStr)
        .reduce((s, e) => s + Number(e.amount ?? 0), 0);

      setCashSales(cash);
      setPromptpaySales(pp);
      setUnpaidTotal(unpaid);
      setTotalExpenses(expDay);
      setHistory(closings);

      const existing = closings.find((c) => c.closing_date === dateStr);
      if (existing) {
        setOpeningCash(String(existing.opening_cash));
        setActualCash(String(existing.actual_cash));
        setNote(existing.note);
      } else {
        setActualCash(String(Math.max(0, 1000 + cash - expDay)));
        setNote('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดข้อมูลปิดยอดไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadForDate(closingDate);
  }, [closingDate, loadForDate]);

  const openingNum = Math.max(0, Math.round(Number(openingCash) || 0));
  const expectedCash = openingNum + cashSales - totalExpenses;
  const actualNum = Math.max(0, Math.round(Number(actualCash) || 0));
  const diff = actualNum - expectedCash;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      await saveDailyClosing({
        closing_date: closingDate,
        opening_cash: openingNum,
        cash_sales: cashSales,
        promptpay_sales: promptpaySales,
        total_expenses: totalExpenses,
        actual_cash: actualNum,
        note,
      });
      setNotice(`บันทึกปิดยอดประจำวันที่ ${formatThaiDate(closingDate, 'short')} เรียบร้อยแล้ว`);
      await loadForDate(closingDate);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกปิดยอดไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Calculator className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-[#0F172A]">
              ปิดกะ / สรุปยอดเงินสดในเก๊ะประจำวัน
            </h3>
            <p className="text-xs text-slate-500">
              แยกเงินสดในลิ้นชักกับเงินโอน PromptPay อัตโนมัติ เทียบกับเงินจริงตอนปิดร้าน
            </p>
          </div>
        </div>

        <input
          type="date"
          value={closingDate}
          onChange={(e) => {
            if (e.target.value) setClosingDate(e.target.value);
          }}
          className="min-h-[42px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm font-bold text-[#0F172A]"
        />
      </div>

      {notice && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-8 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D4ED8]" />
          กำลังคำนวณยอดประจำวัน...
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                <Banknote className="h-4 w-4" /> รับเงินสดจริงวันนี้
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-900 tabular-nums">
                ฿{formatCurrency(cashSales)}
              </p>
            </div>
            <div className="rounded-2xl border border-blue-200 bg-[#EFF6FF] p-4">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D4ED8]">
                <QrCode className="h-4 w-4" /> รับโอน PromptPay จริง
              </p>
              <p className="mt-1 text-2xl font-bold text-[#0F172A] tabular-nums">
                ฿{formatCurrency(promptpaySales)}
              </p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700">
                <TrendingDown className="h-4 w-4" /> รายจ่ายวันนี้
              </p>
              <p className="mt-1 text-2xl font-bold text-rose-700 tabular-nums">
                -฿{formatCurrency(totalExpenses)}
              </p>
              {unpaidTotal > 0 && (
                <p className="mt-0.5 text-[11px] font-semibold text-amber-700 tabular-nums">
                  (ค้างชำระยังไม่เก็บ ฿{formatCurrency(unpaidTotal)})
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                เงินทอนเปิดเก๊ะ (บาท)
              </label>
              <input
                type="number"
                min={0}
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-base font-bold text-[#0F172A] tabular-nums"
              />
            </div>

            <div className="flex flex-col justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2">
              <p className="text-[11px] font-bold text-slate-500">เงินสดที่ควรมีในเก๊ะ</p>
              <p className="text-xl font-bold text-[#1D4ED8] tabular-nums">
                ฿{formatCurrency(expectedCash)}
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                เงินสดที่นับได้จริง (บาท)
              </label>
              <input
                type="number"
                min={0}
                required
                value={actualCash}
                onChange={(e) => setActualCash(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-blue-300 bg-white px-3 text-base font-bold text-[#0F172A] tabular-nums focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              className={`rounded-2xl border px-4 py-2.5 text-sm font-bold tabular-nums ${
                diff === 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : diff > 0
                    ? 'border-blue-200 bg-blue-50 text-blue-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {diff === 0
                ? '✅ ยอดเงินสดในเก๊ะตรงเป๊ะ (ผลต่าง ฿0)'
                : diff > 0
                  ? `➕ เงินสดเกิน +฿${formatCurrency(diff)}`
                  : `⚠️ เงินสดขาด -฿${formatCurrency(Math.abs(diff))}`}
            </div>

            <div className="flex flex-1 gap-2 sm:max-w-md">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="หมายเหตุปิดกะ (ไม่บังคับ)"
                className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A]"
              />
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>บันทึกปิดยอด</span>
              </button>
            </div>
          </div>

          {history.length > 0 && (
            <div className="border-t border-slate-100 pt-4">
              <p className="mb-2 text-xs font-bold text-slate-500">ประวัติการปิดยอดล่าสุด</p>
              <div className="space-y-1.5">
                {history.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-[#F8FAFC] px-3.5 py-2 text-xs"
                  >
                    <span className="font-bold text-[#0F172A]">
                      {formatThaiDate(item.closing_date, 'short')}
                    </span>
                    <span className="text-slate-600 tabular-nums">
                      เงินสด ฿{formatCurrency(item.cash_sales)} • โอน ฿{formatCurrency(item.promptpay_sales)} • จ่าย -฿{formatCurrency(item.total_expenses)}
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        item.cash_diff === 0
                          ? 'text-emerald-700'
                          : item.cash_diff > 0
                            ? 'text-blue-700'
                            : 'text-rose-700'
                      }`}
                    >
                      นับจริง ฿{formatCurrency(item.actual_cash)} ({item.cash_diff >= 0 ? '+' : ''}
                      {formatCurrency(item.cash_diff)})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      )}
    </section>
  );
}
