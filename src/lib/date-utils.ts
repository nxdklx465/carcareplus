export const TIME_SLOTS = [
  '07:30',
  '08:30',
  '09:30',
  '10:30',
  '11:30',
  '12:30',
  '13:30',
  '14:30',
  '15:30',
  '16:30',
] as const;

export const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

export const THAI_MONTHS_LONG = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

export const THAI_WEEKDAYS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

export const THAI_WEEKDAYS_FULL = [
  'อาทิตย์',
  'จันทร์',
  'อังคาร',
  'พุธ',
  'พฤหัสบดี',
  'ศุกร์',
  'เสาร์',
];

export function isValidTimeString(timeStr: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(timeStr)) return false;
  const [h, m] = timeStr.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function generateTimeSlots(
  startTime: string,
  endTime: string,
  intervalMinutes: number,
): string[] {
  if (!isValidTimeString(startTime) || !isValidTimeString(endTime)) {
    return [...TIME_SLOTS];
  }
  const allowedSteps = [30, 45, 60, 90, 120];
  const step = allowedSteps.includes(intervalMinutes) ? intervalMinutes : 60;
  const startMin = slotToMinutes(startTime);
  const endMin = slotToMinutes(endTime);
  if (startMin > endMin) {
    return [...TIME_SLOTS];
  }

  const slots: string[] = [];
  for (let current = startMin; current <= endMin && slots.length < 48; current += step) {
    const h = String(Math.floor(current / 60)).padStart(2, '0');
    const m = String(current % 60).padStart(2, '0');
    slots.push(`${h}:${m}`);
  }
  return slots.length > 0 ? slots : [...TIME_SLOTS];
}

export function getBangkokNowParts(): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  dateStr: string;
} {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(new Date());
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour === '24' ? '0' : map.hour);
  const minute = Number(map.minute);
  const dateStr = `${map.year}-${map.month}-${map.day}`;

  return { year, month, day, hour, minute, dateStr };
}

export function getTodayBangkok(): string {
  return getBangkokNowParts().dateStr;
}

export function getCurrentMinutesBangkok(): number {
  const { hour, minute } = getBangkokNowParts();
  return hour * 60 + minute;
}

export function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  const [year, month, day] = dateStr.split('-').map(Number);
  return { year, month, day };
}

export function addDays(dateStr: string, days: number): string {
  const { year, month, day } = parseDateParts(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekdayIndex(dateStr: string): number {
  const { year, month, day } = parseDateParts(dateStr);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function isPastDateBangkok(dateStr: string): boolean {
  return dateStr < getTodayBangkok();
}

export function slotToMinutes(timeSlot: string): number {
  const [h, m] = timeSlot.split(':').map(Number);
  return h * 60 + m;
}

export function isPastSlotBangkok(dateStr: string, timeSlot: string): boolean {
  const today = getTodayBangkok();
  if (dateStr < today) return true;
  if (dateStr > today) return false;
  // Require at least 15 minutes lead time before slot start
  return slotToMinutes(timeSlot) <= getCurrentMinutesBangkok() + 15;
}

export function formatThaiDate(dateStr: string, style: 'short' | 'long' = 'long'): string {
  if (!isValidDateString(dateStr)) return dateStr;
  const { year, month, day } = parseDateParts(dateStr);
  const beYear = year + 543;
  const weekday = THAI_WEEKDAYS_SHORT[getWeekdayIndex(dateStr)];

  if (style === 'short') {
    return `${weekday} ${day} ${THAI_MONTHS_SHORT[month - 1]} ${beYear}`;
  }
  return `วัน${getFullWeekdayThai(getWeekdayIndex(dateStr))}ที่ ${day} ${THAI_MONTHS_LONG[month - 1]} ${beYear}`;
}

function getFullWeekdayThai(index: number): string {
  const names = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  return names[index] ?? '';
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('th-TH').format(amount);
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function isValidThaiPhone(phone: string): boolean {
  const digits = normalizePhone(phone);
  return /^0\d{8,9}$/.test(digits);
}

export function formatPhoneDisplay(phone: string): string {
  const digits = normalizePhone(phone);
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 9) {
    return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5)}`;
  }
  return phone;
}

export function generateBookingCode(dateStr: string): string {
  const mmdd = dateStr.slice(5, 7) + dateStr.slice(8, 10);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `CC-${mmdd}-${rand}`;
}

export function canCustomerCancelBooking(bookingDate: string, timeSlot: string): boolean {
  if (!isValidDateString(bookingDate) || !isValidTimeString(timeSlot)) return false;
  const today = getTodayBangkok();
  if (bookingDate < today) return false;
  if (bookingDate > today) return true;
  return slotToMinutes(timeSlot) - getCurrentMinutesBangkok() >= 120;
}

export function getDateRangeBangkok(preset: 'today' | '7d' | 'month' | 'all'): {
  fromDate: string | null;
  toDate: string;
} {
  const today = getTodayBangkok();
  if (preset === 'today') {
    return { fromDate: today, toDate: today };
  }
  if (preset === '7d') {
    return { fromDate: addDays(today, -6), toDate: today };
  }
  if (preset === 'month') {
    return { fromDate: `${today.slice(0, 7)}-01`, toDate: today };
  }
  return { fromDate: null, toDate: today };
}
