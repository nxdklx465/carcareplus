import {
  CAR_TYPE_LABELS,
  PAYMENT_STATUS_META,
  type Booking,
  type PublicShopSettings,
} from '@/types/booking';
import { formatCurrency, formatPhoneDisplay, formatThaiDate } from './date-utils';
import { DEFAULT_SHOP_SETTINGS } from './shop-info';

export function getReceiptDocumentTitle(booking: Booking): string {
  return booking.payment_status === 'paid'
    ? 'ใบเสร็จรับเงิน / ใบส่งมอบรถ'
    : 'ใบยืนยันการจอง / ใบรับรถ';
}

export function getReceiptDateLabel(booking: Booking): string {
  return booking.payment_status === 'paid' ? 'วันที่ออกใบเสร็จ' : 'วันที่นัดหมาย';
}

export function getReceiptTimeRow(booking: Booking): [string, string] {
  if (booking.bay_number) {
    return ['รอบเวลา / ช่องบริการ', `${booking.time_slot} น. (ช่อง ${booking.bay_number})`];
  }
  return ['รอบเวลาที่จอง', `${booking.time_slot} น.`];
}

export function getReceiptVehicleDisplay(booking: Booking): string {
  const carTypeLabel = CAR_TYPE_LABELS[booking.car_type];
  const model = booking.car_model?.trim();
  const plate = booking.license_plate?.trim() || 'ไม่ระบุทะเบียน';
  return `${carTypeLabel}${model ? ` - ${model}` : ''} (${plate})`;
}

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

export async function downloadBookingReceiptPng(
  booking: Booking,
  shop: PublicShopSettings = DEFAULT_SHOP_SETTINGS,
): Promise<void> {
  if (typeof document === 'undefined') return;
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const isPaid = booking.payment_status === 'paid';
  const docTitle = getReceiptDocumentTitle(booking);
  const dateLabel = getReceiptDateLabel(booking);
  const timeRow = getReceiptTimeRow(booking);
  const vehicleDisplay = getReceiptVehicleDisplay(booking);

  const rows: Array<[string, string]> = [
    [dateLabel, formatThaiDate(booking.booking_date, 'long')],
    timeRow,
    ['ชื่อลูกค้า', booking.customer_name],
    ['เบอร์โทรศัพท์', formatPhoneDisplay(booking.customer_phone)],
    ['รถยนต์ / ทะเบียน', vehicleDisplay],
    ['รายการบริการ', booking.service_name],
    ['วิธีชำระเงิน', booking.payment_method === 'promptpay' ? 'สแกนจ่าย PromptPay' : 'เงินสดหน้าร้าน'],
  ];

  if (booking.assigned_staff) {
    rows.push(['ช่างผู้ดูแล', booking.assigned_staff]);
  }
  if (booking.extra_items && booking.extra_items.length > 0) {
    for (const extra of booking.extra_items.slice(0, 4)) {
      rows.push([`+ ${extra.name}`, `฿${formatCurrency(extra.price)}`]);
    }
  }
  if (booking.discount_amount && booking.discount_amount > 0) {
    rows.push([
      `ส่วนลด (${booking.promo_code || 'PROMO'})`,
      `-฿${formatCurrency(booking.discount_amount)}`,
    ]);
  }

  const width = 880;
  const baseRowsHeight = rows.length * 56;
  const height = Math.max(1060, 620 + baseRowsHeight);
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

  // Header
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, 168, 28);
  ctx.clip();
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(cardX, cardY, cardW, 168);
  ctx.restore();
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(cardX, cardY + 138, cardW, 30);

  ctx.fillStyle = '#93C5FD';
  ctx.font = `600 21px ${fontFamily}`;
  ctx.fillText(shop.shop_name, cardX + 40, cardY + 52);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 34px ${fontFamily}`;
  ctx.fillText(docTitle, cardX + 40, cardY + 104);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = `500 17px ${fontFamily}`;
  ctx.fillText(`โทร. ${shop.shop_phone} • ${shop.shop_address.slice(0, 62)}`, cardX + 40, cardY + 142);

  // Payment Status Stamp + Receipt No
  const boxY = cardY + 196;
  ctx.fillStyle = '#F8FAFC';
  drawRoundedRect(ctx, cardX + 40, boxY, cardW - 80, 112, 18);
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = `600 18px ${fontFamily}`;
  ctx.fillText('เลขที่อ้างอิง / รหัสคิว', cardX + 64, boxY + 40);

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 32px ${fontFamily}`;
  ctx.fillText(booking.booking_code, cardX + 64, boxY + 84);

  const payMeta = PAYMENT_STATUS_META[booking.payment_status ?? 'unpaid'];
  ctx.fillStyle = isPaid ? '#DCFCE7' : '#FEF3C7';
  drawRoundedRect(ctx, cardX + cardW - 290, boxY + 28, 226, 56, 14);
  ctx.fill();
  ctx.fillStyle = isPaid ? '#15803D' : '#B45309';
  ctx.font = `700 19px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.fillText(payMeta.label, cardX + cardW - 177, boxY + 63);
  ctx.textAlign = 'left';

  // Details with auto-fit font so full car model + license plate is never cut off
  let y = boxY + 154;
  const maxValueWidth = cardW - 290;
  for (const [label, value] of rows) {
    ctx.fillStyle = '#64748B';
    ctx.font = `500 20px ${fontFamily}`;
    ctx.fillText(label, cardX + 44, y);

    ctx.fillStyle = '#0F172A';
    let fontSize = 21;
    ctx.font = `700 ${fontSize}px ${fontFamily}`;
    while (ctx.measureText(value).width > maxValueWidth && fontSize > 14) {
      fontSize -= 1;
      ctx.font = `700 ${fontSize}px ${fontFamily}`;
    }

    ctx.textAlign = 'right';
    ctx.fillText(value, cardX + cardW - 44, y);
    ctx.textAlign = 'left';

    ctx.strokeStyle = '#F1F5F9';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cardX + 44, y + 18);
    ctx.lineTo(cardX + cardW - 44, y + 18);
    ctx.stroke();

    y += 56;
  }

  // Total Box
  const totalBoxY = cardY + cardH - 180;
  ctx.fillStyle = '#EFF6FF';
  drawRoundedRect(ctx, cardX + 40, totalBoxY, cardW - 80, 92, 18);
  ctx.fill();
  ctx.strokeStyle = '#BFDBFE';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#1E3A8A';
  ctx.font = `700 24px ${fontFamily}`;
  ctx.fillText(isPaid ? 'ยอดชำระสุทธิ' : 'ยอดชำระโดยประมาณ', cardX + 68, totalBoxY + 56);

  ctx.fillStyle = '#1D4ED8';
  ctx.font = `700 38px ${fontFamily}`;
  ctx.textAlign = 'right';
  ctx.fillText(`฿${formatCurrency(booking.total_price)}`, cardX + cardW - 68, totalBoxY + 60);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#64748B';
  ctx.font = `500 17px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.fillText(
    `ขอบคุณที่ใช้บริการ ${shop.shop_name} • โปรดเก็บไว้เป็นหลักฐาน`,
    cardX + cardW / 2,
    cardY + cardH - 36,
  );
  ctx.textAlign = 'left';

  const link = document.createElement('a');
  link.download = `${isPaid ? 'receipt' : 'booking'}-${booking.booking_code}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
