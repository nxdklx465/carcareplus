import QRCode from 'qrcode';
import type { PublicShopSettings } from '@/types/booking';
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

export function getPublicBookingUrl(): string {
  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${basePath}/`;
  }
  return 'https://nxdklx465.github.io/carcareplus/';
}

export async function downloadShopQrPosterPng(
  shop: PublicShopSettings = DEFAULT_SHOP_SETTINGS,
  bookingUrl?: string,
): Promise<void> {
  if (typeof document === 'undefined') return;
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const targetUrl = bookingUrl || getPublicBookingUrl();
  const width = 1200;
  const height = 1680;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const fontFamily = '"Anuphan", "Noto Sans Thai", system-ui, sans-serif';

  // Background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Outer card
  const cardX = 64;
  const cardY = 64;
  const cardW = width - 128;
  const cardH = height - 128;

  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.fill();

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.stroke();

  // Deep Cobalt header
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, 300, 40);
  ctx.clip();
  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(cardX, cardY, cardW, 300);
  ctx.restore();
  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(cardX, cardY + 240, cardW, 60);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#DBEAFE';
  ctx.font = `600 30px ${fontFamily}`;
  ctx.fillText('สแกนจองคิวล้างรถ & ประดับยนต์ออนไลน์', width / 2, cardY + 94);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 52px ${fontFamily}`;
  ctx.fillText(shop.shop_name, width / 2, cardY + 178);

  ctx.fillStyle = '#E0E7FF';
  ctx.font = `500 28px ${fontFamily}`;
  ctx.fillText(shop.business_hours_text, width / 2, cardY + 240);

  // QR Container Box
  const qrSize = 560;
  const qrBoxSize = 640;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = cardY + 370;

  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 32);
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 3;
  ctx.stroke();

  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, targetUrl, {
    width: qrSize,
    margin: 1,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
  ctx.drawImage(qrCanvas, (width - qrSize) / 2, qrBoxY + (qrBoxSize - qrSize) / 2, qrSize, qrSize);

  // Instructions
  ctx.fillStyle = '#0F172A';
  ctx.font = `700 40px ${fontFamily}`;
  ctx.fillText('ไม่ต้องรอคิวนาน • เช็กสถานะรถได้ทันที', width / 2, qrBoxY + qrBoxSize + 86);

  ctx.fillStyle = '#475569';
  ctx.font = `500 28px ${fontFamily}`;
  ctx.fillText('เปิดกล้องมือถือสแกน QR Code ด้านบนเพื่อจองคิวหรือดูคิวว่าง', width / 2, qrBoxY + qrBoxSize + 144);

  // URL pill
  ctx.fillStyle = '#EFF6FF';
  drawRoundedRect(ctx, cardX + 110, qrBoxY + qrBoxSize + 185, cardW - 220, 68, 18);
  ctx.fill();
  ctx.fillStyle = '#1D4ED8';
  ctx.font = `600 26px ${fontFamily}`;
  ctx.fillText(targetUrl, width / 2, qrBoxY + qrBoxSize + 229);

  // Footer contact block
  ctx.fillStyle = '#64748B';
  ctx.font = `500 26px ${fontFamily}`;
  ctx.fillText(shop.shop_address, width / 2, cardY + cardH - 134);

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 42px ${fontFamily}`;
  ctx.fillText(`โทร. ${shop.shop_phone}`, width / 2, cardY + cardH - 64);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = 'lek-carcare-qr-poster.png';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
