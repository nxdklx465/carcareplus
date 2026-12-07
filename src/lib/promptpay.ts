import QRCode from 'qrcode';

function tlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
}

/**
 * CRC-16/CCITT-FALSE (polynomial 0x1021, initial value 0xFFFF)
 * Required by Bank of Thailand / EMVCo QR Code Specification.
 */
function crc16CcittFalse(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function formatPromptPayTarget(rawId: string): { subTag: string; value: string } {
  const digits = rawId.replace(/\D/g, '');
  if (digits.length >= 15) {
    return { subTag: '03', value: digits.slice(0, 15) };
  }
  if (digits.length === 13) {
    return { subTag: '02', value: digits };
  }
  // 10-digit Thai mobile number (e.g., 0881876998 -> 0066881876998)
  const normalized = digits.startsWith('0')
    ? `0066${digits.slice(1)}`
    : digits.startsWith('66')
      ? `00${digits}`
      : `0066${digits}`;
  return { subTag: '01', value: normalized };
}

/**
 * Generates an official EMVCo / Thai PromptPay QR payload string.
 */
export function buildPromptPayPayload(promptpayId: string, amount?: number): string {
  const target = formatPromptPayTarget(promptpayId);
  const merchantAccount =
    tlv('00', 'A000000677010111') + tlv(target.subTag, target.value);

  const hasAmount = typeof amount === 'number' && Number.isFinite(amount) && amount > 0;
  const parts = [
    tlv('00', '01'), // Payload Format Indicator
    tlv('01', hasAmount ? '12' : '11'), // 12 = Dynamic (fixed amount), 11 = Static
    tlv('29', merchantAccount), // PromptPay Merchant Account Info
    tlv('53', '764'), // THB Currency
    ...(hasAmount ? [tlv('54', amount.toFixed(2))] : []),
    tlv('58', 'TH'), // Country Code
  ];

  const body = `${parts.join('')}6304`;
  return `${body}${crc16CcittFalse(body)}`;
}

export async function generatePromptPayQrDataUrl(
  promptpayId: string,
  amount?: number,
): Promise<string> {
  const payload = buildPromptPayPayload(promptpayId, amount);
  return QRCode.toDataURL(payload, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
}

export function formatPromptPayDisplay(rawId: string): string {
  const digits = rawId.replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 13) {
    return `${digits.slice(0, 1)}-${digits.slice(1, 5)}-${digits.slice(5, 10)}-${digits.slice(10, 12)}-${digits.slice(12)}`;
  }
  return rawId;
}

/**
 * Compresses an uploaded transfer slip image in the browser to a compact JPEG data URL.
 */
export async function compressSlipImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('กรุณาเลือกไฟล์รูปภาพสลิป (.jpg, .png, .webp)');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('ไฟล์รูปภาพใหญ่เกิน 10MB กรุณาเลือกรูปอื่น');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('อ่านไฟล์รูปสลิปไม่สำเร็จ'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ไม่สามารถประมวลผลรูปสลิปได้'));
      img.onload = () => {
        const maxSide = 760;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('เบราว์เซอร์ไม่รองรับการย่อรูปสลิป'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
