'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  createGalleryItem,
  deleteGalleryItem,
  listGalleryItems,
} from '@/lib/client-store';
import { uploadMediaImage } from '@/lib/storage';
import {
  SERVICE_CATEGORY_LABELS,
  type GalleryItem,
  type ServiceCategory,
} from '@/types/booking';
import {
  BeforeAfterSlider,
  encodeGalleryImages,
  parseGalleryImages,
} from '../BeforeAfterSlider';

export function GalleryManager() {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ServiceCategory>('carcare');
  const [description, setDescription] = useState('');
  const [imageData, setImageData] = useState('');
  const [beforeImageData, setBeforeImageData] = useState('');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listGalleryItems();
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดแกลเลอรีไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'after' | 'before',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const uploaded = await uploadMediaImage(file, 'gallery', { maxWidth: 960, quality: 0.8 });
      if (target === 'before') setBeforeImageData(uploaded.url);
      else setImageData(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปโหลดรูปไม่สำเร็จ');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);

    try {
      await createGalleryItem({
        title,
        category,
        description,
        image_data: encodeGalleryImages(imageData, beforeImageData),
      });
      setTitle('');
      setDescription('');
      setImageData('');
      setBeforeImageData('');
      setNotice('เพิ่มรูปผลงานลงหน้าแรกเรียบร้อยแล้ว');
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เพิ่มผลงานไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setNotice(null);
    setError(null);
    try {
      await deleteGalleryItem(id);
      setNotice('ลบรูปผลงานเรียบร้อยแล้ว');
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ลบรูปผลงานไม่สำเร็จ');
    }
  };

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

      {/* Upload Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-[#1D4ED8]">
            <Camera className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">เพิ่มรูปผลงานร้าน (Before / After)</h2>
            <p className="mt-1 text-base text-slate-600">
              ถ่ายรูปหรือเลือกรูปจากมือถือ เพื่อนำไปโชว์ให้ลูกค้าเห็นความเงางามและงานประดับยนต์บนหน้าแรก
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
                ชื่อผลงาน <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="เช่น ขัดโคมไฟหน้า Toyota Camry ใสปิ๊ง"
                className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-base font-bold text-[#0F172A]">หมวดหมู่</label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'carcare', icon: Sparkles, label: 'ล้างรถ / ดูแลสี' },
                    { id: 'accessories', icon: Wrench, label: 'ประดับยนต์' },
                  ] as const
                ).map((cat) => {
                  const Icon = cat.icon;
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition-colors ${
                        active
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-slate-200 bg-[#F8FAFC] text-slate-700'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
              คำอธิบายสั้นๆ (ไม่บังคับ)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="เช่น ใช้เวลาทำ 60 นาที พร้อมเคลือบกัน UV"
              className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                1. รูปหลังล้าง / รูปผลงานหลัก <span className="text-rose-600">*</span>
              </label>
              <label className="flex min-h-[54px] cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 px-4 py-3 text-sm font-bold text-emerald-700 hover:bg-emerald-50">
                <ImagePlus className="h-5 w-5" />
                <span>{imageData ? 'เปลี่ยนรูปหลังล้าง' : 'เลือกรูปหลังล้าง (หลัก)'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleFileChange(e, 'after')}
                  className="hidden"
                />
              </label>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                2. รูปก่อนล้าง (ไม่บังคับ — ใส่เพื่อทำตัวรูดเทียบเงา!)
              </label>
              <label className="flex min-h-[54px] cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40 px-4 py-3 text-sm font-bold text-amber-800 hover:bg-amber-50">
                <ImagePlus className="h-5 w-5" />
                <span>{beforeImageData ? 'เปลี่ยนรูปก่อนล้าง' : 'เพิ่มรูปก่อนล้าง (Before)'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleFileChange(e, 'before')}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {imageData && (
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3">
              <p className="mb-2 text-xs font-bold text-slate-500">
                {beforeImageData
                  ? 'ตัวอย่างตัวรูดเทียบ Before / After (ลองลากซ้าย-ขวาได้เลย!):'
                  : 'ตัวอย่างรูปที่จะบันทึก:'}
              </p>
              {beforeImageData ? (
                <BeforeAfterSlider
                  beforeUrl={beforeImageData}
                  afterUrl={imageData}
                  alt={title || 'ตัวอย่างผลงาน'}
                  className="aspect-[16/10] max-w-md"
                />
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={imageData}
                  alt="Preview"
                  className="max-h-52 rounded-xl object-cover"
                />
              )}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="mt-5 inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-6 py-3 text-lg font-bold text-white hover:bg-[#1E40AF] disabled:opacity-60 sm:w-auto"
        >
          {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
          <span>บันทึกลงแกลเลอรีหน้าแรก</span>
        </button>
      </form>

      {/* Gallery Grid */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <h3 className="text-lg font-bold text-[#0F172A]">
          รูปผลงานที่แสดงอยู่ ({items.length} รูป)
        </h3>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-base text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D4ED8]" />
            กำลังโหลดรูปผลงาน...
          </div>
        ) : items.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            ยังไม่มีรูปผลงาน เมื่อเพิ่มรูปแล้วจะแสดงในหน้าแรกให้ลูกค้าเห็นทันที
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
            {items.map((item) => {
              const parsed = parseGalleryImages(item.image_data);
              return (
              <div
                key={item.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-[#F8FAFC]"
              >
                <div className="aspect-[4/3] w-full bg-slate-200">
                  {parsed.beforeUrl ? (
                    <BeforeAfterSlider
                      beforeUrl={parsed.beforeUrl}
                      afterUrl={parsed.afterUrl}
                      alt={item.title}
                      className="h-full rounded-none"
                    />
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={parsed.afterUrl}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="p-4">
                  <span className="text-xs font-bold text-[#1D4ED8]">
                    {SERVICE_CATEGORY_LABELS[item.category]}
                    {parsed.beforeUrl ? ' • Before / After' : ''}
                  </span>
                  <h4 className="mt-1 text-base font-bold text-[#0F172A]">{item.title}</h4>
                  {item.description && (
                    <p className="mt-1 text-xs text-slate-600">{item.description}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-sm font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>ลบรูปนี้</span>
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
