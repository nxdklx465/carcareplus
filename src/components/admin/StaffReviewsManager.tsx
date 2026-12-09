'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Star,
  Trash2,
  UserCog,
} from 'lucide-react';
import {
  deleteBookingReview,
  deleteShopStaff,
  listBookingReviews,
  listShopStaff,
  toggleReviewPublished,
  upsertShopStaff,
} from '@/lib/client-store';
import type { BookingReview, ShopStaff } from '@/types/booking';

export function StaffReviewsManager() {
  const [staff, setStaff] = useState<ShopStaff[]>([]);
  const [reviews, setReviews] = useState<BookingReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingStaff, setSavingStaff] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [role, setRole] = useState('ช่างล้าง-เคลือบสี');
  const [phone, setPhone] = useState('');
  const [commissionRate, setCommissionRate] = useState('10');
  const [authEmail, setAuthEmail] = useState('');
  const [canLogin, setCanLogin] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [staffList, reviewList] = await Promise.all([
        listShopStaff(),
        listBookingReviews({ includeHidden: true }),
      ]);
      setStaff(staffList);
      setReviews(reviewList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStaff(true);
    setNotice(null);
    setError(null);
    try {
      await upsertShopStaff({
        name,
        role,
        phone,
        commission_rate: Number(commissionRate) || 0,
        auth_email: authEmail,
        can_login: canLogin && Boolean(authEmail.trim()),
        is_active: true,
      });
      setName('');
      setPhone('');
      setAuthEmail('');
      setCanLogin(false);
      setCommissionRate('10');
      setNotice('เพิ่มรายชื่อช่างเรียบร้อยแล้ว');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เพิ่มรายชื่อช่างไม่สำเร็จ');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleDeleteStaff = async (id: string) => {
    setNotice(null);
    setError(null);
    try {
      await deleteShopStaff(id);
      setNotice('ลบรายชื่อช่างแล้ว');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ลบรายชื่อช่างไม่สำเร็จ');
    }
  };

  const handleToggleReview = async (rev: BookingReview) => {
    try {
      await toggleReviewPublished(rev.id, !rev.is_published);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปเดตสถานะรีวิวไม่สำเร็จ');
    }
  };

  const handleDeleteReview = async (id: string) => {
    try {
      await deleteBookingReview(id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ลบรีวิวไม่สำเร็จ');
    }
  };

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
      : '0.0';

  return (
    <div className="space-y-6">
      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Section 1: Staff Management */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
            <UserCog className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">จัดการรายชื่อช่าง / พนักงาน</h2>
            <p className="text-xs text-slate-500">
              ใช้สำหรับเลือกช่างผู้ดูแลในแต่ละคิว และสรุปผลงานรายช่างในหน้ารายงานยอดขาย
            </p>
          </div>
        </div>

        <form onSubmit={handleAddStaff} className="mb-5 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ชื่อช่าง เช่น ช่างบอย"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="ตำแหน่ง เช่น ช่างประดับยนต์"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="เบอร์โทร (ไม่บังคับ)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
            <div className="relative">
              <input
                type="number"
                min={0}
                max={100}
                value={commissionRate}
                onChange={(e) => setCommissionRate(e.target.value)}
                placeholder="ค่าคอม %"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 pr-14 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                % คอมฯ
              </span>
            </div>
            <button
              type="submit"
              disabled={savingStaff || !name.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {savingStaff ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              <span>เพิ่มช่าง</span>
            </button>
          </div>
          <div className="flex flex-col gap-2.5 rounded-xl border border-blue-100 bg-blue-50/50 p-3 sm:flex-row sm:items-center">
            <input
              type="email"
              value={authEmail}
              onChange={(e) => {
                setAuthEmail(e.target.value);
                if (e.target.value.trim()) setCanLogin(true);
              }}
              placeholder="อีเมล Google/ล็อกอินของพนักงาน (ไม่บังคับ — ใส่เพื่อเปิดสิทธิ์ช่วยกดคิว)"
              className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#0F172A]">
              <input
                type="checkbox"
                checked={canLogin}
                onChange={(e) => setCanLogin(e.target.checked)}
                disabled={!authEmail.trim()}
                className="h-4 w-4 accent-[#1D4ED8]"
              />
              <span>อนุญาตล็อกอินโหมดพนักงาน (ดูเฉพาะคิว & ตัดแพ็กเกจ/สต็อก)</span>
            </label>
          </div>
        </form>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#1D4ED8]" />
            กำลังโหลด...
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {staff.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
              >
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">{member.name}</p>
                  <p className="text-xs text-slate-500">
                    {member.role} • ค่าคอม {member.commission_rate}%
                  </p>
                  {member.phone && (
                    <p className="mt-0.5 text-[11px] text-slate-400">โทร {member.phone}</p>
                  )}
                  {member.can_login && member.auth_email && (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      ล็อกอินพนักงานได้ • {member.auth_email}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteStaff(member.id)}
                  className="rounded-lg border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50"
                  title="ลบรายชื่อช่าง"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 2: Customer Reviews */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Star className="h-5 w-5 fill-amber-500" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#0F172A]">รีวิวและคะแนนจากลูกค้า</h2>
              <p className="text-xs text-slate-500">
                รีวิวที่เปิดแสดงจะไปปรากฏบนหน้าแรกของเว็บไซต์โดยอัตโนมัติ
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-right">
            <p className="text-xs font-medium text-amber-700">คะแนนเฉลี่ยรวม</p>
            <p className="text-lg font-bold text-amber-900 tabular-nums">
              ★ {avgRating} / 5.0 ({reviews.length} รีวิว)
            </p>
          </div>
        </div>

        {reviews.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
            ยังไม่มีรีวิวจากลูกค้า
          </div>
        ) : (
          <div className="space-y-3">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                  rev.is_published
                    ? 'border-slate-200 bg-white'
                    : 'border-slate-200 bg-slate-50 opacity-65'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#0F172A]">{rev.customer_name}</span>
                    <span className="text-xs font-semibold text-amber-500">
                      {'★'.repeat(rev.rating)}
                      {'☆'.repeat(5 - rev.rating)}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {rev.booking_code}
                    </span>
                    {!rev.is_published && (
                      <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        ซ่อนอยู่
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {rev.service_name}
                    {rev.car_model ? ` • ${rev.car_model}` : ''}
                  </p>
                  {rev.comment && (
                    <p className="mt-1.5 text-sm text-slate-700">“{rev.comment}”</p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleReview(rev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {rev.is_published ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" /> ซ่อน
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" /> แสดงหน้าแรก
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteReview(rev.id)}
                    className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                    title="ลบรีวิว"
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
