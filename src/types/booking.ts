export type CarType = 'eco' | 'sedan' | 'suv' | 'pickup_van' | 'motorcycle';

export type BookingStatus = 'pending' | 'washing' | 'completed' | 'cancelled';

export type BookingSource = 'online' | 'walkin';

export type PaymentMethod = 'cash' | 'promptpay';

export type PaymentStatus = 'unpaid' | 'slip_uploaded' | 'paid' | 'rejected';

export type AuditLogCategory =
  | 'payment'
  | 'booking'
  | 'member'
  | 'service'
  | 'settings'
  | 'security';

export type ServiceCategory = 'carcare' | 'accessories';

export type AnnouncementTheme = 'blue' | 'orange' | 'red';

export const SERVICE_CATEGORY_LABELS: Record<ServiceCategory, string> = {
  carcare: 'ล้างรถ / ดูแลสี',
  accessories: 'ประดับยนต์ / ตรวจเช็ก',
};

export interface CarTypeOption {
  id: CarType;
  label: string;
  subtitle: string;
  examples: string;
}

export const CAR_TYPES: CarTypeOption[] = [
  {
    id: 'eco',
    label: 'รถเก๋งเล็ก / Eco Car',
    subtitle: 'ขนาดกะทัดรัด 5 ประตู / ซีดานเล็ก',
    examples: 'Yaris, City, Swift, March, Brio',
  },
  {
    id: 'sedan',
    label: 'รถเก๋งใหญ่ / Sedan',
    subtitle: 'ซีดานขนาดกลาง-ใหญ่',
    examples: 'Civic, Altis, Camry, Accord, EV Sedan',
  },
  {
    id: 'suv',
    label: 'รถ SUV / PPV',
    subtitle: 'รถอเนกประสงค์ยกสูง 5–7 ที่นั่ง',
    examples: 'CR-V, Fortuner, Pajero, HR-V, BYD Atto 3',
  },
  {
    id: 'pickup_van',
    label: 'รถกระบะ / รถตู้',
    subtitle: 'กระบะ 4 ประตู แค็บ และรถตู้ MPV',
    examples: 'Revo, D-Max, Ranger, Alphard, Commuter',
  },
  {
    id: 'motorcycle',
    label: 'รถมอเตอร์ไซค์ / บิ๊กไบค์',
    subtitle: 'มอเตอร์ไซค์ทั่วไป สกู๊ตเตอร์ และบิ๊กไบค์',
    examples: 'Wave, Click, PCX, Forza, Vespa, BigBike',
  },
];

export const CAR_TYPE_LABELS: Record<CarType, string> = {
  eco: 'รถเก๋งเล็ก / Eco Car',
  sedan: 'รถเก๋งใหญ่ / Sedan',
  suv: 'รถ SUV / PPV',
  pickup_van: 'รถกระบะ / รถตู้',
  motorcycle: 'รถมอเตอร์ไซค์ / บิ๊กไบค์',
};

export const ALL_CAR_TYPES: CarType[] = ['motorcycle', 'eco', 'sedan', 'suv', 'pickup_van'];
export const FOUR_WHEEL_CAR_TYPES: CarType[] = ['eco', 'sedan', 'suv', 'pickup_van'];

export interface ServicePackage {
  id: string;
  category: ServiceCategory;
  name: string;
  description: string;
  duration_minutes: number;
  features: string[];
  price_eco: number;
  price_sedan: number;
  price_suv: number;
  price_pickup_van: number;
  price_motorcycle: number;
  allowed_car_types?: CarType[];
  is_active: boolean;
  sort_order: number;
}

export type SlotIntervalMinutes = 30 | 45 | 60 | 90 | 120;

export const ALLOWED_SLOT_INTERVALS: SlotIntervalMinutes[] = [30, 45, 60, 90, 120];

