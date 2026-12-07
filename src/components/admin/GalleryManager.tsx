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
import {
  SERVICE_CATEGORY_LABELS,
  type GalleryItem,
  type ServiceCategory,
} from '@/types/booking';

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ไฟล์ที่เลือกไม่ใช่รูปภาพที่รองรับ'));
      img.onload = () => {
        const maxWidth = 800;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ไม่สามารถบีบอัดรูปภาพได้'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function GalleryManager() {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ServiceCategory>('carcare');
  const [description, setDescription] = useState('');
  const [imageData, setImageData] = useState('');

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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageData(compressed);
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
        image_data: imageData,
      });
      setTitle('');
      setDescription('');
      setImageData('');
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
              <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
                เลือกรูปจากเครื่อง / กล้องมือถือ
              </label>
              <label className="flex min-h-[54px] cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-[#F8FAFC] px-4 py-3 text-base font-bold text-[#1D4ED8] hover:bg-blue-50">
                <ImagePlus className="h-5 w-5" />
                <span>กดเลือกรูปภาพ (ย่อขนาดอัตโนมัติ)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
              </label>
            </div>

            <div>
              <label className="mb-1.5 block text-base font-bold text-[#0F172A]">
                หรือวางลิงก์รูปภาพ (URL)
              </label>
              <input
                type="url"
                value={imageData.startsWith('data:') ? '' : imageData}
                onChange={(e) => setImageData(e.target.value)}
                placeholder="https://..."
                className="min-h-[54px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-base text-[#0F172A] outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>
          </div>

          {imageData && (
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3">
              <p className="mb-2 text-xs font-bold text-slate-500">ตัวอย่างรูปที่จะบันทึก:</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageData}
                alt="Preview"
                className="max-h-52 rounded-xl object-cover"
              />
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
            {items.map((item) => (
              <div
                key={item.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-[#F8FAFC]"
              >
                <div className="aspect-[4/3] w-full bg-slate-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.image_data}
                    alt={item.title}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-4">
                  <span className="text-xs font-bold text-[#1D4ED8]">
                    {SERVICE_CATEGORY_LABELS[item.category]}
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
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
