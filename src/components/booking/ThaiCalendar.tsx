'use client';

import { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import {
  THAI_MONTHS_LONG,
  THAI_MONTHS_SHORT,
  THAI_WEEKDAYS_FULL,
  THAI_WEEKDAYS_SHORT,
  addDays,
  getTodayBangkok,
  getWeekdayIndex,
  parseDateParts,
} from '@/lib/date-utils';
import type { ClosedDate } from '@/types/booking';

interface ThaiCalendarProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  closedDates: ClosedDate[];
  closedWeekdays?: number[];
  allowPastDates?: boolean;
}

export function ThaiCalendar({
  selectedDate,
  onSelectDate,
  closedDates,
  closedWeekdays = [],
  allowPastDates = false,
}: ThaiCalendarProps) {
  const today = useMemo(() => getTodayBangkok(), []);
  const initialParts = useMemo(() => parseDateParts(selectedDate || today), [selectedDate, today]);
  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);
  const [showFullMonth, setShowFullMonth] = useState(false);

  const closedMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of closedDates) {
      map.set(item.closed_date, item.reason);
    }
    return map;
  }, [closedDates]);

  // Quick 7-day horizontal strip starting from today
  const quickDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const dateStr = addDays(today, i);
      const { day, month } = parseDateParts(dateStr);
      const weekdayIdx = getWeekdayIndex(dateStr);
      const weekday = THAI_WEEKDAYS_SHORT[weekdayIdx];
      const isSpecificClosed = closedMap.has(dateStr);
      const isWeeklyClosed = closedWeekdays.includes(weekdayIdx);
      return {
        dateStr,
        day,
        monthShort: THAI_MONTHS_SHORT[month - 1],
        weekday: i === 0 ? 'วันนี้' : i === 1 ? 'พรุ่งนี้' : weekday,
        isClosed: isSpecificClosed || isWeeklyClosed,
        closedReason:
          closedMap.get(dateStr) ??
          (isWeeklyClosed ? `หยุดทุกวัน${THAI_WEEKDAYS_FULL[weekdayIdx]}` : undefined),
      };
    });
  }, [today, closedMap, closedWeekdays]);

  const monthDays = useMemo(() => {
    const firstDateStr = `${viewYear}-${String(viewMonth).padStart(2, '0')}-01`;
    const firstWeekday = getWeekdayIndex(firstDateStr);
    const totalDays = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();

    const cells: Array<{
      dateStr: string | null;
      day: number | null;
      isPast: boolean;
      isClosed: boolean;
    }> = [];

    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ dateStr: null, day: null, isPast: true, isClosed: false });
    }
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const weekdayIdx = getWeekdayIndex(dateStr);
      cells.push({
        dateStr,
        day: d,
        isPast: !allowPastDates && dateStr < today,
        isClosed: closedMap.has(dateStr) || closedWeekdays.includes(weekdayIdx),
      });
    }
    return cells;
  }, [viewYear, viewMonth, today, closedMap, closedWeekdays, allowPastDates]);

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const todayParts = parseDateParts(today);
  const canGoPrev =
    allowPastDates ||
    viewYear > todayParts.year ||
    (viewYear === todayParts.year && viewMonth > todayParts.month);

  return (
    <div className="space-y-3">
      {/* 7-day quick thumb selector */}
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {quickDays.map((item) => {
          const isSelected = selectedDate === item.dateStr;
          return (
            <button
              key={item.dateStr}
              type="button"
              onClick={() => onSelectDate(item.dateStr)}
              className={`relative flex min-h-[78px] flex-col items-center justify-center rounded-2xl border px-2 py-2.5 text-center transition-colors ${
                isSelected
                  ? 'border-[#111111] bg-[#111111] text-white'
                  : item.isClosed
                    ? 'border-rose-200 bg-rose-50/50 text-rose-700 hover:border-rose-300'
                    : 'border-neutral-200 bg-white text-[#111111] hover:border-neutral-400 hover:bg-neutral-50'
              }`}
            >
              <span className={`text-[11px] font-medium ${isSelected ? 'text-neutral-300' : 'text-neutral-500'}`}>{item.weekday}</span>
              <span className="mt-0.5 text-xl font-bold tabular-nums leading-none">
                {item.day}
              </span>
              <span className="mt-1 text-[11px] font-medium opacity-80">{item.monthShort}</span>
              {item.isClosed && (
                <span className="mt-1 rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                  หยุด
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Toggle full monthly calendar */}
      <button
        type="button"
        onClick={() => setShowFullMonth((prev) => !prev)}
        className="inline-flex min-h-[44px] w-full items-center justify-between rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
      >
        <span className="inline-flex items-center gap-2">
          <CalendarIcon className="h-4 w-4 text-[#EA580C]" />
          <span>เลือกวันอื่นจากปฏิทินทั้งเดือน</span>
        </span>
        {showFullMonth ? (
          <ChevronUp className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        )}
      </button>

      {showFullMonth && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              disabled={!canGoPrev}
              onClick={goPrevMonth}
              aria-label="เดือนก่อนหน้า"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="text-base font-semibold text-[#0F172A]">
              {THAI_MONTHS_LONG[viewMonth - 1]} {viewYear + 543}
            </div>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="เดือนถัดไป"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500">
            {THAI_WEEKDAYS_SHORT.map((dayName) => (
              <div key={dayName} className="py-1.5">
                {dayName}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {monthDays.map((cell, idx) => {
              if (!cell.dateStr || cell.day === null) {
                return <div key={`empty-${idx}`} className="h-11" />;
              }

              const isSelected = selectedDate === cell.dateStr;
              const isToday = cell.dateStr === today;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  disabled={cell.isPast}
                  onClick={() => onSelectDate(cell.dateStr!)}
                  className={`relative flex h-11 flex-col items-center justify-center rounded-xl text-sm font-semibold tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-[#111111] text-white'
                      : cell.isPast
                        ? 'cursor-not-allowed text-neutral-300'
                        : cell.isClosed
                          ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                          : isToday
                            ? 'border border-[#EA580C]/50 bg-[#FFF7ED] text-[#EA580C] hover:bg-orange-100'
                            : 'text-[#111111] hover:bg-neutral-100'
                  }`}
                >
                  <span>{cell.day}</span>
                  {cell.isClosed && !cell.isPast && (
                    <span
                      className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                        isSelected ? 'bg-white' : 'bg-rose-500'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