export interface ShopSettings {
  id: number;
  shop_name: string;
  shop_address: string;
  shop_phone: string;
  google_maps_url: string;
  business_hours_text: string;
  open_time: string;
  close_time: string;
  slot_start_time: string;
  slot_end_time: string;
  slot_interval_minutes: SlotIntervalMinutes;
  capacity_per_slot: number;
  max_bookings_per_day?: number;
  closed_weekdays: number[];
  loyalty_enabled: boolean;
  loyalty_target: number;
  promptpay_enabled: boolean;
  promptpay_id: string;
  promptpay_name: string;
  web_push_public_key?: string;
  telegram_enabled?: boolean;
  telegram_bot_token?: string;
  telegram_chat_id?: string;
  vapid_public_key?: string;
  vapid_private_key?: string;
  vapid_subject?: string;
  slip_verify_enabled?: boolean;
  slip_verify_provider?: SlipVerifyProvider;
  slip_verify_endpoint?: string;
  slip_verify_api_key?: string;
  admin_pin?: string | null;
  updated_at?: string;
}

export type AdminRole = 'owner' | 'staff';

export interface AdminSessionInfo {
  role: AdminRole;
  name: string;
  email: string;
}

export type SlipVerifyProvider = 'local' | 'slipok' | 'easyslip' | 'custom';

export type PublicShopSettings = Omit<
  ShopSettings,
  | 'admin_pin'
  | 'telegram_bot_token'
  | 'telegram_chat_id'
  | 'vapid_public_key'
  | 'vapid_private_key'
  | 'vapid_subject'
  | 'slip_verify_api_key'
  | 'slip_verify_endpoint'
>;

export interface StoreAnnouncement {
  id: number;
  message: string;
  is_active: boolean;
  theme: AnnouncementTheme;
  updated_at?: string;
}

export interface ClosedDate {
  id: string;
  closed_date: string;
  reason: string;
  created_at?: string;
}

export interface GalleryItem {
  id: string;
  title: string;
  category: ServiceCategory;
  description: string;
  image_data: string;
  sort_order: number;
  created_at?: string;
}

export interface BookingExtraItem {
  id: string;
  name: string;
  price: number;
}

export interface InspectionPhoto {
  id: string;
  stage: 'before' | 'after';
  url: string;
  note: string;
  created_at: string;
}

export type SlipVerificationStatus =
  | 'verified'
  | 'mismatch'
  | 'duplicate'
  | 'pending_manual'
  | 'error';

export interface SlipVerificationResult {
  status: SlipVerificationStatus;
  provider: SlipVerifyProvider;
  checked_at: string;
  image_hash?: string;
  detected_amount?: number | null;
  amount_matched?: boolean;
  trans_ref?: string;
  sender_name?: string;
  message: string;
}

export interface ShopStaff {
  id: string;
  name: string;
  role: string;
  phone: string;
  commission_rate: number;
  auth_email?: string;
  can_login?: boolean;
  is_active: boolean;
  created_at?: string;
}

export interface BookingReview {
  id: string;
  booking_id?: string | null;
  booking_code: string;
  customer_name: string;
  customer_phone?: string;
  car_model?: string;
  service_name: string;
  rating: number;
  comment: string;
  is_published: boolean;
  created_at: string;
}

export interface Booking {
  id: string;
  booking_code: string;
  customer_name: string;
  customer_phone: string;
  license_plate: string;
  car_model?: string;
  car_type: CarType;
  service_id: string | null;
  service_ids?: string[];
  service_name: string;
  total_price: number;
  duration_minutes: number;
  booking_date: string;
  time_slot: string;
  bay_number?: number | null;
  customer_note?: string;
  admin_note?: string;
  booking_source?: BookingSource;
  payment_method?: PaymentMethod;
  payment_status?: PaymentStatus;
  payment_slip_data?: string;
  paid_at?: string | null;
  promo_code?: string;
  discount_amount?: number;
  wash_pass_id?: string | null;
  assigned_staff?: string;
  extra_items?: BookingExtraItem[];
  inspection_photos?: InspectionPhoto[];
  slip_verification?: SlipVerificationResult | null;
  status: BookingStatus;
  created_at: string;
  updated_at?: string;
}

