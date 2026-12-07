'use client';

import type {
  SlipVerificationResult,
  SlipVerifyProvider,
} from '@/types/booking';

const SEEN_SLIP_HASHES_KEY = 'lek_carcare_slip_hashes_v1';

async function hashStringSha256(input: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback below
  }
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

function getSeenHashes(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SEEN_SLIP_HASHES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function rememberSlipHash(hash: string, bookingCode: string): void {
  if (typeof window === 'undefined' || !hash) return;
  try {
    const map = getSeenHashes();
    map[hash] = bookingCode;
    const entries = Object.entries(map).slice(-200);
    window.localStorage.setItem(SEEN_SLIP_HASHES_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage quota errors
  }
}

export interface SlipVerifyConfig {
  enabled: boolean;
  provider: SlipVerifyProvider;
  endpoint?: string;
  apiKey?: string;
}

/**
 * ตรวจสอบสลิปอัตโนมัติ:
 * 1) ตรวจสลิปซ้ำด้วย SHA-256 fingerprint
 * 2) หากตั้งค่า SlipOK / EasySlip / Custom API ไว้ จะส่งไฟล์สลิปไปตรวจสอบยอดและรหัสอ้างอิง
 */
export async function verifyPaymentSlip(params: {
  slipSource: string; // dataUrl or https URL
  expectedAmount: number;
  bookingCode: string;
  existingSlipHashes?: string[];
  config?: SlipVerifyConfig;
}): Promise<SlipVerificationResult> {
  const checkedAt = new Date().toISOString();
  const provider: SlipVerifyProvider = params.config?.provider ?? 'local';
  const imageHash = await hashStringSha256(params.slipSource.slice(0, 60000));

  // 1) Duplicate slip check (across provided list + local cache)
  const localSeen = getSeenHashes();
  const duplicateCode =
    localSeen[imageHash] && localSeen[imageHash] !== params.bookingCode
      ? localSeen[imageHash]
      : params.existingSlipHashes?.includes(imageHash)
        ? 'คิวอื่นในระบบ'
        : null;

  if (duplicateCode) {
    return {
      status: 'duplicate',
      provider,
      checked_at: checkedAt,
      image_hash: imageHash,
      amount_matched: false,
      message: `ตรวจพบสลิปซ้ำกับรายการก่อนหน้า (${duplicateCode}) กรุณาตรวจสอบก่อนอนุมัติ`,
    };
  }

  // 2) External Slip Verification API (SlipOK / EasySlip / Custom)
  if (
    params.config?.enabled &&
    provider !== 'local' &&
    params.config.endpoint?.trim() &&
    params.config.apiKey?.trim()
  ) {
    try {
      const headers: Record<string, string> = {};
      let body: BodyInit;

      if (provider === 'slipok') {
        headers['x-authorization'] = params.config.apiKey.trim();
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify({
          url: params.slipSource.startsWith('http') ? params.slipSource : undefined,
          data: params.slipSource.startsWith('data:') ? params.slipSource : undefined,
          amount: params.expectedAmount,
          log: true,
        });
      } else if (provider === 'easyslip') {
        headers.Authorization = `Bearer ${params.config.apiKey.trim()}`;
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify({
          url: params.slipSource.startsWith('http') ? params.slipSource : undefined,
          image: params.slipSource.startsWith('data:') ? params.slipSource : undefined,
        });
      } else {
        headers.Authorization = `Bearer ${params.config.apiKey.trim()}`;
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify({
          slip: params.slipSource,
          expected_amount: params.expectedAmount,
          booking_code: params.bookingCode,
        });
      }

      const res = await fetch(params.config.endpoint.trim(), {
        method: 'POST',
        headers,
        body,
      });

      const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        return {
          status: 'error',
          provider,
          checked_at: checkedAt,
          image_hash: imageHash,
          message: `API ตรวจสลิปตอบกลับผิดพลาด (${res.status}) กรุณาตรวจสลิปด้วยตนเอง`,
        };
      }

      const dataObj = (payload.data ?? payload) as Record<string, unknown>;
      const rawAmount =
        typeof dataObj.amount === 'number'
          ? dataObj.amount
          : typeof (dataObj.amount as { amount?: number } | undefined)?.amount === 'number'
            ? (dataObj.amount as { amount: number }).amount
            : null;
      const transRef = String(dataObj.transRef ?? dataObj.trans_ref ?? '');
      const senderObj = dataObj.sender as { displayName?: string; name?: string } | undefined;
      const senderName = String(senderObj?.displayName ?? senderObj?.name ?? '');
      const amountMatched =
        rawAmount !== null ? Math.abs(rawAmount - params.expectedAmount) < 1 : true;

      if (amountMatched) {
        rememberSlipHash(imageHash, params.bookingCode);
        return {
          status: 'verified',
          provider,
          checked_at: checkedAt,
          image_hash: imageHash,
          detected_amount: rawAmount,
          amount_matched: true,
          trans_ref: transRef,
          sender_name: senderName,
          message: rawAmount !== null
            ? `ตรวจสลิปผ่านอัตโนมัติ • ยอดตรง ฿${rawAmount.toLocaleString('th-TH')}`
            : 'ตรวจสลิปผ่านอัตโนมัติเรียบร้อย',
        };
      }

      return {
        status: 'mismatch',
        provider,
        checked_at: checkedAt,
        image_hash: imageHash,
        detected_amount: rawAmount,
        amount_matched: false,
        trans_ref: transRef,
        sender_name: senderName,
        message: `ยอดในสลิป (฿${rawAmount?.toLocaleString('th-TH') ?? '?'}) ไม่ตรงกับยอดคิว (฿${params.expectedAmount.toLocaleString('th-TH')})`,
      };
    } catch {
      return {
        status: 'pending_manual',
        provider,
        checked_at: checkedAt,
        image_hash: imageHash,
        message: 'ไม่สามารถเชื่อมต่อ API ตรวจสลิปได้ (อาจติด CORS หรือออฟไลน์) — รอแอดมินตรวจสอบ',
      };
    }
  }

  // 3) Local basic check passed (no duplicate detected)
  rememberSlipHash(imageHash, params.bookingCode);
  return {
    status: 'pending_manual',
    provider: 'local',
    checked_at: checkedAt,
    image_hash: imageHash,
    message: 'ไม่พบสลิปซ้ำในระบบ • พร้อมให้แอดมินตรวจสอบยอดและอนุมัติ',
  };
}
