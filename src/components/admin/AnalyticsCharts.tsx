'use client';

import { motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  CarFront,
  Clock,
  CreditCard,
  PieChart,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatCurrency } from '@/lib/date-utils';
import {
  CAR_TYPE_LABELS,
  type AnalyticsReport,
  type Booking,
  type CarType,
  type ShopExpense,
} from '@/types/booking';

interface AnalyticsChartsProps {
  report: AnalyticsReport;
  bookings: Booking[];
  expenses: ShopExpense[];
}

interface DonutSlice {
  id: string;
  label: string;
  value: number;
  subValue?: string;
  color: string;
}

const CAR_TYPE_COLORS: Record<CarType, string> = {
  motorcycle: '#F59E0B',
  eco: '#3B82F6',
  sedan: '#1D4ED8',
  suv: '#10B981',
  pickup_van: '#8B5CF6',
};

function InteractiveDonutChart({
  slices,
  centerLabel,
  centerValue,
  formatVal,
}: {
  slices: DonutSlice[];
  centerLabel: string;
  centerValue: string;
  formatVal?: (val: number) => string;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const total = slices.reduce((s, d) => s + d.value, 0);

  if (total <= 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] text-sm text-slate-400">
        ยังไม่มีข้อมูลในช่วงเวลานี้
      </div>
    );
  }

  const radius = 56;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;
  const computed = slices
    .filter((s) => s.value > 0)
    .map((s) => {
      const ratio = s.value / total;
      const dashLength = ratio * circumference;
      const dashOffset = -cumulative * circumference;
      cumulative += ratio;
      return {
        ...s,
        pct: Math.round(ratio * 100),
        dashLength,
        dashOffset,
      };
    });

  const activeSlice = computed.find((s) => s.id === activeId) ?? null;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative flex h-44 w-44 shrink-0 items-center justify-center">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90 overflow-visible">
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="#F1F5F9"
            strokeWidth={strokeWidth}
          />
          {computed.map((slice) => {
            const isHovered = activeId === slice.id;
            return (
              <motion.circle
                key={slice.id}
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={isHovered ? strokeWidth + 5 : strokeWidth}
                strokeDasharray={`${Math.max(1, slice.dashLength - 2)} ${circumference}`}
                strokeDashoffset={slice.dashOffset}
                strokeLinecap="butt"
                initial={{ opacity: 0 }}
                animate={{ opacity: activeId && !isHovered ? 0.45 : 1 }}
                transition={{ duration: 0.2 }}
                className="cursor-pointer transition-all"
                onMouseEnter={() => setActiveId(slice.id)}
                onMouseLeave={() => setActiveId(null)}
                onClick={() => setActiveId((prev) => (prev === slice.id ? null : slice.id))}
              />
            );
          })}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <span className="truncate text-[11px] font-semibold text-slate-500">
            {activeSlice ? activeSlice.label : centerLabel}
          </span>
          <span className="mt-0.5 text-lg font-extrabold text-[#0F172A] tabular-nums">
            {activeSlice
              ? formatVal
                ? formatVal(activeSlice.value)
                : `${activeSlice.pct}%`
              : centerValue}
          </span>
          {activeSlice && (
            <span className="text-[11px] font-bold text-[#1D4ED8] tabular-nums">
              {activeSlice.pct}%
            </span>
          )}
        </div>
      </div>

      <div className="w-full flex-1 space-y-2">
        {computed.map((slice) => {
          const isHovered = activeId === slice.id;
          return (
            <button
              key={slice.id}
              type="button"
              onMouseEnter={() => setActiveId(slice.id)}
              onMouseLeave={() => setActiveId(null)}
              onClick={() => setActiveId((prev) => (prev === slice.id ? null : slice.id))}
              className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                isHovered
                  ? 'border-blue-300 bg-[#EFF6FF]'
                  : 'border-slate-100 bg-[#F8FAFC] hover:bg-slate-100/70'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="truncate text-xs font-bold text-[#0F172A]">{slice.label}</span>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <span className="text-xs font-extrabold text-[#0F172A]">
                  {formatVal ? formatVal(slice.value) : slice.value}
                </span>
                <span className="ml-1.5 text-[11px] font-bold text-slate-500">({slice.pct}%)</span>
                {slice.subValue && (
                  <p className="text-[10px] font-medium text-slate-400">{slice.subValue}</p>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AnalyticsCharts({ report, bookings, expenses }: AnalyticsChartsProps) {
  const [trendMode, setTrendMode] = useState<'bar' | 'line'>('bar');
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);

  const validBookings = useMemo(
    () => bookings.filter((b) => b.status !== 'cancelled'),
    [bookings],
  );

  // Merge daily revenue with daily expenses
  const mergedDaily = useMemo(() => {
    const expByDate = new Map<string, number>();
    for (const e of expenses) {
      expByDate.set(e.expense_date, (expByDate.get(e.expense_date) ?? 0) + Number(e.amount ?? 0));
    }

    const revDates = new Set(report.dailySeries.map((d) => d.date));
    const list = report.dailySeries.map((d) => {
      const exp = expByDate.get(d.date) ?? 0;
      return {
        date: d.date,
        label: d.label,
        revenue: d.revenue,
        expense: exp,
        profit: d.revenue - exp,
        count: d.count,
      };
    });

    // Include expense-only days if any
    for (const [date, exp] of expByDate.entries()) {
      if (!revDates.has(date)) {
        const parts = date.split('-');
        const label = parts.length === 3 ? `${Number(parts[2])}/${Number(parts[1])}` : date;
        list.push({ date, label, revenue: 0, expense: exp, profit: -exp, count: 0 });
      }
    }

    return list.sort((a, b) => a.date.localeCompare(b.date)).slice(-14);
  }, [report.dailySeries, expenses]);

  const maxTrendVal = useMemo(() => {
    const raw = Math.max(
      1,
      ...mergedDaily.map((d) => Math.max(d.revenue, d.expense)),
    );
    // Round up nicely for Y-axis gridlines
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    return Math.ceil(raw / mag) * mag;
  }, [mergedDaily]);

  const activeDay =
    selectedDayIdx !== null && mergedDaily[selectedDayIdx]
      ? mergedDaily[selectedDayIdx]
      : mergedDaily[mergedDaily.length - 1] ?? null;

  // Vehicle Type Breakdown
  const carTypeSlices = useMemo<DonutSlice[]>(() => {
    const counts = new Map<CarType, { count: number; revenue: number }>();
    for (const b of validBookings) {
      const cur = counts.get(b.car_type) ?? { count: 0, revenue: 0 };
      cur.count += 1;
      cur.revenue += Number(b.total_price ?? 0);
      counts.set(b.car_type, cur);
    }
    return Array.from(counts.entries())
      .map(([ct, info]) => ({
        id: ct,
        label: CAR_TYPE_LABELS[ct] ?? ct,
        value: info.count,
        subValue: `฿${formatCurrency(info.revenue)}`,
        color: CAR_TYPE_COLORS[ct] ?? '#64748B',
      }))
      .sort((a, b) => b.value - a.value);
  }, [validBookings]);

  // Payment Method Breakdown (Revenue)
  const paymentSlices = useMemo<DonutSlice[]>(() => {
    let cashRev = 0;
    let cashCnt = 0;
    let ppRev = 0;
    let ppCnt = 0;
    let passCnt = 0;
    for (const b of validBookings) {
      if (b.promo_code === 'WASH-PASS') {
        passCnt += 1;
      } else if (b.payment_method === 'promptpay') {
        ppRev += Number(b.total_price ?? 0);
        ppCnt += 1;
      } else {
        cashRev += Number(b.total_price ?? 0);
        cashCnt += 1;
      }
    }
    const list: DonutSlice[] = [
      {
        id: 'cash',
        label: 'เงินสดหน้าร้าน',
        value: cashRev,
        subValue: `${cashCnt} คิว`,
        color: '#10B981',
      },
      {
        id: 'promptpay',
        label: 'สแกน PromptPay',
        value: ppRev,
        subValue: `${ppCnt} คิว`,
        color: '#1D4ED8',
      },
    ];
    if (passCnt > 0) {
      list.push({
        id: 'pass',
        label: 'แพ็กเกจเหมา (Wash Pass)',
        value: passCnt,
        subValue: `${passCnt} คิว (฿0)`,
        color: '#F59E0B',
      });
    }
    return list;
  }, [validBookings]);

  // Booking Source Ratio (Online vs Walk-in)
  const sourceStats = useMemo(() => {
    const walkin = validBookings.filter((b) => b.booking_source === 'walkin').length;
    const online = validBookings.length - walkin;
    const total = Math.max(1, validBookings.length);
    return {
      online,
      walkin,
      onlinePct: Math.round((online / total) * 100),
      walkinPct: Math.round((walkin / total) * 100),
    };
  }, [validBookings]);

  // Peak Hours Vertical Chart (sorted chronologically by slot time)
  const hourlySeries = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of validBookings) {
      if (!b.time_slot) continue;
      map.set(b.time_slot, (map.get(b.time_slot) ?? 0) + 1);
    }
    const list = Array.from(map.entries())
      .map(([slot, count]) => ({ slot, count }))
      .sort((a, b) => a.slot.localeCompare(b.slot));
    const maxCount = Math.max(1, ...list.map((x) => x.count));
    return { list, maxCount };
  }, [validBookings]);

  // SVG Line Chart geometry
  const svgW = 640;
  const svgH = 220;
  const padL = 48;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const getX = (idx: number) => {
    if (mergedDaily.length <= 1) return padL + plotW / 2;
    return padL + (idx / (mergedDaily.length - 1)) * plotW;
  };
  const getY = (val: number) => padT + plotH - (Math.max(0, val) / maxTrendVal) * plotH;

  const revLinePoints = mergedDaily.map((d, i) => `${getX(i)},${getY(d.revenue)}`).join(' ');
  const expLinePoints = mergedDaily.map((d, i) => `${getX(i)},${getY(d.expense)}`).join(' ');
  const revAreaPath =
    mergedDaily.length > 0
      ? `M ${getX(0)},${padT + plotH} ${mergedDaily.map((d, i) => `L ${getX(i)},${getY(d.revenue)}`).join(' ')} L ${getX(mergedDaily.length - 1)},${padT + plotH} Z`
      : '';

  return (
    <div className="space-y-5">
      {/* CHART 1: Revenue vs Expense Trend (Bar / Line Switcher) */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-bold text-[#0F172A]">
              <BarChart3 className="h-5 w-5 text-[#1D4ED8]" />
              <span>กราฟรายรับ-รายจ่ายรายวัน</span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              แตะหรือชี้ที่แท่ง/จุดกราฟเพื่อดูสรุปรายรับ รายจ่าย และกำไรของวันนั้น (แสดงล่าสุดสูงสุด 14 วัน)
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1">
            <button
              type="button"
              onClick={() => setTrendMode('bar')}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
                trendMode === 'bar'
                  ? 'bg-[#1D4ED8] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>กราฟแท่ง</span>
            </button>
            <button
              type="button"
              onClick={() => setTrendMode('line')}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
                trendMode === 'line'
                  ? 'bg-[#1D4ED8] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span>กราฟเส้น</span>
            </button>
          </div>
        </div>

        {/* Active Day Readout Strip */}
        {activeDay && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-100 bg-[#EFF6FF]/60 px-4 py-2.5 text-xs">
            <span className="font-extrabold text-[#0F172A]">
              วันที่ {activeDay.label} ({activeDay.count} คิว)
            </span>
            <div className="flex flex-wrap items-center gap-3 tabular-nums">
              <span className="inline-flex items-center gap-1 font-bold text-[#1D4ED8]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1D4ED8]" />
                รายรับ ฿{formatCurrency(activeDay.revenue)}
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                รายจ่าย ฿{formatCurrency(activeDay.expense)}
              </span>
              <span
                className={`font-extrabold ${
                  activeDay.profit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                สุทธิ {activeDay.profit < 0 ? '-' : '+'}฿{formatCurrency(Math.abs(activeDay.profit))}
              </span>
            </div>
          </div>
        )}

        {mergedDaily.length === 0 ? (
          <div className="mt-4 flex h-44 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] text-sm text-slate-400">
            ยังไม่มีข้อมูลรายรับ-รายจ่ายในช่วงเวลานี้
          </div>
        ) : trendMode === 'bar' ? (
          <div className="mt-4 overflow-x-auto pb-1">
            <div className="flex min-w-[320px] items-end gap-2 sm:gap-3" style={{ height: 220 }}>
              {mergedDaily.map((day, idx) => {
                const revH = Math.max(day.revenue > 0 ? 6 : 0, Math.round((day.revenue / maxTrendVal) * 165));
                const expH = Math.max(day.expense > 0 ? 6 : 0, Math.round((day.expense / maxTrendVal) * 165));
                const isSelected = activeDay?.date === day.date;
                return (
                  <button
                    key={day.date}
                    type="button"
                    onMouseEnter={() => setSelectedDayIdx(idx)}
                    onClick={() => setSelectedDayIdx(idx)}
                    className={`group flex flex-1 flex-col items-center justify-end rounded-xl px-1 py-1.5 transition ${
                      isSelected ? 'bg-blue-50/90 ring-1 ring-blue-200' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="mb-1 text-[10px] font-bold text-[#1D4ED8] tabular-nums">
                      {day.revenue > 0 ? `฿${formatCurrency(day.revenue)}` : ''}
                    </span>
                    <div className="flex items-end gap-1" style={{ height: 165 }}>
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: revH }}
                        transition={{ duration: 0.35, ease: 'easeOut' }}
                        className="w-4 rounded-t-lg bg-gradient-to-t from-[#1D4ED8] to-[#3B82F6] sm:w-6"
                      />
                      {day.expense > 0 && (
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: expH }}
                          transition={{ duration: 0.35, ease: 'easeOut' }}
                          className="w-2.5 rounded-t-lg bg-rose-500 sm:w-3.5"
                        />
                      )}
                    </div>
                    <span className="mt-1.5 text-[11px] font-bold text-slate-600 tabular-nums">
                      {day.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mt-4 w-full overflow-x-auto">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="h-56 w-full min-w-[440px]">
              <defs>
                <linearGradient id="revAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Y-axis Gridlines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + plotH * (1 - t);
                const labelVal = Math.round(maxTrendVal * t);
                return (
                  <g key={t}>
                    <line
                      x1={padL}
                      x2={svgW - padR}
                      y1={y}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeDasharray={t === 0 ? undefined : '4 4'}
                    />
                    <text
                      x={padL - 6}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="10"
                      fill="#64748B"
                      fontWeight="600"
                    >
                      {labelVal >= 1000 ? `${(labelVal / 1000).toFixed(labelVal % 1000 === 0 ? 0 : 1)}k` : labelVal}
                    </text>
                  </g>
                );
              })}

              {/* Revenue Area + Line */}
              {revAreaPath && <path d={revAreaPath} fill="url(#revAreaGrad)" />}
              {mergedDaily.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#1D4ED8"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={revLinePoints}
                />
              )}

              {/* Expense Line */}
              {mergedDaily.length > 1 && mergedDaily.some((d) => d.expense > 0) && (
                <polyline
                  fill="none"
                  stroke="#F43F5E"
                  strokeWidth="2.2"
                  strokeDasharray="5 4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={expLinePoints}
                />
              )}

              {/* Interactive Data Points + X Labels */}
              {mergedDaily.map((d, i) => {
                const cx = getX(i);
                const cy = getY(d.revenue);
                const isSelected = activeDay?.date === d.date;
                return (
                  <g
                    key={d.date}
                    className="cursor-pointer"
                    onMouseEnter={() => setSelectedDayIdx(i)}
                    onClick={() => setSelectedDayIdx(i)}
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 6 : 4}
                      fill={isSelected ? '#1D4ED8' : '#FFFFFF'}
                      stroke="#1D4ED8"
                      strokeWidth="2.5"
                    />
                    {d.expense > 0 && (
                      <circle
                        cx={cx}
                        cy={getY(d.expense)}
                        r={isSelected ? 4.5 : 3}
                        fill="#F43F5E"
                      />
                    )}
                    <text
                      x={cx}
                      y={svgH - 10}
                      textAnchor="middle"
                      fontSize="10"
                      fill={isSelected ? '#1D4ED8' : '#64748B'}
                      fontWeight={isSelected ? '700' : '600'}
                    >
                      {d.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </section>

      {/* CHART 2 & 3: Vehicle Types Donut + Payment & Source Donut */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#0F172A] sm:text-lg">
              <CarFront className="h-5 w-5 text-[#1D4ED8]" />
              <span>สัดส่วนประเภทรถที่มาใช้บริการ</span>
            </h3>
            <PieChart className="h-4 w-4 text-slate-400" />
          </div>
          <InteractiveDonutChart
            slices={carTypeSlices}
            centerLabel="รวมทั้งหมด"
            centerValue={`${validBookings.length} คัน`}
            formatVal={(v) => `${v} คัน`}
          />
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#0F172A] sm:text-lg">
              <CreditCard className="h-5 w-5 text-emerald-600" />
              <span>สัดส่วนการชำระเงิน & ช่องทางจอง</span>
            </h3>
          </div>
          <InteractiveDonutChart
            slices={paymentSlices}
            centerLabel="ยอดรวม"
            centerValue={`฿${formatCurrency(report.totalRevenue)}`}
            formatVal={(v) => `฿${formatCurrency(v)}`}
          />

          {/* Online vs Walk-in split bar */}
          {validBookings.length > 0 && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
                <span className="text-[#1D4ED8]">
                  จองออนไลน์ {sourceStats.online} คิว ({sourceStats.onlinePct}%)
                </span>
                <span className="text-amber-700">
                  Walk-in / โทรจอง {sourceStats.walkin} คิว ({sourceStats.walkinPct}%)
                </span>
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="bg-[#1D4ED8] transition-all"
                  style={{ width: `${sourceStats.onlinePct}%` }}
                />
                <div
                  className="bg-amber-400 transition-all"
                  style={{ width: `${sourceStats.walkinPct}%` }}
                />
              </div>
            </div>
          )}
        </section>
      </div>

      {/* CHART 4: Peak Hours Vertical Column Chart */}
      {hourlySeries.list.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-[#0F172A] sm:text-lg">
                <Clock className="h-5 w-5 text-amber-500" />
                <span>กราฟความหนาแน่นตามรอบเวลา (Peak Hours)</span>
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                แท่งสีส้มคือรอบเวลาที่มีลูกค้าจองมากที่สุด เหมาะสำหรับวางแผนจัดทีมช่างครับ
              </p>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto pb-1">
            <div className="flex min-w-[300px] items-end gap-2 sm:gap-3" style={{ height: 170 }}>
              {hourlySeries.list.map((item) => {
                const barH = Math.max(12, Math.round((item.count / hourlySeries.maxCount) * 125));
                const isPeak = item.count === hourlySeries.maxCount;
                return (
                  <div key={item.slot} className="flex flex-1 flex-col items-center justify-end">
                    <span
                      className={`mb-1 text-xs font-extrabold tabular-nums ${
                        isPeak ? 'text-amber-600' : 'text-slate-600'
                      }`}
                    >
                      {item.count}
                    </span>
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: barH }}
                      transition={{ duration: 0.35, ease: 'easeOut' }}
                      className={`w-full max-w-[44px] rounded-t-xl ${
                        isPeak
                          ? 'bg-gradient-to-t from-amber-500 to-amber-400 shadow-xs'
                          : 'bg-gradient-to-t from-[#1D4ED8]/80 to-[#60A5FA]'
                      }`}
                    />
                    <span className="mt-1.5 text-[11px] font-bold text-slate-600 tabular-nums">
                      {item.slot}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