export interface AuditLogEntry {
  id: string;
  category: AuditLogCategory;
  action: string;
  actor: string;
  target_ref: string;
  summary: string;
  amount: number | null;
  details: Record<string, unknown>;
  created_at: string;
}

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; badgeClass: string }
> = {
  unpaid: {
    label: 'ยังไม่ชำระ',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
  },
  slip_uploaded: {
    label: 'แนบสลิปแล้ว • รอตรวจ',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  paid: {
    label: 'ชำระเงินแล้ว',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  rejected: {
    label: 'สลิปไม่ผ่าน • แนบใหม่',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
  },
};

export interface SavedVehicle {
  id: string;
  nickname: string;
  phone: string;
  car_type: CarType;
  car_model: string;
  license_plate: string;
  updated_at: string;
}

export interface MemberAccount {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  email_verified?: boolean;
  avatar_color: string;
  created_at: string;
}

export interface MemberVehicle {
  id: string;
  member_id: string;
  label: string;
  car_type: CarType;
  car_model: string;
  license_plate: string;
  is_default: boolean;
  created_at: string;
}

export interface TodayLiveSnapshot {
  todayDate: string;
  isClosed: boolean;
  closedReason: string | null;
  capacityPerSlot: number;
  washingCount: number;
  pendingCount: number;
  availableSlotsCount: number;
  nextAvailableSlot: string | null;
}

export type SlotStatus = 'available' | 'full' | 'closed' | 'past';

export interface TimeSlotAvailability {
  time: string;
  bookedCount: number;
  capacity: number;
  remaining: number;
  status: SlotStatus;
}

export interface DailyAvailability {
  date: string;
  isClosed: boolean;
  closedReason: string | null;
  capacityPerSlot: number;
  maxBookingsPerDay?: number;
  dailyBookedCount?: number;
  slotIntervalMinutes: number;
  closedWeekdays: number[];
  slots: TimeSlotAvailability[];
}

export interface AdminBookingsSummary {
  total: number;
  pending: number;
  washing: number;
  completed: number;
  cancelled: number;
  estimatedRevenue: number;
}

export interface LoyaltySummary {
  phone: string;
  completedCount: number;
  target: number;
  currentStamps: number;
  freeWashesEarned: number;
  redeemedCount: number;
  availableFreeWashes: number;
  remainingForFree: number;
}

export interface PromoCode {
  id: string;
  code: string;
  description: string;
  discount_type: 'fixed' | 'percent';
  discount_value: number;
  min_spend: number;
  is_active: boolean;
  usage_count: number;
  created_at?: string;
}

export interface LoyaltyRedemption {
  id: string;
  customer_phone: string;
  points_used: number;
  booking_code: string;
  note: string;
  redeemed_by: string;
  created_at: string;
}

export type ExpenseCategory = 'supplies' | 'utilities' | 'salary' | 'equipment' | 'other';

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  supplies: 'น้ำยา / อุปกรณ์ล้างรถ',
  utilities: 'ค่าน้ำ / ค่าไฟ / ค่าเช่า',
  salary: 'ค่าแรงพนักงาน / ช่าง',
  equipment: 'ซ่อมบำรุงเครื่องมือ',
  other: 'รายจ่ายอื่นๆ',
};

export interface ShopExpense {
  id: string;
  expense_date: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  note: string;
  created_at?: string;
}

export interface QueueBoardItem {
  id: string;
  booking_code: string;
  license_plate: string;
  car_model: string;
  car_type: CarType;
  service_name: string;
  time_slot: string;
  bay_number: number | null;
  assigned_staff: string;
  status: BookingStatus;
}

export interface DailyClosing {
  id: string;
  closing_date: string;
  opening_cash: number;
  cash_sales: number;
  promptpay_sales: number;
  total_expenses: number;
  expected_cash: number;
  actual_cash: number;
  cash_diff: number;
  note: string;
  closed_by: string;
  created_at: string;
}

export interface WashPass {
  id: string;
  customer_name: string;
  customer_phone: string;
  license_plate: string;
  package_name: string;
  total_credits: number;
  used_credits: number;
  price_paid: number;
  expires_at: string | null;
  note: string;
  is_active: boolean;
  created_at: string;
}

export type InventoryCategory = 'chemical' | 'accessory' | 'consumable';

export const INVENTORY_CATEGORY_LABELS: Record<InventoryCategory, string> = {
  accessory: 'อะไหล่ / ประดับยนต์',
  chemical: 'น้ำยา / โฟม / เคลือบสี',
  consumable: 'ผ้า / อุปกรณ์สิ้นเปลือง',
};

export interface InventoryItem {
  id: string;
  name: string;
  sku: string;
  category: InventoryCategory;
  unit: string;
  stock_qty: number;
  min_stock: number;
  unit_price: number;
  cost_price: number;
  updated_at?: string;
}

export interface AnalyticsReport {
  totalBookings: number;
  completedCount: number;
  activeCount: number;
  cancelledCount: number;
  totalRevenue: number;
  avgTicket: number;
  repeatCustomers: number;
  dailySeries: Array<{ date: string; label: string; revenue: number; count: number }>;
  topServices: Array<{ name: string; count: number; revenue: number }>;
  peakSlots: Array<{ slot: string; count: number }>;
  staffStats?: Array<{ name: string; count: number; revenue: number }>;
}

export const BOOKING_STATUS_META: Record<
  BookingStatus,
  {
    label: string;
    description: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  pending: {
    label: 'รอรับบริการ',
    description: 'คิวของคุณได้รับการยืนยันแล้ว กรุณานำรถเข้ามาตามเวลานัดหมาย',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  washing: {
    label: 'กำลังล้าง',
    description: 'ทีมงานกำลังดูแลรถของคุณอยู่',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    dotClass: 'bg-blue-600',
  },
  completed: {
    label: 'เสร็จพร้อมรับรถ',
    description: 'รถเสร็จเรียบร้อยแล้ว สามารถรับรถได้เลยครับ',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-600',
  },
  cancelled: {
    label: 'ยกเลิกคิว',
    description: 'รายการจองนี้ถูกยกเลิกแล้ว',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    dotClass: 'bg-rose-500',
  },
};

export function getServicePrice(service: ServicePackage, carType: CarType): number {
  switch (carType) {
    case 'eco':
      return service.price_eco;
    case 'sedan':
      return service.price_sedan;
    case 'suv':
      return service.price_suv;
    case 'pickup_van':
      return service.price_pickup_van;
    case 'motorcycle':
      return service.price_motorcycle ?? Math.max(60, Math.round(service.price_eco * 0.5));
  }
}

export function isValidCarType(value: string): value is CarType {
  return (
    value === 'eco' ||
    value === 'sedan' ||
    value === 'suv' ||
    value === 'pickup_van' ||
    value === 'motorcycle'
  );
}

export function isServiceAvailableForCarType(
  service: Pick<ServicePackage, 'allowed_car_types'>,
  carType: CarType,
): boolean {
  const allowed = service.allowed_car_types;
  if (!Array.isArray(allowed) || allowed.length === 0) return true;
  return allowed.includes(carType);
}

export function isValidBookingStatus(value: string): value is BookingStatus {
  return value === 'pending' || value === 'washing' || value === 'completed' || value === 'cancelled';
}

export function isValidAnnouncementTheme(value: string): value is AnnouncementTheme {
  return value === 'blue' || value === 'orange' || value === 'red';
}
