import type { Booking, PublicShopSettings } from '@/types/booking';
import { formatCurrency } from './date-utils';

/**
 * Convert Bangkok local date (YYYY-MM-DD) + time (HH:mm) to UTC compact format YYYYMMDDTHHMMSSZ
 * for Google Calendar & standard .ics calendar files.
 */
function toUtcCalendarStamp(dateStr: string, timeStr: string, addMinutes = 0): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  // Asia/Bangkok is UTC+7 (no DST)
  const utcMs = Date.UTC(y, (m || 1) - 1, d || 1, (hh || 0) - 7, (mm || 0) + addMinutes, 0);
  const dt = new Date(utcMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}` +
    `T${pad(dt.getUTCHours())}${pad(dt.getUTCMinutes())}00Z`
  );
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildGoogleCalendarUrl(booking: Booking, shop: PublicShopSettings): string {
  const start = toUtcCalendarStamp(booking.booking_date, booking.time_slot, 0);
  const end = toUtcCalendarStamp(
    booking.booking_date,
    booking.time_slot,
    Math.max(30, booking.duration_minutes || 45),
  );
  const title = `นัดล้างรถ: ${booking.service_name} (${shop.shop_name})`;
  const details = [
    `รหัสคิว: ${booking.booking_code}`,
    `บริการ: ${booking.service_name}`,
    booking.license_plate ? `ทะเบียน: ${booking.license_plate}` : '',
    `ค่าบริการโดยประมาณ: ฿${formatCurrency(booking.total_price)}`,
    `โทรร้าน: ${shop.shop_phone}`,
    shop.google_maps_url ? `แผนที่: ${shop.google_maps_url}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${start}/${end}`,
    details,
    location: shop.shop_address || shop.shop_name,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Download an .ics file (works natively on iPhone/iPad Calendar, Android, Outlook, Mac)
 * with a built-in 30-minute prior reminder alarm.
 */
export function downloadBookingIcsFile(booking: Booking, shop: PublicShopSettings): void {
  if (typeof window === 'undefined') return;
  const start = toUtcCalendarStamp(booking.booking_date, booking.time_slot, 0);
  const end = toUtcCalendarStamp(
    booking.booking_date,
    booking.time_slot,
    Math.max(30, booking.duration_minutes || 45),
  );
  const nowStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

  const summary = `นัดล้างรถ: ${booking.service_name} (${shop.shop_name})`;
  const description = [
    `รหัสคิว: ${booking.booking_code}`,
    `บริการ: ${booking.service_name}`,
    booking.license_plate ? `ทะเบียนรถ: ${booking.license_plate}` : '',
    `ค่าบริการโดยประมาณ: ${formatCurrency(booking.total_price)} บาท`,
    `โทรร้าน: ${shop.shop_phone}`,
    shop.google_maps_url ? `แผนที่: ${shop.google_maps_url}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LekCarCare+//Booking//TH',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${booking.booking_code}@lekcarcare.local`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `LOCATION:${escapeIcsText(shop.shop_address || shop.shop_name)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`อีก 30 นาทีถึงเวลานัดล้างรถที่ ${shop.shop_name} (${booking.booking_code})`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `carcare-${booking.booking_code}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
