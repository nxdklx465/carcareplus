import QRCode from 'qrcode';
import { CAR_TYPE_LABELS, type Booking, type PublicShopSettings } from '@/types/booking';
import { formatCurrency, formatPhoneDisplay, formatThaiDate } from './date-utils';
import { DEFAULT_SHOP_SETTINGS } from './shop-info';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function downloadBookingTicketPng(
  booking: Booking,
  shop: PublicShopSettings = DEFAULT_SHOP_SETTINGS,
): Promise<void> {
  if (typeof document === 'undefined') return;
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const width = 840;
  const height = 1220;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const fontFamily = '"Anuphan", "Noto Sans Thai", system-ui, sans-serif';

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  const cardX = 48;
  const cardY = 44;
  const cardW = width - 96;
  const cardH = height - 88;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.stroke();

  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, 176, 28);
  ctx.clip();
  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(cardX, cardY, cardW, 176);
  ctx.restore();

  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(cardX, cardY + 146, cardW, 30);

  ctx.fillStyle = '#DBEAFE';
  ctx.font = `600 22px ${fontFamily}`;
  ctx.fillText(shop.shop_name, cardX + 40, cardY + 56);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 38px ${fontFamily}`;
  ctx.fillText('บัตรคิวล้างรถและประดับยนต์', cardX + 40, cardY + 114);

  ctx.fillStyle = '#DBEAFE';
  ctx.font = `500 18px ${fontFamily}`;
  ctx.fillText(`โทร. ${shop.shop_phone} • ${shop.business_hours_text}`, cardX + 40, cardY + 150);

  // Booking code box + embedded QR code
  const codeBoxY = cardY + 204;
  ctx.fillStyle = '#F8FAFC';
  drawRoundedRect(ctx, cardX + 40, codeBoxY, cardW - 80, 148, 18);
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = `500 21px ${fontFamily}`;
  ctx.fillText('รหัสคิวของคุณ', cardX + 68, codeBoxY + 46);

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 42px ${fontFamily}`;
  ctx.fillText(booking.booking_code, cardX + 68, codeBoxY + 98);

  ctx.fillStyle = '#1D4ED8';
  ctx.font = `600 16px ${fontFamily}`;
  ctx.fillText('สแกน QR เพื่อเช็กสถานะรถ →', cardX + 68, codeBoxY + 130);

  // Render scannable QR code on the right of the code box
  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://nxdklx465.github.io';
  const statusUrl = `${origin}${basePath}/status/?phone=${encodeURIComponent(booking.customer_phone)}&code=${encodeURIComponent(booking.booking_code)}`;
  try {
    const qrCanvas = document.createElement('canvas');
    await QRCode.toCanvas(qrCanvas, statusUrl, {
      width: 118,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });
    ctx.drawImage(qrCanvas, cardX + cardW - 178, codeBoxY + 15, 118, 118);
  } catch {
    // Skip QR on unexpected canvas error
  }

  const rows: Array<{ label: string; value: string }> = [
    { label: 'วันที่รับบริการ', value: formatThaiDate(booking.booking_date, 'long') },
    { label: 'เวลาที่จอง', value: `${booking.time_slot} น. (ใช้เวลา ~${booking.duration_minutes} นาที)` },
    { label: 'บริการที่เลือก', value: booking.service_name },
    {
      label: 'ประเภทรถ',
      value: `${CAR_TYPE_LABELS[booking.car_type]}${booking.car_model ? ` • ${booking.car_model}` : ''}`,
    },
    { label: 'ชื่อผู้จอง', value: booking.customer_name },
    { label: 'เบอร์โทรศัพท์', value: formatPhoneDisplay(booking.customer_phone) },
    { label: 'ทะเบียนรถ', value: booking.license_plate || '-' },
  ];

  let y = codeBoxY + 196;
  for (const row of rows) {
    ctx.fillStyle = '#64748B';
    ctx.font = `500 20px ${fontFamily}`;
    ctx.fillText(row.label, cardX + 40, y);

    ctx.fillStyle = '#0F172A';
    ctx.font = `600 24px ${fontFamily}`;
    const clipped = row.value.length > 44 ? `${row.value.slice(0, 42)}...` : row.value;
    ctx.fillText(clipped, cardX + 40, y + 32);

    y += 72;
  }

  const dashY = cardY + cardH - 216;
  ctx.save();
  ctx.setLineDash([10, 10]);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + 36, dashY);
  ctx.lineTo(cardX + cardW - 36, dashY);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#64748B';
  ctx.font = `500 22px ${fontFamily}`;
  ctx.fillText('ยอดชำระโดยประมาณ (ชำระที่หน้าร้าน)', cardX + 40, dashY + 48);

  ctx.fillStyle = '#1D4ED8';
  ctx.font = `700 44px ${fontFamily}`;
  ctx.fillText(`฿${formatCurrency(booking.total_price)}`, cardX + 40, dashY + 102);

  ctx.fillStyle = '#475569';
  ctx.font = `500 18px ${fontFamily}`;
  ctx.fillText(`ที่อยู่: ${shop.shop_address}`, cardX + 40, dashY + 150);

  ctx.fillStyle = '#64748B';
  ctx.font = `400 18px ${fontFamily}`;
  ctx.fillText(
    `สอบถามเพิ่มเติม โทร. ${shop.shop_phone} หรือเช็กคิวที่หน้า /status`,
    cardX + 40,
    dashY + 182,
  );

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `lek-carcare-ticket-${booking.booking_code}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
