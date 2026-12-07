import { BOOKING_STATUS_META, CAR_TYPE_LABELS, type Booking } from '@/types/booking';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadBookingsCsv(bookings: Booking[], filename: string): void {
  if (typeof document === 'undefined') return;

  const headers = [
    'รหัสคิว',
    'วันที่',
    'เวลา',
    'ชื่อลูกค้า',
    'เบอร์โทร',
    'ทะเบียนรถ',
    'ประเภทรถ',
    'บริการ',
    'ระยะเวลา(นาที)',
    'ยอดเงิน(บาท)',
    'สถานะ',
    'ช่องทาง',
    'หมายเหตุ',
  ];

  const rows = bookings.map((b) => [
    b.booking_code,
    b.booking_date,
    b.time_slot,
    b.customer_name,
    b.customer_phone,
    b.license_plate || '-',
    CAR_TYPE_LABELS[b.car_type],
    b.service_name,
    b.duration_minutes,
    b.total_price,
    BOOKING_STATUS_META[b.status]?.label ?? b.status,
    b.booking_source === 'walkin' ? 'หน้าร้าน/โทรจอง' : 'ออนไลน์',
    b.customer_note ?? '',
  ]);

  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\r\n');

  // Prefix UTF-8 BOM so Microsoft Excel renders Thai text cleanly
  const blob = new Blob([`\uFEFF${csvLines}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
