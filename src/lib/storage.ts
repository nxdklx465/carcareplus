'use client';

import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

const MEDIA_BUCKET = 'carcare-media';

export type MediaFolder = 'slips' | 'gallery' | 'inspections';

export async function compressImageFile(
  file: File,
  maxWidth = 1000,
  quality = 0.78,
): Promise<{ blob: Blob; dataUrl: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('กรุณาเลือกไฟล์รูปภาพ (JPG, PNG หรือ WebP)');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('ขนาดรูปใหญ่เกิน 12 MB กรุณาเลือกรูปที่เล็กลง');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ไฟล์ที่เลือกไม่ใช่รูปภาพที่รองรับ'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ไม่สามารถบีบอัดรูปภาพได้'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve({ blob, dataUrl });
            } else {
              // Fallback convert dataUrl to Blob
              const parts = dataUrl.split(',');
              const bin = atob(parts[1] ?? '');
              const arr = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
              resolve({ blob: new Blob([arr], { type: 'image/jpeg' }), dataUrl });
            }
          },
          'image/jpeg',
          quality,
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * อัปโหลดรูปขึ้น Supabase Storage (bucket: carcare-media)
 * หากยังไม่ได้เปิด Storage หรือใช้งานโหมด Demo จะ fallback เป็น Data URL ที่บีบอัดแล้วโดยอัตโนมัติ
 */
export async function uploadMediaImage(
  file: File,
  folder: MediaFolder,
  options?: { maxWidth?: number; quality?: number; prefix?: string },
): Promise<{ url: string; dataUrl: string; storedInCloud: boolean }> {
  const maxWidth = options?.maxWidth ?? (folder === 'slips' ? 920 : 1080);
  const quality = options?.quality ?? (folder === 'slips' ? 0.76 : 0.8);
  const { blob, dataUrl } = await compressImageFile(file, maxWidth, quality);

  if (!isSupabaseConfigured()) {
    return { url: dataUrl, dataUrl, storedInCloud: false };
  }

  try {
    const sb = getSupabaseClient();
    const safePrefix = (options?.prefix ?? folder).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    const rand = Math.random().toString(36).slice(2, 8);
    const filePath = `${folder}/${safePrefix}-${Date.now()}-${rand}.jpg`;

    const { error } = await sb.storage.from(MEDIA_BUCKET).upload(filePath, blob, {
      contentType: 'image/jpeg',
      cacheControl: '31536000',
      upsert: false,
    });

    if (error) {
      return { url: dataUrl, dataUrl, storedInCloud: false };
    }

    const { data: pub } = sb.storage.from(MEDIA_BUCKET).getPublicUrl(filePath);
    if (pub?.publicUrl) {
      return { url: pub.publicUrl, dataUrl, storedInCloud: true };
    }
    return { url: dataUrl, dataUrl, storedInCloud: false };
  } catch {
    return { url: dataUrl, dataUrl, storedInCloud: false };
  }
}
