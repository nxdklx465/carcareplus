'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Clock,
  Download,
  Loader2,
  Plus,
  Receipt,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  addShopExpense,
  deleteShopExpense,
  getAnalyticsReport,
  listShopExpenses,
  listShopStaff,
} from '@/lib/client-store';
import { downloadBookingsCsv } from '@/lib/csv-export';
import { formatCurrency, formatThaiDate, getTodayBangkok } from '@/lib/date-utils';
import {
  EXPENSE_CATEGORY_LABELS,
  type AnalyticsReport,
  type Booking,
  type ExpenseCategory,
  type ShopExpense,
  type ShopStaff,
} from '@/types/booking';
import { DailyClosingPanel } from './DailyClosingPanel';

type PresetPeriod = 'today' | '7d' | 'month' | 'all';

const PERIOD_OPTIONS: Array<{ id: PresetPeriod; label: string }> = [
  { id: 'today', label: 'วันนี้' },
  { id: '7d', label: '7 วันล่าสุด' },
  { id: 'month', label: 'เดือนนี้' },
  { id: 'all', label: 'ทั้งหมด' },
];

export function AnalyticsManager() {
  const [period, setPeriod] = useState<PresetPeriod>('month');
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [expenses, setExpenses] = useState<ShopExpense[]>([]);
  const [staffList, setStaffList] = useState<ShopStaff[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add Expense form
  const [expDate, setExpDate] = useState(getTodayBangkok());
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('supplies');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const loadReport = useCallback(async (selected: PresetPeriod) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [res, expList, staffData] = await Promise.all([
        getAnalyticsReport(selected),
        listShopExpenses(selected).catch(() => [] as ShopExpense[]),
        listShopStaff().catch(() => [] as ShopStaff[]),
      ]);
      setReport(res.report);
      setBookings(res.bookings);
      setExpenses(expList);
      setStaffList(staffData);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'โหลดรายงานยอดขายไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport(period);
  }, [period, loadReport]);

  const handleExportCsv = () => {
    const filename = `lek-carcare-report-${period}-${getTodayBangkok()}.csv`;
    downloadBookingsCsv(bookings, filename);
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavingExp(true);
    try {
      await addShopExpense({
        expense_date: expDate,
        category: expCategory,
        title: expTitle,
        amount: Number(expAmount),
      });
      setExpTitle('');
      setExpAmount('');
      await loadReport(period);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'บันทึกรายจ่ายไม่สำเร็จ');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    setErrorMsg(null);
    try {
      await deleteShopExpense(id);
      await loadReport(period);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ลบรายจ่ายไม่สำเร็จ');
    }
  };

  const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount ?? 0), 0);
  const netProfit = (report?.totalRevenue ?? 0) - totalExpenses;

  const maxDailyRev = Math.max(
    1,
    ...(report?.dailySeries.map((d) => d.revenue) ?? [1]),
  );

  return (
    <div className="space-y-5">
      {/* Header + Period Filter + Export */}
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">รายงานยอดขายและสถิติร้าน</h2>
          <p className="mt-1 text-base text-slate-600">
            ดูรายรับ บริการยอดนิยม ช่วงเวลาลูกค้าหนาแน่น และดาวน์โหลดไฟล์ Excel (.csv)
          </p>
        </div>

        <button
          type="button"
          disabled={loading || bookings.length === 0}
          onClick={handleExportCsv}
          className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-base font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
        >
          <Download className="h-5 w-5" />
          <span>ดาวน์โหลด Excel (.csv)</span>
        </button>
      </div>

      {/* Period Buttons */}
      <div className="flex flex-wrap gap-2">
        {PERIOD_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setPeriod(opt.id)}
            className={`min-h-[46px] rounded-xl border px-5 py-2 text-base font-bold transition-colors ${period === opt.id
              ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
              : 'border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50'
              }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-base font-semibold text-rose-800">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading || !report ? (
        <div className="flex items-center justify-center rounded-3xl border border-slate-200 bg-white py-16 text-base text-slate-600">
          <Loader2 className="mr-2 h-6 w-6 animate-spin text-[#1D4ED8]" />
          กำลังคำนวณรายงานยอดขาย...
        </div>
      ) : (
        <>
          {/* 5 Big KPI Cards including Net Profit */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-semibold text-slate-500">รายรับรวม</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700 sm:text-3xl tabular-nums">
                ฿{formatCurrency(report.totalRevenue)}
              </p>
              <p className="mt-1 text-xs text-slate-400 tabular-nums">
                {report.totalBookings} คิว
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-semibold text-slate-500">รายจ่ายรวม</p>
              <p className="mt-1 text-2xl font-bold text-rose-600 sm:text-3xl tabular-nums">
                ฿{formatCurrency(totalExpenses)}
              </p>
              <p className="mt-1 text-xs text-slate-400 tabular-nums">
                {expenses.length} รายการ
              </p>
            </div>

            <div className="rounded-2xl border border-blue-200 bg-[#EFF6FF] p-5">
              <p className="flex items-center gap-1 text-sm font-semibold text-[#1E3A8A]">
                <Wallet className="h-4 w-4 text-[#1D4ED8]" />
                กำไรสุทธิ
              </p>
              <p
                className={`mt-1 text-2xl font-bold sm:text-3xl tabular-nums ${netProfit >= 0 ? 'text-[#1D4ED8]' : 'text-rose-700'
                  }`}
              >
                {netProfit < 0 ? '-' : ''}฿{formatCurrency(Math.abs(netProfit))}
              </p>
              <p className="mt-1 text-xs text-slate-500">รายรับ - รายจ่าย</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-semibold text-slate-500">ทำเสร็จแล้ว</p>
              <p className="mt-1 text-2xl font-bold text-[#0F172A] sm:text-3xl tabular-nums">
                {report.completedCount}{' '}
                <span className="text-sm font-medium text-slate-500">คัน</span>
              </p>
              <p className="mt-1 text-xs text-slate-400 tabular-nums">
                กำลังคิว {report.activeCount} • ยกเลิก {report.cancelledCount}
              </p>
            </div>

            <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-5 sm:col-span-1">
              <p className="flex items-center gap-1 text-sm font-semibold text-slate-500">
                <Users className="h-4 w-4 text-slate-400" />
                เฉลี่ย / ลูกค้าซ้ำ
              </p>
              <p className="mt-1 text-2xl font-bold text-[#0F172A] sm:text-3xl tabular-nums">
                ฿{formatCurrency(report.avgTicket)}
              </p>
              <p className="mt-1 text-xs text-slate-400 tabular-nums">
                ลูกค้าใช้ซ้ำ {report.repeatCustomers} คน
              </p>
            </div>
          </div>

          {/* Daily Revenue Bar Chart */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
            <h3 className="flex items-center gap-2 text-lg font-bold text-[#0F172A]">
              <BarChart3 className="h-5 w-5 text-[#1D4ED8]" />
              ยอดรายรับรายวัน
            </h3>

            {report.dailySeries.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">ยังไม่มีข้อมูลการจองในช่วงเวลานี้</p>
            ) : (
              <div className="mt-5 space-y-3">
                {report.dailySeries.map((day) => {
                  const pct = Math.max(4, Math.round((day.revenue / maxDailyRev) * 100));
                  return (
                    <div key={day.date} className="flex items-center gap-3">
                      <span className="w-16 shrink-0 text-sm font-semibold text-slate-600 tabular-nums">
                        {day.label}
                      </span>
                      <div className="h-8 flex-1 overflow-hidden rounded-xl bg-slate-100">
                        <div
                          className="flex h-full items-center rounded-xl bg-[#1D4ED8] px-2.5 text-xs font-bold text-white tabular-nums"
                          style={{ width: `${pct}%` }}
                        >
                          {day.count} คัน
                        </div>
                      </div>
                      <span className="w-24 shrink-0 text-right text-sm font-bold text-[#0F172A] tabular-nums">
                        ฿{formatCurrency(day.revenue)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Top Services & Peak Hours */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
              <h3 className="flex items-center gap-2 text-lg font-bold text-[#0F172A]">
                <TrendingUp className="h-5 w-5 text-[#1D4ED8]" />
                บริการยอดนิยม
              </h3>
              {report.topServices.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">ยังไม่มีข้อมูล</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {report.topServices.map((svc, idx) => (
                    <div
                      key={svc.name}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-[#F8FAFC] px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-base font-bold text-[#0F172A]">
                          {idx + 1}. {svc.name}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">{svc.count} ครั้ง</p>
                      </div>
                      <span className="shrink-0 text-base font-bold text-[#1D4ED8] tabular-nums">
                        ฿{formatCurrency(svc.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
              <h3 className="flex items-center gap-2 text-lg font-bold text-[#0F172A]">
                <Clock className="h-5 w-5 text-[#1D4ED8]" />
                ช่วงเวลาที่ลูกค้าจองเยอะที่สุด
              </h3>
              {report.peakSlots.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">ยังไม่มีข้อมูล</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {report.peakSlots.map((slot) => (
                    <div
                      key={slot.slot}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-[#F8FAFC] px-4 py-3"
                    >
                      <span className="text-base font-bold text-[#0F172A] tabular-nums">
                        รอบ {slot.slot} น.
                      </span>
                      <span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-bold text-[#1D4ED8] tabular-nums">
                        {slot.count} คิว
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Daily Expenses & Net Profit Section */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
            <h3 className="flex items-center gap-2 text-lg font-bold text-[#0F172A]">
              <Receipt className="h-5 w-5 text-[#1D4ED8]" />
              บันทึกรายจ่ายร้าน (ค่าน้ำยา / ค่าไฟ / ค่าแรง)
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              บันทึกต้นทุนเพื่อคำนวณกำไรสุทธิของร้านในแต่ละช่วงเวลา
            </p>

            <form
              onSubmit={handleAddExpense}
              className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 sm:grid-cols-12"
            >
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-bold text-slate-600">วันที่</label>
                <input
                  type="date"
                  required
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#0F172A]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-bold text-slate-600">หมวดหมู่</label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#0F172A]"
                >
                  {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {EXPENSE_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="mb-1 block text-xs font-bold text-slate-600">รายการรายจ่าย</label>
                <input
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="เช่น ซื้อโฟมล้างรถ 20 ลิตร"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-600">จำนวน (บาท)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="500"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-[#0F172A] tabular-nums"
                />
              </div>
              <div className="sm:col-span-12">
                <button
                  type="submit"
                  disabled={savingExp}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingExp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  <span>บันทึกรายจ่าย</span>
                </button>
              </div>
            </form>

            {expenses.length > 0 && (
              <div className="mt-4 space-y-2">
                {expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-[#F8FAFC] px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#0F172A]">{exp.title}</p>
                      <p className="text-xs text-slate-500">
                        {formatThaiDate(exp.expense_date, 'short')} •{' '}
                        {EXPENSE_CATEGORY_LABELS[exp.category]}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-base font-bold text-rose-600 tabular-nums">
                        -฿{formatCurrency(exp.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteExpense(exp.id)}
                        aria-label="ลบรายจ่าย"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Per-staff performance & commission */}
          {report.staffStats && report.staffStats.length > 0 && (
            <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#0F172A]">สรุปผลงานและค่าคอมฯ รายช่าง</h3>
                  <p className="text-xs text-slate-500">
                    คำนวณจากคิวที่มีการระบุช่างผู้ดูแลในช่วงเวลาที่เลือก
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {report.staffStats.map((st) => {
                  const profile = staffList.find((s) => s.name === st.name);
                  const rate = profile?.commission_rate ?? 0;
                  const estCommission = Math.round((st.revenue * rate) / 100);
                  return (
                    <div
                      key={st.name}
                      className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-base font-bold text-[#0F172A]">{st.name}</p>
                        <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-[#1D4ED8]">
                          {st.count} คิว
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-slate-600">
                        ยอดรวมงาน:{' '}
                        <strong className="text-[#0F172A] tabular-nums">
                          ฿{formatCurrency(st.revenue)}
                        </strong>
                      </p>
                      {rate > 0 && (
                        <p className="mt-0.5 text-xs font-semibold text-emerald-700 tabular-nums">
                          ค่าคอมฯ ({rate}%): ฿{formatCurrency(estCommission)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
      {/* Daily Cash Drawer Closing Panel */}
      <DailyClosingPanel />
    </div>
  );
}
