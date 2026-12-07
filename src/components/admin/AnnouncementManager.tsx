'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Loader2,
  Megaphone,
  Save,
} from 'lucide-react';
import type { AnnouncementTheme, StoreAnnouncement } from '@/types/booking';
import { AnnouncementBanner } from '../AnnouncementBanner';

const PRESET_MESSAGES = [
  'วันนี้คิวเต็มแล้วครับ กรุณาจองวันถัดไป',
  'โปรโมชั่นพิเศษ! ล้างสี-ดูดฝุ่น แถมเคลือบเงาสีรถ',
  'ร้านหยุดให้บริการชั่วคราว ขออภัยในความไม่สะดวก',
];

const THEME_OPTIONS: Array<{
  id: AnnouncementTheme;
  title: string;
  subtitle: string;
  activeClass: string;
  dotClass: string;
}> = [
  {
    id: 'blue',
    title: 'สีน้ำเงิน • ข้อมูลทั่วไป',
    subtitle: 'แจ้งข่าวสาร เวลาเปิด-ปิด หรือข้อความทั่วไป',
    activeClass: 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1E3A8A] ring-1 ring-[#1D4ED8]',
    dotClass: 'bg-[#1D4ED8]',
  },
  {
    id: 'orange',
    title: 'สีส้ม • แจ้งเตือน / โปรโมชั่น',
    subtitle: 'แจ้งโปรโมชั่นพิเศษ หรือเตือนเรื่องคิวแน่น',
    activeClass: 'border-amber-500 bg-amber-50 text-amber-950 ring-1 ring-amber-500',
    dotClass: 'bg-amber-600',
  },
  {
    id: 'red',
    title: 'สีแดง • แจ้งปิดร้าน / คิวเต็ม',
    subtitle: 'แจ้งหยุดฉุกเฉิน หรือวันนี้ปิดรับคิวแล้ว',
    activeClass: 'border-rose-500 bg-rose-50 text-rose-950 ring-1 ring-rose-500',
    dotClass: 'bg-rose-600',
  },
];

interface AnnouncementManagerProps {
  onUnauthorized: () => void;
}

export function AnnouncementManager({ onUnauthorized }: AnnouncementManagerProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [message, setMessage] = useState('');
  const [isActive, setIsActive] = useState(false);
  const [theme, setTheme] = useState<AnnouncementTheme>('blue');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAnnouncement = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/announcement', { cache: 'no-store' });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'โหลดประกาศไม่สำเร็จ');
      const ann = data.announcement as StoreAnnouncement;
      setMessage(ann.message ?? '');
      setIsActive(Boolean(ann.is_active));
      setTheme(ann.theme ?? 'blue');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดประกาศไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    void loadAnnouncement();
  }, [loadAnnouncement]);

  const handleSave = async (nextActiveOverride?: boolean) => {
    const activeToSave = nextActiveOverride ?? isActive;
    setSaving(true);
    setNotice(null);
    setError(null);

    try {
      const res = await fetch('/api/admin/announcement', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          is_active: activeToSave,
          theme,
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'บันทึกประกาศไม่สำเร็จ');

      const saved = data.announcement as StoreAnnouncement;
      setMessage(saved.message);
      setIsActive(saved.is_active);
      setTheme(saved.theme);
      setNotice(
        saved.is_active
          ? 'บันทึกและเปิดแสดงประกาศบนหน้าแรกเรียบร้อยแล้ว'
          : 'บันทึกและปิดการแสดงประกาศเรียบร้อยแล้ว',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกประกาศไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-3xl border border-slate-200 bg-white py-16 text-base text-slate-600">
        <Loader2 className="mr-2 h-6 w-6 animate-spin text-[#1D4ED8]" />
        กำลังโหลดการตั้งค่าประกาศหน้าร้าน...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {notice && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-base font-semibold text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-base font-semibold text-rose-800">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-[#1D4ED8]">
              <Megaphone className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#0F172A]">จัดการประกาศหน้าร้าน</h2>
              <p className="mt-1 text-base text-slate-600">
                ข้อความจะแสดงเด่นชัดด้านบนสุดของหน้าจองคิวลูกค้าทันทีเมื่อเปิดใช้งาน
              </p>
            </div>
          </div>

          {/* Big ON/OFF Switch */}
          <button
            type="button"
            role="switch"
            aria-checked={isActive}
            onClick={() => {
              const next = !isActive;
              setIsActive(next);
            }}
            className={`inline-flex min-h-[54px] shrink-0 items-center gap-3 rounded-2xl border px-5 py-2.5 text-base font-bold transition-colors ${
              isActive
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-300 bg-slate-100 text-slate-700'
            }`}
          >
            <span
              className={`inline-flex h-7 w-12 items-center rounded-full p-1 transition-colors ${
                isActive ? 'bg-white/25 justify-end' : 'bg-slate-300 justify-start'
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
            </span>
            <span>{isActive ? 'กำลังเปิดแสดงประกาศ' : 'ปิดการแสดงประกาศ'}</span>
          </button>
        </div>

        {/* Message Input */}
        <div className="mt-6">
          <label
            htmlFor="announcementMessage"
            className="mb-2 block text-base font-bold text-[#0F172A]"
          >
            ข้อความประกาศ
          </label>
          <textarea
            id="announcementMessage"
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="พิมพ์ข้อความประกาศที่ต้องการแจ้งลูกค้า เช่น วันนี้คิวเต็มแล้วครับ หรือ โปรโมชั่นพิเศษ..."
            className="w-full rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 text-lg text-[#0F172A] outline-none transition-colors focus:border-[#1D4ED8] focus:bg-white"
          />

          <div className="mt-3">
            <p className="mb-2 text-sm font-semibold text-slate-500">
              กดเลือกข้อความด่วน (แก้ไขต่อได้):
            </p>
            <div className="flex flex-wrap gap-2">
              {PRESET_MESSAGES.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setMessage(preset)}
                  className="min-h-[42px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-left text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Theme Picker */}
        <div className="mt-6">
          <p className="mb-2.5 text-base font-bold text-[#0F172A]">เลือกสีแถบประกาศ</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {THEME_OPTIONS.map((opt) => {
              const selected = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTheme(opt.id)}
                  className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
                    selected
                      ? opt.activeClass
                      : 'border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className={`h-3.5 w-3.5 rounded-full ${opt.dotClass}`} />
                    <span className="text-base font-bold">{opt.title}</span>
                  </div>
                  <span className="mt-1 text-xs opacity-80">{opt.subtitle}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Preview */}
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4">
          <p className="mb-2.5 text-sm font-bold text-slate-500">
            ตัวอย่างหน้าตาประกาศบนหน้าแรกของลูกค้า:
          </p>
          <AnnouncementBanner
            forcePreview
            announcement={{
              id: 1,
              message,
              is_active: true,
              theme,
            }}
          />
          {!isActive && (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              ขณะนี้สวิตช์ปิดอยู่ — หากต้องการให้ลูกค้าเห็น ให้กดเปิดสวิตช์ด้านบนหรือกดปุ่ม &quot;บันทึกและเปิดแสดงผล&quot;
            </p>
          )}
        </div>

        {/* Big Save Actions */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-lg font-bold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
            <span>บันทึกประกาศหน้าร้าน</span>
          </button>

          {isActive ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(false)}
              className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-6 py-3 text-lg font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
            >
              <Ban className="h-5 w-5" />
              <span>ซ่อนประกาศทันที</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(true)}
              className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border border-emerald-600 bg-emerald-600 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-5 w-5" />
              <span>บันทึกและเปิดแสดงทันที</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
