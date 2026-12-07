'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CalendarCheck2,
  Download,
  Loader2,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { listAuditLogs } from '@/lib/audit-store';
import { formatCurrency } from '@/lib/date-utils';
import type { AuditLogCategory, AuditLogEntry } from '@/types/booking';

type CategoryFilter = 'all' | AuditLogCategory;

const CATEGORY_META: Record<
  AuditLogCategory,
  { label: string; badgeClass: string; icon: typeof ShieldAlert }
> = {
  payment: {
    label: 'การเงิน / สลิป',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    icon: Banknote,
  },
  booking: {
    label: 'คิว / สถานะ',
    badgeClass: 'border-blue-200 bg-blue-50 text-[#1D4ED8]',
    icon: CalendarCheck2,
  },
  member: {
    label: 'สมาชิก',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
    icon: Users,
  },
  security: {
    label: 'ความปลอดภัย / รหัสผ่าน',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
    icon: ShieldAlert,
  },
  service: {
    label: 'บริการ / ราคา',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    icon: Sparkles,
  },
  settings: {
    label: 'ตั้งค่าร้าน',
    badgeClass: 'border-slate-300 bg-slate-100 text-slate-800',
    icon: Settings,
  },
};

function formatDateTimeThai(iso: string): string {
  try {
    return new Date(iso).toLocaleString('th-TH', {
      timeZone: 'Asia/Bangkok',
      day: '2-digit',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}

export function AuditLogManager() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listAuditLogs(250);
      setLogs(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      const hay = `${item.summary} ${item.actor} ${item.target_ref} ${item.action}`.toLowerCase();
      return hay.includes(q);
    });
  }, [logs, categoryFilter, searchQuery]);

  const handleExportCsv = () => {
    const headers = ['วันเวลา', 'หมวดหมู่', 'การกระทำ', 'ผู้ทำรายการ', 'รหัสอ้างอิง', 'ยอดเงิน (บาท)', 'รายละเอียด'];
    const rows = filtered.map((item) => [
      formatDateTimeThai(item.created_at),
      CATEGORY_META[item.category]?.label ?? item.category,
      item.action,
      item.actor,
      item.target_ref,
      item.amount !== null ? String(item.amount) : '',
      item.summary,
    ]);
    const csvBody = [headers, ...rows]
      .map((cols) => cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `carcare-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0F172A] text-white">
            <ShieldAlert className="h-6 w-6 text-blue-300" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              ประวัติ Log กันโกง (Audit Trail — แก้ไข/ลบไม่ได้)
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              บันทึกทุกการรับเงิน ตรวจสลิป เปลี่ยนสถานะคิว แก้ราคาบริการ และรีเซ็ตรหัสผ่านสมาชิกพร้อมเวลาละเอียด
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl bg-[#0F172A] px-4 py-2 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void loadLogs()}
            className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 py-2 text-sm font-bold text-[#0F172A] hover:bg-slate-100"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>รีเฟรช</span>
          </button>
        </div>
      </div>

      {/* Search & Category Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหารหัสคิว, ชื่อลูกค้า, เบอร์โทร หรือรายการที่แก้ไข..."
            className="min-h-[50px] w-full rounded-2xl border border-slate-200 bg-white pl-12 pr-12 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `ทั้งหมด (${logs.length})` },
              { id: 'payment', label: 'การเงิน / สลิป' },
              { id: 'booking', label: 'คิว / สถานะ' },
              { id: 'member', label: 'สมาชิก' },
              { id: 'security', label: 'รีเซ็ตรหัสผ่าน' },
              { id: 'service', label: 'บริการ / ราคา' },
              { id: 'settings', label: 'ตั้งค่าร้าน' },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setCategoryFilter(pill.id)}
              className={`min-h-[42px] rounded-xl border px-3.5 py-1.5 text-sm font-bold transition-colors ${
                categoryFilter === pill.id
                  ? 'border-[#0F172A] bg-[#0F172A] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Log Timeline */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-14 text-base text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D4ED8]" />
          กำลังโหลดประวัติ Log...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-lg font-bold text-[#0F172A]">ยังไม่มีประวัติ Log ในหมวดที่เลือก</p>
          <p className="mt-1 text-sm text-slate-500">
            ทุกครั้งที่มีการจองคิว ยืนยันรับเงิน แก้ราคา หรือรีเซ็ตรหัสผ่าน ระบบจะบันทึกไว้อัตโนมัติ
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => {
            const meta = CATEGORY_META[item.category] ?? CATEGORY_META.booking;
            const Icon = meta.icon;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${meta.badgeClass}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {item.target_ref && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 tabular-nums">
                          {item.target_ref}
                        </span>
                      )}
                      <span className="text-xs font-medium text-slate-400 tabular-nums">
                        {formatDateTimeThai(item.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 text-base font-bold text-[#0F172A]">{item.summary}</p>
                    <p className="text-xs text-slate-500">ผู้ทำรายการ: {item.actor}</p>
                  </div>
                </div>

                {item.amount !== null && (
                  <div className="shrink-0 text-left sm:text-right">
                    <span className="inline-block rounded-xl bg-[#EFF6FF] px-3 py-1 text-base font-bold text-[#1D4ED8] tabular-nums">
                      ฿{formatCurrency(item.amount)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
