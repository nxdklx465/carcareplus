'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  createService,
  deleteService,
  listAllServices,
  updateService,
} from '@/lib/client-store';
import { formatCurrency } from '@/lib/date-utils';
import {
  ALL_CAR_TYPES,
  FOUR_WHEEL_CAR_TYPES,
  SERVICE_CATEGORY_LABELS,
  isServiceAvailableForCarType,
  type CarType,
  type ServiceCategory,
  type ServicePackage,
} from '@/types/booking';

const VEHICLE_PRICE_FIELDS: Array<{
  type: CarType;
  label: string;
  priceKey: 'price_motorcycle' | 'price_eco' | 'price_sedan' | 'price_suv' | 'price_pickup_van';
}> = [
  { type: 'motorcycle', label: 'มอเตอร์ไซค์', priceKey: 'price_motorcycle' },
  { type: 'eco', label: 'เก๋งเล็ก / Eco', priceKey: 'price_eco' },
  { type: 'sedan', label: 'เก๋งใหญ่ / Sedan', priceKey: 'price_sedan' },
  { type: 'suv', label: 'SUV / PPV', priceKey: 'price_suv' },
  { type: 'pickup_van', label: 'กระบะ / รถตู้', priceKey: 'price_pickup_van' },
];

interface ServiceManagerProps {
  onUnauthorized: () => void;
}

interface ServiceFormState {
  category: ServiceCategory;
  name: string;
  description: string;
  duration_minutes: number;
  featuresText: string;
  price_eco: number;
  price_sedan: number;
  price_suv: number;
  price_pickup_van: number;
  price_motorcycle: number;
  allowed_car_types: CarType[];
  is_active: boolean;
}

const EMPTY_FORM: ServiceFormState = {
  category: 'carcare',
  name: '',
  description: '',
  duration_minutes: 60,
  featuresText: '',
  price_eco: 200,
  price_sedan: 250,
  price_suv: 300,
  price_pickup_van: 350,
  price_motorcycle: 80,
  allowed_car_types: [...ALL_CAR_TYPES],
  is_active: true,
};

