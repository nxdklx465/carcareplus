import { formatCurrency, formatPhoneDisplay, formatThaiDate } from '@/lib/date-utils';
import {
  CAR_TYPE_LABELS,
  PAYMENT_STATUS_META,
  type Booking,
  type PublicShopSettings,
} from '@/types/booking';

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function downloadBookingReceiptPng(
  booking: Booking,
  shop: PublicShopSettings,
): Promise<void> {
  const width = 760;
  const height = 980;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Outer receipt card
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(36, 36, width - 72, height - 72, 28);
  ctx.fill();
  ctx.stroke();

  // Header Charcoal bar
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(36, 36, width - 72, 165, [28, 28, 0, 0]);
  ctx.fill();

  ctx.fillStyle = '#93C5FD';
  ctx.font = 'bold 18px Anuphan, sans-serif';
  ctx.fillText('ใบเสร็จรับเงิน / ใบยืนยันบริการ (RECEIPT)', 68, 86);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 30px Anuphan, sans-serif';
  ctx.fillText(shop.shop_name, 68, 128);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '16px Anuphan, sans-serif';
  ctx.fillText(`โทร ${shop.shop_phone} • ${shop.shop_address.slice(0, 55)}`, 68, 164);

  // Booking code & status
  let y = 248;
  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 16px Anuphan, sans-serif';
  ctx.fillText(`รหัสคิว: ${booking.booking_code}`, 68, y);

  const payLabel = PAYMENT_STATUS_META[booking.payment_status ?? 'unpaid'].label;
  ctx.fillStyle = booking.payment_status === 'paid' ? '#047857' : '#1D4ED8';
  ctx.font = 'bold 18px Anuphan, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(payLabel, width - 68, y);
  ctx.textAlign = 'left';

  y += 28;
  ctx.strokeStyle = '#E2E8F0';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(68, y);
  ctx.lineTo(width - 68, y);
  ctx.stroke();
  ctx.setLineDash([]);

  const drawRow = (label: string, val: string) => {
    y += 42;
    ctx.fillStyle = '#64748B';
    ctx.font = '18px Anuphan, sans-serif';
    ctx.fillText(label, 68, y);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 19px Anuphan, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(val, width - 68, y);
    ctx.textAlign = 'left';
  };

  drawRow('ลูกค้า', `${booking.customer_name} (${formatPhoneDisplay(booking.customer_phone)})`);
  drawRow(
    'รถที่รับบริการ',
    `${CAR_TYPE_LABELS[booking.car_type]}${booking.license_plate ? ` • ${booking.license_plate}` : ''}`,
  );
  if (booking.car_model) drawRow('รุ่น / สีรถ', booking.car_model);
  drawRow('วัน-เวลาที่นัดหมาย', `${formatThaiDate(booking.booking_date, 'short')} • ${booking.time_slot} น.`);
  if (booking.bay_number) drawRow('ช่องบริการ', `ช่องที่ ${booking.bay_number}`);
  if (booking.assigned_staff) drawRow('ช่างผู้ดูแล', booking.assigned_staff);
  drawRow(
    'วิธีชำระเงิน',
    booking.payment_method === 'promptpay' ? 'PromptPay QR' : 'เงินสดหน้าร้าน',
  );

  // Services block
  y += 38;
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.roundRect(68, y, width - 136, 130, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 16px Anuphan, sans-serif';
  ctx.fillText('รายการบริการ:', 88, y + 32);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 20px Anuphan, sans-serif';
  const svcLines = wrapText(ctx, booking.service_name, width - 180).slice(0, 3);
  svcLines.forEach((line, i) => {
    ctx.fillText(line, 88, y + 66 + i * 28);
  });

  y += 165;
  if ((booking.discount_amount ?? 0) > 0) {
    drawRow(
      booking.loyalty_redeemed
        ? 'ส่วนลด (ใช้สิทธิ์ล้างฟรีสะสมแต้ม)'
        : `ส่วนลด (${booking.promo_code || 'โปรโมชั่น'})`,
      `-฿${formatCurrency(booking.discount_amount ?? 0)}`,
    );
  }

  // Total box
  y += 34;
  ctx.fillStyle = '#EFF6FF';
  ctx.strokeStyle = '#BFDBFE';
  ctx.beginPath();
  ctx.roundRect(68, y, width - 136, 86, 20);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 22px Anuphan, sans-serif';
  ctx.fillText('ยอดชำระสุทธิ', 92, y + 52);

  ctx.fillStyle = '#1D4ED8';
  ctx.font = 'bold 34px Anuphan, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`฿${formatCurrency(booking.total_price)}`, width - 92, y + 54);
  ctx.textAlign = 'left';

  // Footer
  ctx.fillStyle = '#94A3B8';
  ctx.font = '15px Anuphan, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `ขอบคุณที่ใช้บริการ ${shop.shop_name} • ออกเอกสารเมื่อ ${new Date().toLocaleString('th-TH')}`,
    width / 2,
    height - 62,
  );

  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = `receipt-${booking.booking_code}.png`;
  link.click();
}
