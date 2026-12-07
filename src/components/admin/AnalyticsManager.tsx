'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Clock,
  Download,
  Loader2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { getAnalyticsReport } from '@/lib/client-store';
import { downloadBookingsCsv } from '@/lib/csv-export';
import { formatCurrency, getTodayBangkok } from '@/lib/date-utils';
import type { AnalyticsReport, Booking } from '@/types/booking';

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
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadReport = useCallback(async (selected: PresetPeriod) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await getAnalyticsReport(selected);
      setReport(res.report);
      setBookings(res.bookings);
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
            className={`min-h-[46px] rounded-xl border px-5 py-2 text-base font-bold transition-colors ${
              period === opt.id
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
          {/* 4 Big KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-semibold text-slate-500">รายรับรวม (ไม่รวมยกเลิก)</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700 sm:text-3xl tabular-nums">
                ฿{formatCurrency(report.totalRevenue)}
              </p>
              <p className="mt-1 text-xs text-slate-400 tabular-nums">
                {report.totalBookings} คิว
              </p>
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

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-semibold text-slate-500">ยอดเฉลี่ยต่อคัน</p>
              <p className="mt-1 text-2xl font-bold text-[#1D4ED8] sm:text-3xl tabular-nums">
                ฿{formatCurrency(report.avgTicket)}
              </p>
              <p className="mt-1 text-xs text-slate-400">ค่าบริการเฉลี่ย</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="flex items-center gap-1 text-sm font-semibold text-slate-500">
                <Users className="h-4 w-4 text-slate-400" />
                ลูกค้าใช้ซ้ำ
              </p>
              <p className="mt-1 text-2xl font-bold text-[#0F172A] sm:text-3xl tabular-nums">
                {report.repeatCustomers}{' '}
                <span className="text-sm font-medium text-slate-500">คน</span>
              </p>
              <p className="mt-1 text-xs text-slate-400">จองตั้งแต่ 2 ครั้งขึ้นไป</p>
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
        </>
      )}
    </div>
  );
}
