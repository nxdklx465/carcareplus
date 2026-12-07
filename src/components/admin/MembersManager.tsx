'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CarFront,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Mail,
  MailCheck,
  Pencil,
  Phone,
  RefreshCw,
  Search,
  Shuffle,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { formatPhoneDisplay } from '@/lib/date-utils';
import {
  adminDeleteMember,
  adminListAllMembers,
  adminResetMemberPassword,
  adminUpdateMember,
  type AdminMemberRow,
} from '@/lib/member-store';

export function MembersManager() {
  const [members, setMembers] = useState<AdminMemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editVerified, setEditVerified] = useState(false);

  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await adminListAllMembers();
      setMembers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดรายชื่อสมาชิกไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    if (!q) return members;
    return members.filter((m) => {
      const hay = `${m.full_name} ${m.phone} ${m.email}`.toLowerCase();
      if (hay.includes(q)) return true;
      if (digits && m.phone.replace(/\D/g, '').includes(digits)) return true;
      return false;
    });
  }, [members, searchQuery]);

  const openEdit = (m: AdminMemberRow) => {
    setEditingId(m.id);
    setResetId(null);
    setConfirmDeleteId(null);
    setEditName(m.full_name);
    setEditEmail(m.email);
    setEditVerified(Boolean(m.email_verified));
    setNotice(null);
    setError(null);
  };

  const openReset = (m: AdminMemberRow) => {
    setResetId(m.id);
    setEditingId(null);
    setConfirmDeleteId(null);
    setResetPassword('');
    setNotice(null);
    setError(null);
  };

  const generateRandomTempPass = () => {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setResetPassword(code);
  };

  const handleSaveEdit = async (m: AdminMemberRow) => {
    setBusyId(m.id);
    setNotice(null);
    setError(null);
    try {
      await adminUpdateMember(m.id, {
        fullName: editName,
        email: editEmail,
        emailVerified: editVerified,
        phoneLabel: m.phone,
      });
      setEditingId(null);
      setNotice(`อัปเดตข้อมูลและอีเมลของ "${editName.trim()}" เรียบร้อยแล้ว`);
      await loadMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกข้อมูลสมาชิกไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPassword = async (m: AdminMemberRow) => {
    setBusyId(m.id);
    setNotice(null);
    setError(null);
    try {
      await adminResetMemberPassword(m.id, m.phone, resetPassword, m.full_name);
      setNotice(
        `รีเซ็ตรหัสผ่านให้ "${m.full_name}" (${formatPhoneDisplay(m.phone)}) เป็น "${resetPassword.trim()}" เรียบร้อยแล้ว`,
      );
      setResetId(null);
      setResetPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'รีเซ็ตรหัสผ่านไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (m: AdminMemberRow) => {
    setBusyId(m.id);
    setNotice(null);
    setError(null);
    try {
      await adminDeleteMember(m.id, `${m.full_name} (${m.phone})`);
      setConfirmDeleteId(null);
      setNotice(`ลบบัญชีสมาชิก "${m.full_name}" เรียบร้อยแล้ว`);
      await loadMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ลบสมาชิกไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  const copyPassword = async (id: string, pwd: string) => {
    try {
      await navigator.clipboard.writeText(pwd);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#1D4ED8]">
            <Users className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              จัดการสมาชิกและรีเซ็ตรหัสผ่าน ({members.length} บัญชี)
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              แก้ไขอีเมลของสมาชิกทุกคน ยืนยันอีเมล หรือรีเซ็ตรหัสผ่านใหม่ให้ลูกค้าที่ลืมรหัส (บันทึก Log อัตโนมัติ)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadMembers()}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 py-2 text-sm font-bold text-[#0F172A] hover:bg-slate-100"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>รีเฟรชรายชื่อ</span>
        </button>
      </div>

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

      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="ค้นหาชื่อสมาชิก, เบอร์โทร หรืออีเมล..."
          className="min-h-[52px] w-full rounded-2xl border border-slate-200 bg-white pl-12 pr-12 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8]"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="ล้างคำค้นหา"
            className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-14 text-base text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D4ED8]" />
          กำลังโหลดรายชื่อสมาชิก...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-lg font-bold text-[#0F172A]">ไม่พบข้อมูลสมาชิก</p>
          <p className="mt-1 text-sm text-slate-500">
            เมื่อลูกค้าสมัครสมาชิกผ่านหน้าเว็บ รายชื่อทั้งหมดจะแสดงที่นี่
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((m) => {
            const isEditing = editingId === m.id;
            const isResetting = resetId === m.id;
            const isConfirmDel = confirmDeleteId === m.id;
            const isBusy = busyId === m.id;

            return (
              <article
                key={m.id}
                className="rounded-3xl border border-slate-200 bg-white p-5 transition-colors"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-lg font-bold text-white"
                      style={{ backgroundColor: m.avatar_color || '#1D4ED8' }}
                    >
                      {m.full_name.trim().charAt(0).toUpperCase() || 'ส'}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold text-[#0F172A]">{m.full_name}</h3>
                        {m.email_verified ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                            <MailCheck className="h-3.5 w-3.5" />
                            ยืนยันอีเมลแล้ว
                          </span>
                        ) : (
                          <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                            ยังไม่ยืนยันอีเมล
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-600">
                        <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                          <Phone className="h-3.5 w-3.5 text-[#1D4ED8]" />
                          {formatPhoneDisplay(m.phone)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5 text-slate-400" />
                          {m.email || '(ยังไม่มีอีเมล)'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <CarFront className="h-3.5 w-3.5" />
                          รถ {m.vehicle_count} คัน
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : openEdit(m))}
                      className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-sm font-bold ${
                        isEditing
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-slate-200 bg-[#F8FAFC] text-[#0F172A] hover:bg-slate-100'
                      }`}
                    >
                      <Pencil className="h-4 w-4" />
                      <span>แก้ชื่อ / อีเมล</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => (isResetting ? setResetId(null) : openReset(m))}
                      className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-sm font-bold ${
                        isResetting
                          ? 'border-[#0F172A] bg-[#0F172A] text-white'
                          : 'border-blue-200 bg-[#EFF6FF] text-[#1D4ED8] hover:bg-blue-100'
                      }`}
                    >
                      <KeyRound className="h-4 w-4" />
                      <span>รีเซ็ตรหัสผ่าน</span>
                    </button>

                    {isConfirmDel ? (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(m)}
                          className="min-h-[42px] rounded-xl bg-rose-600 px-3 py-1.5 text-sm font-bold text-white hover:bg-rose-700"
                        >
                          ยืนยันลบ
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[42px] rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-600"
                        >
                          ไม่
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(m.id)}
                        aria-label="ลบบัญชีสมาชิก"
                        className="flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Edit Email / Name Form */}
                {isEditing && (
                  <div className="mt-4 space-y-3 rounded-2xl border border-blue-200 bg-[#EFF6FF]/50 p-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[#0F172A]">
                          ชื่อสมาชิก
                        </label>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[#0F172A]">
                          อีเมลสมาชิก
                        </label>
                        <input
                          type="email"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#0F172A]">
                      <input
                        type="checkbox"
                        checked={editVerified}
                        onChange={(e) => setEditVerified(e.target.checked)}
                        className="h-4 w-4 accent-[#1D4ED8]"
                      />
                      <span>ทำเครื่องหมายว่ายืนยันอีเมลแล้ว</span>
                    </label>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveEdit(m)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-bold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                      >
                        {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                        <span>บันทึกการแก้ไข</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Reset Password Panel */}
                {isResetting && (
                  <div className="mt-4 space-y-3 rounded-2xl border border-slate-300 bg-[#F8FAFC] p-4">
                    <p className="text-sm font-bold text-[#0F172A]">
                      ตั้งรหัสผ่านใหม่ให้ {m.full_name} ({formatPhoneDisplay(m.phone)})
                    </p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={resetPassword}
                        onChange={(e) => setResetPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่านใหม่ (อย่างน้อย 4 ตัว)"
                        className="min-h-[48px] flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-base font-bold tracking-wider text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                      />
                      <button
                        type="button"
                        onClick={generateRandomTempPass}
                        className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-bold text-[#0F172A] hover:bg-slate-100"
                      >
                        <Shuffle className="h-4 w-4 text-[#1D4ED8]" />
                        <span>สุ่ม 6 หลัก</span>
                      </button>
                      {resetPassword.trim().length >= 4 && (
                        <button
                          type="button"
                          onClick={() => void copyPassword(m.id, resetPassword.trim())}
                          className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-bold text-[#1D4ED8]"
                        >
                          {copiedId === m.id ? (
                            <Check className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                          <span>{copiedId === m.id ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy || resetPassword.trim().length < 4}
                        onClick={() => void handleResetPassword(m)}
                        className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-5 py-2 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <KeyRound className="h-4 w-4" />
                        )}
                        <span>ยืนยันรีเซ็ตรหัสผ่าน</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setResetId(null)}
                        className="min-h-[46px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