export function ServiceManager({ onUnauthorized: _onUnauthorized }: ServiceManagerProps) {
  void _onUnauthorized;
  const [services, setServices] = useState<ServicePackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ServiceFormState>(EMPTY_FORM);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadServices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listAllServices();
      setServices(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดแพ็กเกจบริการไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadServices();
  }, [loadServices]);

  const openCreateForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
    setError(null);
    setNotice(null);
  };

  const openEditForm = (svc: ServicePackage) => {
    setEditingId(svc.id);
    setForm({
      category: svc.category,
      name: svc.name,
      description: svc.description,
      duration_minutes: svc.duration_minutes,
      featuresText: svc.features.join('\n'),
      price_eco: svc.price_eco,
      price_sedan: svc.price_sedan,
      price_suv: svc.price_suv,
      price_pickup_van: svc.price_pickup_van,
      price_motorcycle: svc.price_motorcycle ?? 80,
      allowed_car_types:
        svc.allowed_car_types && svc.allowed_car_types.length > 0
          ? [...svc.allowed_car_types]
          : [...ALL_CAR_TYPES],
      is_active: svc.is_active,
    });
    setShowForm(true);
    setError(null);
    setNotice(null);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);

    const payload = {
      category: form.category,
      name: form.name.trim(),
      description: form.description.trim(),
      duration_minutes: Number(form.duration_minutes),
      features: form.featuresText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      price_eco: Number(form.price_eco),
      price_sedan: Number(form.price_sedan),
      price_suv: Number(form.price_suv),
      price_pickup_van: Number(form.price_pickup_van),
      price_motorcycle: Number(form.price_motorcycle),
      allowed_car_types: form.allowed_car_types,
      is_active: form.is_active,
    };

    try {
      if (editingId) {
        await updateService(editingId, payload);
      } else {
        await createService(payload);
      }

      setShowForm(false);
      setEditingId(null);
      setNotice(editingId ? 'แก้ไขข้อมูลบริการและราคาเรียบร้อยแล้ว' : 'เพิ่มบริการใหม่เรียบร้อยแล้ว');
      await loadServices();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกบริการไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (svc: ServicePackage) => {
    setBusyId(svc.id);
    setError(null);
    setNotice(null);
    try {
      await updateService(svc.id, { is_active: !svc.is_active });

      setNotice(
        !svc.is_active
          ? `เปิดให้บริการ "${svc.name}" บนหน้าจองคิวแล้ว`
          : `ซ่อนบริการ "${svc.name}" ชั่วคราวแล้ว`,
      );
      await loadServices();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ดำเนินการไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (svc: ServicePackage) => {
    setBusyId(svc.id);
    setError(null);
    setNotice(null);
    setConfirmDeleteId(null);

    try {
      await deleteService(svc.id);

      setNotice(`ลบบริการ "${svc.name}" เรียบร้อยแล้ว`);
      await loadServices();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ลบบริการไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-3xl border border-slate-200 bg-white py-16 text-base text-slate-600">
        <Loader2 className="mr-2 h-6 w-6 animate-spin text-[#1D4ED8]" />
        กำลังโหลดรายการบริการและราคา...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + Add Button */}
      <div className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">
            จัดการแพ็กเกจบริการและราคา ({services.length} รายการ)
          </h2>
          <p className="mt-1 text-base text-slate-600">
            เพิ่ม แก้ไขราคาตามขนาดรถทั้ง 4 ประเภท เปิด-ปิดชั่วคราว หรือลบบริการได้ทันที
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex min-h-[54px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-lg font-bold text-white transition-colors hover:bg-[#1E40AF]"
        >
          <Plus className="h-6 w-6" />
          <span>เพิ่มบริการใหม่</span>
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

      {/* Add / Edit Service Form */}
      {showForm && (
        <form
          onSubmit={handleSubmitForm}
          className="rounded-3xl border-2 border-[#1D4ED8] bg-white p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <h3 className="text-xl font-bold text-[#0F172A]">
              {editingId ? 'แก้ไขข้อมูลบริการและราคา' : 'เพิ่มแพ็กเกจบริการใหม่'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-5 space-y-4">
            {/* Category */}
            <div>
              <p className="mb-2 text-base font-bold text-[#0F172A]">หมวดหมู่บริการ</p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(
                  [
                    { id: 'carcare', icon: Sparkles, label: SERVICE_CATEGORY_LABELS.carcare },
                    { id: 'accessories', icon: Wrench, label: SERVICE_CATEGORY_LABELS.accessories },
                  ] as const
                ).map((cat) => {
                  const Icon = cat.icon;
                  const active = form.category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, category: cat.id }))}
                      className={`inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-base font-bold transition-colors ${
                        active
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
                  ชื่อบริการ <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="เช่น ล้างสี - ดูดฝุ่น + เคลือบแก้ว"
                  className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
                  ระยะเวลา (นาที) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  required
                  min={5}
                  max={600}
                  value={form.duration_minutes}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, duration_minutes: Number(e.target.value) }))
                  }
                  className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base font-bold tabular-nums text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
                รายละเอียดบริการ
              </label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="อธิบายสั้นๆ ว่าบริการนี้ทำอะไรบ้าง"
                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
                รายการสิ่งที่ได้รับ (ขึ้นบรรทัดใหม่ต่อ 1 ข้อ)
              </label>
              <textarea
                rows={3}
                value={form.featuresText}
                onChange={(e) => setForm((f) => ({ ...f, featuresText: e.target.value }))}
                placeholder={'ล้างโฟมถนอมสี\nดูดฝุ่นภายใน\nทายางดำเงางาม'}
                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>

            {/* Per-Vehicle Availability & 5 Vehicle Size Prices */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-base font-bold text-[#0F172A]">
                    เปิดรับประเภทรถใดบ้าง & ราคาแยกแต่ละประเภท (บาท)
                  </p>
                  <p className="text-xs text-slate-500">
                    ติ๊กเลือกเฉพาะประเภทรถที่บริการนี้รองรับ (รถที่ไม่ได้ติ๊กจะไม่เห็นบริการนี้ในหน้าจอง)
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, allowed_car_types: [...ALL_CAR_TYPES] }))}
                    className="rounded-lg border border-blue-200 bg-[#EFF6FF] px-2.5 py-1 text-xs font-bold text-[#1D4ED8] hover:bg-blue-100"
                  >
                    ทุกประเภทรถ
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({ ...f, allowed_car_types: [...FOUR_WHEEL_CAR_TYPES] }))
                    }
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    เฉพาะรถยนต์ 4 ล้อ
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, allowed_car_types: ['motorcycle'] }))}
                    className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 hover:bg-amber-100"
                  >
                    เฉพาะมอเตอร์ไซค์
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {VEHICLE_PRICE_FIELDS.map((vf) => {
                  const enabled = form.allowed_car_types.includes(vf.type);
                  return (
                    <div
                      key={vf.type}
                      className={`rounded-2xl border p-3 transition ${
                        enabled
                          ? 'border-blue-200 bg-[#EFF6FF]/40'
                          : 'border-slate-200 bg-slate-100/80 opacity-65'
                      }`}
                    >
                      <label className="mb-2 flex cursor-pointer items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-[#0F172A]">{vf.label}</span>
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setForm((f) => {
                              const next = checked
                                ? Array.from(new Set([...f.allowed_car_types, vf.type]))
                                : f.allowed_car_types.filter((t) => t !== vf.type);
                              return {
                                ...f,
                                allowed_car_types: next.length > 0 ? next : f.allowed_car_types,
                              };
                            });
                          }}
                          className="h-4 w-4 accent-[#1D4ED8]"
                        />
                      </label>
                      {enabled ? (
                        <input
                          type="number"
                          required
                          min={0}
                          value={form[vf.priceKey]}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, [vf.priceKey]: Number(e.target.value) }))
                          }
                          className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3 text-lg font-bold tabular-nums text-[#1D4ED8] outline-none focus:border-[#1D4ED8]"
                        />
                      ) : (
                        <div className="flex min-h-[46px] items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/60 text-xs font-bold text-slate-400">
                          ไม่เปิดรับ
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-lg font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
              <span>{editingId ? 'บันทึกการแก้ไข' : 'เพิ่มบริการนี้'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="inline-flex min-h-[54px] items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-3 text-base font-bold text-slate-700 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
          </div>
        </form>
      )}

      {/* Services List */}
      <div className="space-y-4">
        {services.map((svc) => {
          const isBusy = busyId === svc.id;
          const isConfirmDelete = confirmDeleteId === svc.id;
          const isAcc = svc.category === 'accessories';

          return (
            <article
              key={svc.id}
              className={`rounded-3xl border p-5 sm:p-6 ${
                svc.is_active
                  ? 'border-slate-200 bg-white'
                  : 'border-slate-200 bg-slate-100/70 opacity-85'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                        isAcc
                          ? 'border-blue-200 bg-blue-50 text-[#1D4ED8]'
                          : 'border-slate-200 bg-slate-100 text-slate-700'
                      }`}
                    >
                      {isAcc ? <Wrench className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
                      {SERVICE_CATEGORY_LABELS[svc.category]}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                        svc.is_active
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-300 bg-slate-200 text-slate-700'
                      }`}
                    >
                      {svc.is_active ? 'เปิดให้บริการ' : 'ซ่อนชั่วคราว'}
                    </span>

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      ~{svc.duration_minutes} นาที
                    </span>
                  </div>

                  <h3 className="mt-2 text-xl font-bold text-[#0F172A]">{svc.name}</h3>
                  {svc.description && (
                    <p className="mt-1 text-base text-slate-600">{svc.description}</p>
                  )}
                </div>
              </div>

              {/* 5 Price Badges (dimmed if disabled for a specific vehicle type) */}
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {VEHICLE_PRICE_FIELDS.map((vf) => {
                  const enabled = isServiceAvailableForCarType(svc, vf.type);
                  const priceVal =
                    vf.priceKey === 'price_motorcycle'
                      ? (svc.price_motorcycle ?? 80)
                      : svc[vf.priceKey];
                  return (
                    <div
                      key={vf.type}
                      className={`rounded-2xl border p-3 ${
                        enabled
                          ? 'border-slate-100 bg-[#F8FAFC]'
                          : 'border-dashed border-slate-200 bg-slate-50/60 opacity-60'
                      }`}
                    >
                      <p className="text-xs font-semibold text-slate-500">{vf.label}</p>
                      {enabled ? (
                        <p className="mt-0.5 text-lg font-bold text-[#1D4ED8] tabular-nums">
                          ฿{formatCurrency(priceVal)}
                        </p>
                      ) : (
                        <p className="mt-1 text-xs font-bold text-slate-400">ไม่เปิดรับ</p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Action Buttons */}
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleToggleActive(svc)}
                  className={`inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border px-4 py-2 text-base font-bold transition-colors ${
                    svc.is_active
                      ? 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      : 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                >
                  {svc.is_active ? (
                    <>
                      <EyeOff className="h-5 w-5" />
                      <span>ปิดบริการชั่วคราว</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-5 w-5" />
                      <span>เปิดให้บริการ</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => openEditForm(svc)}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-[#1D4ED8] bg-[#EFF6FF] px-4 py-2 text-base font-bold text-[#1D4ED8] hover:bg-blue-100"
                >
                  <Pencil className="h-5 w-5" />
                  <span>แก้ไขบริการ / ราคา</span>
                </button>

                {isConfirmDelete ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(svc)}
                      className="inline-flex min-h-[50px] flex-1 items-center justify-center rounded-2xl bg-rose-600 px-3 text-base font-bold text-white hover:bg-rose-700"
                    >
                      ยืนยันลบ
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="inline-flex min-h-[50px] items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 text-base font-semibold text-slate-700"
                    >
                      ไม่
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setConfirmDeleteId(svc.id)}
                    className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2 text-base font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-5 w-5" />
                    <span>ลบบริการ</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
