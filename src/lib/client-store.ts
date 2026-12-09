import type {
  AdminBookingsSummary,
  AnalyticsReport,
  AnnouncementTheme,
  Booking,
  BookingExtraItem,
  BookingReview,
  BookingSource,
  BookingStatus,
  CarType,
  ClosedDate,
  DailyAvailability,
  ExpenseCategory,
  GalleryItem,
  InspectionPhoto,
  LoyaltyRedemption,
  LoyaltySummary,
  PaymentMethod,
  PaymentStatus,
  PromoCode,
  PublicShopSettings,
  ServiceCategory,
  ServicePackage,
  ShopExpense,
  ShopSettings,
  ShopStaff,
  SlipVerificationResult,
  SlipVerifyProvider,
  StoreAnnouncement,
  TimeSlotAvailability,
  TodayLiveSnapshot,
} from '@/types/booking';
import {
  ALL_CAR_TYPES,
  ALLOWED_SLOT_INTERVALS,
  getServicePrice,
  isServiceAvailableForCarType,
  isValidAnnouncementTheme,
  isValidCarType,
  type SlotIntervalMinutes,
} from '@/types/booking';
import {
  THAI_MONTHS_SHORT,
  THAI_WEEKDAYS_FULL,
  canCustomerCancelBooking,
  generateBookingCode,
  generateTimeSlots,
  getDateRangeBangkok,
  getTodayBangkok,
  getWeekdayIndex,
  isPastDateBangkok,
  isPastSlotBangkok,
  isValidDateString,
  isValidTimeString,
  normalizePhone,
  parseDateParts,
  slotToMinutes,
} from './date-utils';
import { createInitialDemoState, INITIAL_SERVICES, type DemoStoreState } from './demo-seed';
import { DEFAULT_ANNOUNCEMENT, DEFAULT_SHOP_SETTINGS } from './shop-info';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';
import { recordAuditLog } from './audit-store';
import { formatBookingTelegramMessage, sendTelegramMessage } from './telegram';

const LOCAL_STORAGE_KEY = 'lek_carcare_demo_store_v2';
const ADMIN_SESSION_KEY = 'lek_carcare_admin_session_v1';
const ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 12;
const DEFAULT_FALLBACK_PIN = '123456';

const MISSING_SCHEMA_MESSAGE =
  'กรุณานำไฟล์ database.sql ล่าสุดไปรันใน Supabase SQL Editor เพื่อเปิดใช้งานตาราง/คอลัมน์ใหม่นี้';

let memoryDemoStore: DemoStoreState | null = null;

// Short-TTL in-memory cache with in-flight request deduplication for snappy page loads
const CACHE_TTL_MS = 15_000;
const responseCache = new Map<string, { value: unknown; expiresAt: number }>();
const inflightRequests = new Map<string, Promise<unknown>>();

function cachedFetch<T>(key: string, loader: () => Promise<T>, ttlMs = CACHE_TTL_MS): Promise<T> {
  const now = Date.now();
  const hit = responseCache.get(key);
  if (hit && hit.expiresAt > now) {
    return Promise.resolve(hit.value as T);
  }
  const existing = inflightRequests.get(key);
  if (existing) {
    return existing as Promise<T>;
  }
  const promise = loader()
    .then((result) => {
      responseCache.set(key, { value: result, expiresAt: Date.now() + ttlMs });
      inflightRequests.delete(key);
      return result;
    })
    .catch((err) => {
      inflightRequests.delete(key);
      throw err;
    });
  inflightRequests.set(key, promise);
  return promise;
}

function invalidateCache(key?: string): void {
  if (!key) {
    responseCache.clear();
    return;
  }
  responseCache.delete(key);
}

function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function randomHex4(): string {
  return Math.floor(0x10000000 + Math.random() * 0xefffffff)
    .toString(16)
    .slice(0, 8);
}

function loadDemoStore(): DemoStoreState {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DemoStoreState>;
        if (parsed && Array.isArray(parsed.services) && Array.isArray(parsed.bookings)) {
          const defaults = createInitialDemoState();
          const hydrated: DemoStoreState = {
            services: parsed.services,
            shop_settings: {
              ...DEFAULT_SHOP_SETTINGS,
              ...(parsed.shop_settings ?? {}),
            },
            announcement: {
              ...DEFAULT_ANNOUNCEMENT,
              ...(parsed.announcement ?? {}),
            },
            closed_dates: Array.isArray(parsed.closed_dates) ? parsed.closed_dates : [],
            gallery_items: Array.isArray(parsed.gallery_items) ? parsed.gallery_items : [],
            bookings: parsed.bookings,
          };
          if (!Array.isArray(hydrated.shop_settings.closed_weekdays)) {
            hydrated.shop_settings.closed_weekdays = defaults.shop_settings.closed_weekdays;
          }
          memoryDemoStore = hydrated;
          return hydrated;
        }
      }
    } catch {
      // Ignore storage error
    }
  }

  if (!memoryDemoStore) {
    memoryDemoStore = createInitialDemoState();
    saveDemoStore(memoryDemoStore);
  }
  return memoryDemoStore;
}

function saveDemoStore(state: DemoStoreState): void {
  memoryDemoStore = state;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
      window.dispatchEvent(new Event('lek-carcare-bookings-change'));
    } catch {
      // Ignore quota errors
    }
  }
}

export function getDataMode(): 'supabase' | 'demo' {
  return isSupabaseConfigured() ? 'supabase' : 'demo';
}

function isMissingTableError(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code === 'PGRST205' || error.code === '42P01') return true;
  const msg = error.message ?? '';
  return msg.includes('Could not find the table') || msg.includes('does not exist');
}

function isMissingColumnError(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code === 'PGRST204' || error.code === '42703') return true;
  const msg = error.message ?? '';
  return msg.includes('Could not find the') && msg.includes('column');
}

export async function isSupabaseSchemaReady(): Promise<boolean> {
  if (!isSupabaseConfigured()) return true;
  try {
    const supabase = getSupabaseClient();
    const [svcRes, annRes] = await Promise.all([
      supabase.from('services').select('id').limit(1),
      supabase.from('announcements').select('id').limit(1),
    ]);
    if (isMissingTableError(svcRes.error) || isMissingTableError(annRes.error)) {
      return false;
    }
    return !svcRes.error && !annRes.error;
  } catch {
    return false;
  }
}

function normalizeServiceRow(row: Record<string, unknown>): ServicePackage {
  const rawFeatures = row.features;
  const features = Array.isArray(rawFeatures)
    ? rawFeatures.map((item) => String(item))
    : typeof rawFeatures === 'string'
      ? (JSON.parse(rawFeatures) as string[])
      : [];

  const rawCategory = String(row.category ?? '');
  const id = String(row.id);
  const category: ServiceCategory =
    rawCategory === 'accessories' || id.startsWith('acc-') ? 'accessories' : 'carcare';

  return {
    id,
    category,
    name: String(row.name),
    description: String(row.description ?? ''),
    duration_minutes: Number(row.duration_minutes ?? 60),
    features,
    price_eco: Number(row.price_eco ?? 0),
    price_sedan: Number(row.price_sedan ?? 0),
    price_suv: Number(row.price_suv ?? 0),
    price_pickup_van: Number(row.price_pickup_van ?? 0),
    price_motorcycle:
      row.price_motorcycle !== undefined && row.price_motorcycle !== null
        ? Number(row.price_motorcycle)
        : 80,
    allowed_car_types: Array.isArray(row.allowed_car_types)
      ? row.allowed_car_types.map((t) => String(t)).filter(isValidCarType)
      : [...ALL_CAR_TYPES],
    is_active: Boolean(row.is_active ?? true),
    sort_order: Number(row.sort_order ?? 0),
  };
}

function normalizeBookingRow(row: Record<string, unknown>): Booking {
  const rawIds = row.service_ids;
  const service_ids = Array.isArray(rawIds)
    ? rawIds.map((item) => String(item))
    : row.service_id
      ? [String(row.service_id)]
      : [];

  return {
    id: String(row.id),
    booking_code: String(row.booking_code),
    customer_name: String(row.customer_name),
    customer_phone: String(row.customer_phone),
    license_plate: String(row.license_plate ?? ''),
    car_model: String(row.car_model ?? ''),
    car_type: String(row.car_type) as CarType,
    service_id: row.service_id ? String(row.service_id) : null,
    service_ids,
    service_name: String(row.service_name),
    total_price: Number(row.total_price ?? 0),
    duration_minutes: Number(row.duration_minutes ?? 60),
    booking_date: String(row.booking_date),
    time_slot: String(row.time_slot),
    bay_number:
      row.bay_number !== null && row.bay_number !== undefined ? Number(row.bay_number) : null,
    customer_note: String(row.customer_note ?? ''),
    admin_note: String(row.admin_note ?? ''),
    booking_source: row.booking_source === 'walkin' ? 'walkin' : 'online',
    payment_method: row.payment_method === 'promptpay' ? 'promptpay' : 'cash',
    payment_status:
      row.payment_status === 'paid' ||
        row.payment_status === 'slip_uploaded' ||
        row.payment_status === 'rejected'
        ? (row.payment_status as PaymentStatus)
        : 'unpaid',
    payment_slip_data: String(row.payment_slip_data ?? ''),
    paid_at: row.paid_at ? String(row.paid_at) : null,
    promo_code: String(row.promo_code ?? ''),
    discount_amount: Number(row.discount_amount ?? 0),
    wash_pass_id: row.wash_pass_id ? String(row.wash_pass_id) : null,
    assigned_staff: String(row.assigned_staff ?? ''),
    extra_items: Array.isArray(row.extra_items)
      ? (row.extra_items as BookingExtraItem[])
      : [],
    inspection_photos: Array.isArray(row.inspection_photos)
      ? (row.inspection_photos as InspectionPhoto[])
      : [],
    slip_verification:
      row.slip_verification && typeof row.slip_verification === 'object'
        ? (row.slip_verification as SlipVerificationResult)
        : null,
    status: String(row.status) as BookingStatus,
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function normalizeClosedWeekdays(raw: unknown): number[] {
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(
        raw
          .map((n) => Number(n))
          .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6),
      ),
    ).sort((a, b) => a - b);
  }
  if (typeof raw === 'string') {
    try {
      return normalizeClosedWeekdays(JSON.parse(raw));
    } catch {
      return [...DEFAULT_SHOP_SETTINGS.closed_weekdays];
    }
  }
  return [...DEFAULT_SHOP_SETTINGS.closed_weekdays];
}

function normalizeShopSettingsRow(row: Record<string, unknown> | null | undefined): ShopSettings {
  if (!row) {
    return { ...DEFAULT_SHOP_SETTINGS, admin_pin: null };
  }

  const intervalRaw = Number(row.slot_interval_minutes ?? DEFAULT_SHOP_SETTINGS.slot_interval_minutes);
  const slotInterval: SlotIntervalMinutes = ALLOWED_SLOT_INTERVALS.includes(
    intervalRaw as SlotIntervalMinutes,
  )
    ? (intervalRaw as SlotIntervalMinutes)
    : 60;

  return {
    id: 1,
    shop_name: String(row.shop_name ?? DEFAULT_SHOP_SETTINGS.shop_name),
    shop_address: String(row.shop_address ?? DEFAULT_SHOP_SETTINGS.shop_address),
    shop_phone: String(row.shop_phone ?? DEFAULT_SHOP_SETTINGS.shop_phone),
    google_maps_url: String(row.google_maps_url ?? DEFAULT_SHOP_SETTINGS.google_maps_url),
    business_hours_text: String(
      row.business_hours_text ?? DEFAULT_SHOP_SETTINGS.business_hours_text,
    ),
    open_time: String(row.open_time ?? DEFAULT_SHOP_SETTINGS.open_time),
    close_time: String(row.close_time ?? DEFAULT_SHOP_SETTINGS.close_time),
    slot_start_time: String(row.slot_start_time ?? DEFAULT_SHOP_SETTINGS.slot_start_time),
    slot_end_time: String(row.slot_end_time ?? DEFAULT_SHOP_SETTINGS.slot_end_time),
    slot_interval_minutes: slotInterval,
    capacity_per_slot: Number(row.capacity_per_slot ?? DEFAULT_SHOP_SETTINGS.capacity_per_slot),
    max_bookings_per_day: Math.max(0, Math.round(Number(row.max_bookings_per_day ?? 0))),
    closed_weekdays:
      row.closed_weekdays !== undefined
        ? normalizeClosedWeekdays(row.closed_weekdays)
        : [...DEFAULT_SHOP_SETTINGS.closed_weekdays],
    loyalty_enabled:
      row.loyalty_enabled !== undefined ? Boolean(row.loyalty_enabled) : true,
    loyalty_target: Number(row.loyalty_target ?? 10),
    promptpay_enabled:
      row.promptpay_enabled !== undefined ? Boolean(row.promptpay_enabled) : true,
    promptpay_id: String(row.promptpay_id ?? DEFAULT_SHOP_SETTINGS.promptpay_id),
    promptpay_name: String(row.promptpay_name ?? DEFAULT_SHOP_SETTINGS.promptpay_name),
    web_push_public_key: String(row.web_push_public_key ?? row.vapid_public_key ?? ''),
    telegram_enabled: Boolean(row.telegram_enabled ?? false),
    telegram_bot_token: String(row.telegram_bot_token ?? ''),
    telegram_chat_id: String(row.telegram_chat_id ?? ''),
    vapid_public_key: String(row.vapid_public_key ?? row.web_push_public_key ?? ''),
    vapid_private_key: String(row.vapid_private_key ?? ''),
    vapid_subject: String(row.vapid_subject ?? 'mailto:admin@carcare.local'),
    slip_verify_enabled: Boolean(row.slip_verify_enabled ?? false),
    slip_verify_provider:
      row.slip_verify_provider === 'slipok' ||
        row.slip_verify_provider === 'easyslip' ||
        row.slip_verify_provider === 'custom'
        ? (row.slip_verify_provider as SlipVerifyProvider)
        : 'local',
    slip_verify_endpoint: String(row.slip_verify_endpoint ?? ''),
    slip_verify_api_key: String(row.slip_verify_api_key ?? ''),
    admin_pin: row.admin_pin ? String(row.admin_pin) : null,
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export function stripSecretSettings(settings: ShopSettings): PublicShopSettings {
  const {
    admin_pin: _pin,
    telegram_bot_token: _tok,
    telegram_chat_id: _chat,
    vapid_public_key: _vpub,
    vapid_private_key: _vpriv,
    vapid_subject: _vsub,
    slip_verify_api_key: _skey,
    slip_verify_endpoint: _sep,
    ...publicFields
  } = settings;
  void _pin;
  void _tok;
  void _chat;
  void _vpub;
  void _vpriv;
  void _vsub;
  void _skey;
  void _sep;
  return publicFields;
}

// ============================================================================
// Services CRUD
// ============================================================================

export async function listAllServices(): Promise<ServicePackage[]> {
  return cachedFetch('services', async () => {
    if (isSupabaseConfigured()) {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('services')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });

      if (error) {
        if (isMissingTableError(error)) return INITIAL_SERVICES;
        throw new Error(`ไม่สามารถโหลดแพ็กเกจบริการได้: ${error.message}`);
      }
      return (data ?? []).map((row) => normalizeServiceRow(row as Record<string, unknown>));
    }

    const store = loadDemoStore();
    return [...store.services].sort((a, b) => a.sort_order - b.sort_order);
  });
}

export async function listActiveServices(): Promise<ServicePackage[]> {
  const all = await listAllServices();
  return all.filter((s) => s.is_active);
}

export interface ServiceMutationInput {
  category: ServiceCategory;
  name: string;
  description: string;
  duration_minutes: number;
  features: string[];
  price_eco: number;
  price_sedan: number;
  price_suv: number;
  price_pickup_van: number;
  price_motorcycle?: number;
  allowed_car_types?: CarType[];
  is_active?: boolean;
}

function validateServiceInput(input: Partial<ServiceMutationInput>, requireAll: boolean) {
  if (requireAll || input.name !== undefined) {
    const name = String(input.name ?? '').trim();
    if (!name || name.length > 100) {
      throw new Error('กรุณากรอกชื่อบริการ (ไม่เกิน 100 ตัวอักษร)');
    }
  }
  if (requireAll || input.duration_minutes !== undefined) {
    const dur = Number(input.duration_minutes);
    if (!Number.isFinite(dur) || dur < 5 || dur > 600) {
      throw new Error('ระยะเวลาบริการต้องอยู่ระหว่าง 5 ถึง 600 นาที');
    }
  }
  const priceFields = [
    'price_eco',
    'price_sedan',
    'price_suv',
    'price_pickup_van',
    'price_motorcycle',
  ] as const;
  for (const field of priceFields) {
    if ((requireAll && field !== 'price_motorcycle') || input[field] !== undefined) {
      const val = Number(input[field]);
      if (!Number.isFinite(val) || val < 0 || val > 100000) {
        throw new Error('ราคาบริการต้องเป็นตัวเลขตั้งแต่ 0 บาทขึ้นไป');
      }
    }
  }
  if (input.allowed_car_types !== undefined) {
    const valid = input.allowed_car_types.filter(isValidCarType);
    if (valid.length === 0) {
      throw new Error('กรุณาเลือกประเภทรถที่เปิดให้บริการอย่างน้อย 1 ประเภท');
    }
  }
}

export async function createService(input: ServiceMutationInput): Promise<ServicePackage> {
  validateServiceInput(input, true);

  const all = await listAllServices();
  const maxOrder = all.reduce((acc, item) => Math.max(acc, item.sort_order), 0);
  const prefix = input.category === 'accessories' ? 'acc-' : 'svc-';
  const id = `${prefix}${randomHex4()}`;

  const cleanPayload: ServicePackage = {
    id,
    category: input.category === 'accessories' ? 'accessories' : 'carcare',
    name: input.name.trim(),
    description: input.description.trim(),
    duration_minutes: Math.round(input.duration_minutes),
    features: input.features.map((f) => f.trim()).filter(Boolean),
    price_eco: Math.round(input.price_eco),
    price_sedan: Math.round(input.price_sedan),
    price_suv: Math.round(input.price_suv),
    price_pickup_van: Math.round(input.price_pickup_van),
    price_motorcycle: Math.round(input.price_motorcycle ?? 80),
    allowed_car_types:
      input.allowed_car_types && input.allowed_car_types.length > 0
        ? Array.from(new Set(input.allowed_car_types.filter(isValidCarType)))
        : [...ALL_CAR_TYPES],
    is_active: input.is_active ?? true,
    sort_order: maxOrder + 1,
  };

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    let { data, error } = await supabase
      .from('services')
      .insert(cleanPayload)
      .select()
      .single();

    if (error && isMissingColumnError(error)) {
      const { allowed_car_types: _act, ...withoutAllowed } = cleanPayload;
      void _act;
      const retry1 = await supabase.from('services').insert(withoutAllowed).select().single();
      data = retry1.data;
      error = retry1.error;
      if (error && isMissingColumnError(error)) {
        const { price_motorcycle: _pm, ...legacyPayload } = withoutAllowed;
        void _pm;
        const retry2 = await supabase.from('services').insert(legacyPayload).select().single();
        data = retry2.data;
        error = retry2.error;
      }
    }

    if (error) {
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`เพิ่มบริการไม่สำเร็จ: ${error.message}`);
    }
    invalidateCache('services');
    const created = normalizeServiceRow(data as Record<string, unknown>);
    void recordAuditLog({
      category: 'service',
      action: 'service_created',
      actor: 'เจ้าของร้าน',
      targetRef: created.id,
      summary: `เพิ่มบริการใหม่ "${created.name}" (฿${created.price_eco}/${created.price_sedan}/${created.price_suv}/${created.price_pickup_van})`,
      amount: created.price_sedan,
    });
    return created;
  }

  const store = loadDemoStore();
  store.services.push(cleanPayload);
  saveDemoStore(store);
  invalidateCache('services');
  void recordAuditLog({
    category: 'service',
    action: 'service_created',
    actor: 'เจ้าของร้าน',
    targetRef: cleanPayload.id,
    summary: `เพิ่มบริการใหม่ "${cleanPayload.name}"`,
    amount: cleanPayload.price_sedan,
  });
  return cleanPayload;
}

export async function updateService(
  id: string,
  patch: Partial<ServiceMutationInput>,
): Promise<ServicePackage> {
  validateServiceInput(patch, false);

  const updates: Record<string, unknown> = {};
  if (patch.category !== undefined) {
    updates.category = patch.category === 'accessories' ? 'accessories' : 'carcare';
  }
  if (patch.name !== undefined) updates.name = patch.name.trim();
  if (patch.description !== undefined) updates.description = patch.description.trim();
  if (patch.duration_minutes !== undefined) {
    updates.duration_minutes = Math.round(patch.duration_minutes);
  }
  if (patch.features !== undefined) {
    updates.features = patch.features.map((f) => f.trim()).filter(Boolean);
  }
  if (patch.price_eco !== undefined) updates.price_eco = Math.round(patch.price_eco);
  if (patch.price_sedan !== undefined) updates.price_sedan = Math.round(patch.price_sedan);
  if (patch.price_suv !== undefined) updates.price_suv = Math.round(patch.price_suv);
  if (patch.price_pickup_van !== undefined) {
    updates.price_pickup_van = Math.round(patch.price_pickup_van);
  }
  if (patch.price_motorcycle !== undefined) {
    updates.price_motorcycle = Math.round(patch.price_motorcycle);
  }
  if (patch.allowed_car_types !== undefined) {
    updates.allowed_car_types = Array.from(
      new Set(patch.allowed_car_types.filter(isValidCarType)),
    );
  }
  if (patch.is_active !== undefined) updates.is_active = Boolean(patch.is_active);

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    let { data, error } = await supabase
      .from('services')
      .update(updates)
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error && isMissingColumnError(error)) {
      const { allowed_car_types: _act, ...withoutAllowed } = updates;
      void _act;
      const retry1 = await supabase
        .from('services')
        .update(withoutAllowed)
        .eq('id', id)
        .select()
        .maybeSingle();
      data = retry1.data;
      error = retry1.error;
      if (error && isMissingColumnError(error)) {
        const { price_motorcycle: _pm, ...legacyUpdates } = withoutAllowed;
        void _pm;
        const retry2 = await supabase
          .from('services')
          .update(legacyUpdates)
          .eq('id', id)
          .select()
          .maybeSingle();
        data = retry2.data;
        error = retry2.error;
      }
    }

    if (error) {
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`แก้ไขบริการไม่สำเร็จ: ${error.message}`);
    }
    if (!data) {
      throw new Error('ไม่พบบริการที่ต้องการแก้ไข');
    }
    invalidateCache('services');
    const updated = normalizeServiceRow(data as Record<string, unknown>);
    void recordAuditLog({
      category: 'service',
      action: 'service_updated',
      actor: 'เจ้าของร้าน',
      targetRef: updated.id,
      summary: `แก้ไขบริการ "${updated.name}" (฿${updated.price_eco}/${updated.price_sedan}/${updated.price_suv}/${updated.price_pickup_van})`,
      amount: updated.price_sedan,
      details: updates,
    });
    return updated;
  }

  const store = loadDemoStore();
  const idx = store.services.findIndex((s) => s.id === id);
  if (idx < 0) {
    throw new Error('ไม่พบบริการที่ต้องการแก้ไข');
  }

  store.services[idx] = {
    ...store.services[idx],
    ...(updates as Partial<ServicePackage>),
  };
  saveDemoStore(store);
  invalidateCache('services');
  return store.services[idx];
}

export async function deleteService(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('services').delete().eq('id', id);
    if (error) {
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`ลบบริการไม่สำเร็จ: ${error.message}`);
    }
    invalidateCache('services');
    void recordAuditLog({
      category: 'service',
      action: 'service_deleted',
      actor: 'เจ้าของร้าน',
      targetRef: id,
      summary: `ลบบริการรหัส ${id}`,
    });
    return;
  }

  const store = loadDemoStore();
  const before = store.services.length;
  store.services = store.services.filter((s) => s.id !== id);
  if (store.services.length === before) {
    throw new Error('ไม่พบบริการที่ต้องการลบ');
  }
  saveDemoStore(store);
  invalidateCache('services');
}

// ============================================================================
// Shop Settings & Admin PIN
// ============================================================================

const PUBLIC_SHOP_COLUMNS =
  'id, shop_name, shop_address, shop_phone, google_maps_url, business_hours_text, open_time, close_time, slot_start_time, slot_end_time, slot_interval_minutes, capacity_per_slot, max_bookings_per_day, closed_weekdays, loyalty_enabled, loyalty_target, promptpay_enabled, promptpay_id, promptpay_name, web_push_public_key, updated_at';

const PUBLIC_SHOP_COLUMNS_LEGACY =
  'id, shop_name, shop_address, shop_phone, google_maps_url, business_hours_text, open_time, close_time, slot_start_time, slot_end_time, slot_interval_minutes, capacity_per_slot, closed_weekdays, loyalty_enabled, loyalty_target, promptpay_enabled, promptpay_id, promptpay_name, web_push_public_key, updated_at';

export async function getShopSettings(): Promise<ShopSettings> {
  return cachedFetch('shop_settings', async () => {
    if (isSupabaseConfigured()) {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('shop_settings')
        .select(PUBLIC_SHOP_COLUMNS)
        .eq('id', 1)
        .maybeSingle();

      if (error) {
        if (isMissingTableError(error)) return { ...DEFAULT_SHOP_SETTINGS, admin_pin: null };
        if (isMissingColumnError(error)) {
          const midFallback = await supabase
            .from('shop_settings')
            .select(PUBLIC_SHOP_COLUMNS_LEGACY)
            .eq('id', 1)
            .maybeSingle();
          if (!midFallback.error) {
            return normalizeShopSettingsRow(midFallback.data as Record<string, unknown> | null);
          }
          const fallback = await supabase
            .from('shop_settings')
            .select('id, shop_name, shop_address, shop_phone, google_maps_url, business_hours_text, open_time, close_time, slot_start_time, slot_end_time, slot_interval_minutes, capacity_per_slot, closed_weekdays, updated_at')
            .eq('id', 1)
            .maybeSingle();
          return normalizeShopSettingsRow(fallback.data as Record<string, unknown> | null);
        }
        throw new Error(`ไม่สามารถโหลดการตั้งค่าร้านได้: ${error.message}`);
      }
      return normalizeShopSettingsRow(data as Record<string, unknown> | null);
    }

    const store = loadDemoStore();
    return normalizeShopSettingsRow(store.shop_settings as unknown as Record<string, unknown>);
  });
}

export async function getAdminShopSettings(): Promise<ShopSettings> {
  const base = await getShopSettings();
  if (!isSupabaseConfigured()) return base;

  try {
    const supabase = getSupabaseClient();
    const { data: sec } = await supabase
      .from('shop_secrets')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    if (sec) {
      return normalizeShopSettingsRow({ ...base, ...(sec as Record<string, unknown>) });
    }
  } catch {
    // Fallback if shop_secrets table not yet created
  }
  return base;
}

export async function getPublicShopSettings(): Promise<PublicShopSettings> {
  const full = await getShopSettings();
  return stripSecretSettings(full);
}

export async function getEffectiveAdminPin(): Promise<string> {
  try {
    const settings = await getShopSettings();
    const dbPin = settings.admin_pin?.trim();
    if (dbPin) return dbPin;
  } catch {
    // Fallback
  }
  return DEFAULT_FALLBACK_PIN;
}

export async function verifyAdminPin(pinInput: string): Promise<boolean> {
  const expected = await getEffectiveAdminPin();
  return pinInput.trim() === expected;
}

export function isAdminSessionValid(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(ADMIN_SESSION_KEY);
    if (!raw) return false;
    const expiresAt = Number(raw);
    if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
      window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function setAdminSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(ADMIN_SESSION_KEY, String(Date.now() + ADMIN_SESSION_TTL_MS));
  } catch {
    // Ignore
  }
}

export function clearAdminSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    // Ignore
  }
}

export async function changeAdminPin(currentPin: string, newPin: string): Promise<void> {
  const validCurrent = await verifyAdminPin(currentPin);
  if (!validCurrent) {
    throw new Error('รหัส PIN ปัจจุบันไม่ถูกต้อง');
  }

  const cleanPin = newPin.trim();
  if (!/^\d{4,10}$/.test(cleanPin)) {
    throw new Error('รหัส PIN ใหม่ต้องเป็นตัวเลข 4–10 หลัก');
  }

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('shop_settings')
      .update({ admin_pin: cleanPin })
      .eq('id', 1);

    if (error) {
      if (isMissingTableError(error) || isMissingColumnError(error)) {
        throw new Error(MISSING_SCHEMA_MESSAGE);
      }
      throw new Error(`บันทึกรหัส PIN ใหม่ไม่สำเร็จ: ${error.message}`);
    }
    setAdminSession();
    return;
  }

  const store = loadDemoStore();
  store.shop_settings = {
    ...store.shop_settings,
    admin_pin: cleanPin,
    updated_at: new Date().toISOString(),
  };
  saveDemoStore(store);
  setAdminSession();
}

export type ShopSettingsUpdateInput = Partial<Omit<ShopSettings, 'id' | 'updated_at' | 'admin_pin'>>;

export async function updateShopSettings(
  patch: ShopSettingsUpdateInput,
): Promise<PublicShopSettings> {
  const current = await getAdminShopSettings();
  const next: ShopSettings = { ...current };

  if (patch.shop_name !== undefined) {
    const val = patch.shop_name.trim();
    if (!val) throw new Error('กรุณากรอกชื่อร้าน');
    next.shop_name = val;
  }
  if (patch.shop_address !== undefined) {
    next.shop_address = patch.shop_address.trim();
  }
  if (patch.shop_phone !== undefined) {
    const val = patch.shop_phone.trim();
    if (!val) throw new Error('กรุณากรอกเบอร์โทรศัพท์ร้าน');
    next.shop_phone = val;
  }
  if (patch.google_maps_url !== undefined) {
    next.google_maps_url = patch.google_maps_url.trim();
  }
  if (patch.business_hours_text !== undefined) {
    const val = patch.business_hours_text.trim();
    if (!val) throw new Error('กรุณากรอกข้อความเวลาเปิด-ปิดร้าน');
    next.business_hours_text = val;
  }
  if (patch.open_time !== undefined) {
    if (!isValidTimeString(patch.open_time)) throw new Error('รูปแบบเวลาเปิดไม่ถูกต้อง');
    next.open_time = patch.open_time;
  }
  if (patch.close_time !== undefined) {
    if (!isValidTimeString(patch.close_time)) throw new Error('รูปแบบเวลาปิดไม่ถูกต้อง');
    next.close_time = patch.close_time;
  }
  if (patch.slot_start_time !== undefined) {
    if (!isValidTimeString(patch.slot_start_time)) {
      throw new Error('รูปแบบเวลาเริ่มรับคิวรอบแรกไม่ถูกต้อง');
    }
    next.slot_start_time = patch.slot_start_time;
  }
  if (patch.slot_end_time !== undefined) {
    if (!isValidTimeString(patch.slot_end_time)) {
      throw new Error('รูปแบบเวลาปิดรับคิวรอบสุดท้ายไม่ถูกต้อง');
    }
    next.slot_end_time = patch.slot_end_time;
  }
  if (slotToMinutes(next.slot_start_time) > slotToMinutes(next.slot_end_time)) {
    throw new Error('เวลาเริ่มรับคิวรอบแรกต้องไม่เกินเวลารอบสุดท้าย');
  }
  if (patch.slot_interval_minutes !== undefined) {
    const interval = Number(patch.slot_interval_minutes);
    if (!ALLOWED_SLOT_INTERVALS.includes(interval as SlotIntervalMinutes)) {
      throw new Error('ระยะห่างต่อรอบต้องเป็น 30, 45, 60, 90 หรือ 120 นาที');
    }
    next.slot_interval_minutes = interval as SlotIntervalMinutes;
  }
  if (patch.capacity_per_slot !== undefined) {
    const capacity = Math.round(Number(patch.capacity_per_slot));
    if (!Number.isFinite(capacity) || capacity < 1 || capacity > 20) {
      throw new Error('จำนวนช่องจอดต่อรอบต้องอยู่ระหว่าง 1 ถึง 20 คัน');
    }
    next.capacity_per_slot = capacity;
  }
  if (patch.max_bookings_per_day !== undefined) {
    const maxDaily = Math.round(Number(patch.max_bookings_per_day));
    if (!Number.isFinite(maxDaily) || maxDaily < 0 || maxDaily > 100) {
      throw new Error('จำนวนคิวสูงสุดต่อวันต้องอยู่ระหว่าง 0 (ไม่จำกัด) ถึง 100 คัน');
    }
    next.max_bookings_per_day = maxDaily;
  }
  if (patch.closed_weekdays !== undefined) {
    next.closed_weekdays = normalizeClosedWeekdays(patch.closed_weekdays);
  }
  if (patch.loyalty_enabled !== undefined) {
    next.loyalty_enabled = Boolean(patch.loyalty_enabled);
  }
  if (patch.loyalty_target !== undefined) {
    const target = Math.round(Number(patch.loyalty_target));
    if (!Number.isFinite(target) || target < 3 || target > 30) {
      throw new Error('จำนวนครั้งสะสมแต้มต้องอยู่ระหว่าง 3 ถึง 30 ครั้ง');
    }
    next.loyalty_target = target;
  }
  if (patch.promptpay_enabled !== undefined) {
    next.promptpay_enabled = Boolean(patch.promptpay_enabled);
  }
  if (patch.promptpay_id !== undefined) {
    next.promptpay_id = patch.promptpay_id.replace(/[^0-9-]/g, '').trim();
  }
  if (patch.promptpay_name !== undefined) {
    next.promptpay_name = patch.promptpay_name.trim();
  }
  if (patch.telegram_enabled !== undefined) {
    next.telegram_enabled = Boolean(patch.telegram_enabled);
  }
  if (patch.telegram_bot_token !== undefined) {
    next.telegram_bot_token = patch.telegram_bot_token.trim();
  }
  if (patch.telegram_chat_id !== undefined) {
    next.telegram_chat_id = patch.telegram_chat_id.trim();
  }
  if (patch.web_push_public_key !== undefined) {
    next.web_push_public_key = patch.web_push_public_key.trim();
  }
  if (patch.vapid_public_key !== undefined) {
    next.vapid_public_key = patch.vapid_public_key.trim();
    next.web_push_public_key = patch.vapid_public_key.trim();
  }
  if (patch.vapid_private_key !== undefined) {
    next.vapid_private_key = patch.vapid_private_key.trim();
  }
  if (patch.vapid_subject !== undefined) {
    next.vapid_subject = patch.vapid_subject.trim() || 'mailto:admin@carcare.local';
  }
  if (patch.slip_verify_enabled !== undefined) {
    next.slip_verify_enabled = Boolean(patch.slip_verify_enabled);
  }
  if (patch.slip_verify_provider !== undefined) {
    next.slip_verify_provider = patch.slip_verify_provider;
  }
  if (patch.slip_verify_endpoint !== undefined) {
    next.slip_verify_endpoint = patch.slip_verify_endpoint.trim();
  }
  if (patch.slip_verify_api_key !== undefined) {
    next.slip_verify_api_key = patch.slip_verify_api_key.trim();
  }

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const {
      admin_pin: _ignoredPin,
      updated_at: _ignoredTs,
      telegram_bot_token: _tbt,
      telegram_chat_id: _tci,
      vapid_public_key: _vpub,
      vapid_private_key: _vpriv,
      vapid_subject: _vsub,
      slip_verify_enabled: _sve,
      slip_verify_provider: _svp,
      slip_verify_endpoint: _svep,
      slip_verify_api_key: _svak,
      ...upsertPayload
    } = next;
    void _ignoredPin;
    void _ignoredTs;
    void _tbt;
    void _tci;
    void _vpub;
    void _vpriv;
    void _vsub;
    void _sve;
    void _svp;
    void _svep;
    void _svak;

    const hasSecretPatch =
      patch.telegram_enabled !== undefined ||
      patch.telegram_bot_token !== undefined ||
      patch.telegram_chat_id !== undefined ||
      patch.vapid_public_key !== undefined ||
      patch.vapid_private_key !== undefined ||
      patch.vapid_subject !== undefined ||
      patch.slip_verify_enabled !== undefined ||
      patch.slip_verify_provider !== undefined ||
      patch.slip_verify_endpoint !== undefined ||
      patch.slip_verify_api_key !== undefined;

    // Only write shop_secrets when secret fields were explicitly updated (never overwrite on hours/info saves!)
    if (hasSecretPatch) {
      await supabase
        .from('shop_secrets')
        .upsert(
          {
            id: 1,
            telegram_enabled: Boolean(next.telegram_enabled),
            telegram_bot_token: next.telegram_bot_token ?? '',
            telegram_chat_id: next.telegram_chat_id ?? '',
            vapid_public_key: next.vapid_public_key ?? next.web_push_public_key ?? '',
            vapid_private_key: next.vapid_private_key ?? '',
            vapid_subject: next.vapid_subject ?? 'mailto:admin@carcare.local',
            slip_verify_enabled: Boolean(next.slip_verify_enabled),
            slip_verify_provider: next.slip_verify_provider ?? 'local',
            slip_verify_endpoint: next.slip_verify_endpoint ?? '',
            slip_verify_api_key: next.slip_verify_api_key ?? '',
          },
          { onConflict: 'id' },
        )
        .then(
          async (res) => {
            if (res.error && isMissingColumnError(res.error)) {
              await supabase
                .from('shop_secrets')
                .upsert(
                  {
                    id: 1,
                    telegram_enabled: Boolean(next.telegram_enabled),
                    telegram_bot_token: next.telegram_bot_token ?? '',
                    telegram_chat_id: next.telegram_chat_id ?? '',
                    slip_verify_enabled: Boolean(next.slip_verify_enabled),
                    slip_verify_provider: next.slip_verify_provider ?? 'local',
                    slip_verify_endpoint: next.slip_verify_endpoint ?? '',
                    slip_verify_api_key: next.slip_verify_api_key ?? '',
                  },
                  { onConflict: 'id' },
                );
            }
          },
          () => { },
        );
    }

    const { data, error } = await supabase
      .from('shop_settings')
      .upsert({ ...upsertPayload, id: 1 }, { onConflict: 'id' })
      .select()
      .single();

    if (error) {
      if (isMissingColumnError(error)) {
        // Fallback for older Supabase schema before re-running database.sql
        const {
          web_push_public_key: _wppk,
          max_bookings_per_day: _mbpd,
          ...withoutNewCols
        } = upsertPayload;
        void _wppk;
        void _mbpd;
        const retryMid = await supabase
          .from('shop_settings')
          .upsert({ ...withoutNewCols, id: 1 }, { onConflict: 'id' })
          .select()
          .single();
        if (!retryMid.error && retryMid.data) {
          invalidateCache('shop_settings');
          return normalizeShopSettingsRow(retryMid.data as Record<string, unknown>);
        }
        const {
          loyalty_enabled: _le,
          loyalty_target: _lt,
          promptpay_enabled: _pe,
          promptpay_id: _pid,
          promptpay_name: _pnm,
          telegram_enabled: _te,
          web_push_public_key: _wp,
          max_bookings_per_day: _mb,
          ...legacyPayload
        } = upsertPayload;
        void _le;
        void _lt;
        void _pe;
        void _pid;
        void _pnm;
        void _te;
        void _wp;
        void _mb;

        const retry = await supabase
          .from('shop_settings')
          .upsert({ ...legacyPayload, id: 1 }, { onConflict: 'id' })
          .select()
          .single();

        if (retry.error) {
          throw new Error(`บันทึกการตั้งค่าร้านไม่สำเร็จ: ${retry.error.message}`);
        }
        if (
          patch.loyalty_enabled !== undefined ||
          patch.loyalty_target !== undefined ||
          patch.promptpay_enabled !== undefined ||
          patch.promptpay_id !== undefined ||
          patch.telegram_enabled !== undefined
        ) {
          throw new Error(MISSING_SCHEMA_MESSAGE);
        }
        invalidateCache('shop_settings');
        return stripSecretSettings(normalizeShopSettingsRow(retry.data as Record<string, unknown>));
      }
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`บันทึกการตั้งค่าร้านไม่สำเร็จ: ${error.message}`);
    }
    invalidateCache('shop_settings');
    void recordAuditLog({
      category: 'settings',
      action: 'settings_updated',
      actor: 'เจ้าของร้าน',
      targetRef: 'shop_settings',
      summary: `อัปเดตการตั้งค่าร้าน (${Object.keys(patch).join(', ')})`,
      details: { updatedFields: Object.keys(patch) },
    });
    return stripSecretSettings(normalizeShopSettingsRow(data as Record<string, unknown>));
  }

  const store = loadDemoStore();
  store.shop_settings = {
    ...next,
    updated_at: new Date().toISOString(),
  };
  saveDemoStore(store);
  invalidateCache('shop_settings');
  return stripSecretSettings(store.shop_settings);
}

// ============================================================================
// Store Announcement Banner
// ============================================================================

export async function getAnnouncement(): Promise<StoreAnnouncement> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('announcements')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (error || !data) {
      return { ...DEFAULT_ANNOUNCEMENT };
    }

    const rawTheme = String(data.theme ?? 'blue');
    return {
      id: 1,
      message: String(data.message ?? ''),
      is_active: Boolean(data.is_active),
      theme: isValidAnnouncementTheme(rawTheme) ? rawTheme : 'blue',
      updated_at: data.updated_at ? String(data.updated_at) : undefined,
    };
  }

  const store = loadDemoStore();
  return store.announcement ?? { ...DEFAULT_ANNOUNCEMENT };
}

export async function updateAnnouncement(input: {
  message: string;
  is_active: boolean;
  theme: AnnouncementTheme;
}): Promise<StoreAnnouncement> {
  const cleanMessage = input.message.trim();
  if (input.is_active && !cleanMessage) {
    throw new Error('กรุณาพิมพ์ข้อความประกาศก่อนเปิดแสดงผล');
  }
  const theme: AnnouncementTheme = isValidAnnouncementTheme(input.theme)
    ? input.theme
    : 'blue';

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('announcements')
      .upsert(
        {
          id: 1,
          message: cleanMessage,
          is_active: Boolean(input.is_active),
          theme,
        },
        { onConflict: 'id' },
      )
      .select()
      .single();

    if (error) {
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`บันทึกประกาศไม่สำเร็จ: ${error.message}`);
    }
    return data as StoreAnnouncement;
  }

  const store = loadDemoStore();
  store.announcement = {
    id: 1,
    message: cleanMessage,
    is_active: Boolean(input.is_active),
    theme,
    updated_at: new Date().toISOString(),
  };
  saveDemoStore(store);
  return store.announcement;
}

// ============================================================================
// Closed Dates
// ============================================================================

export async function listClosedDates(): Promise<ClosedDate[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('closed_dates')
      .select('*')
      .order('closed_date', { ascending: true });

    if (error) {
      if (isMissingTableError(error)) return [];
      throw new Error(`ไม่สามารถโหลดวันหยุดร้านได้: ${error.message}`);
    }
    return (data ?? []) as ClosedDate[];
  }

  const store = loadDemoStore();
  return [...store.closed_dates].sort((a, b) => a.closed_date.localeCompare(b.closed_date));
}

export async function addClosedDate(date: string, reason?: string): Promise<ClosedDate> {
  if (!isValidDateString(date)) {
    throw new Error('รูปแบบวันที่ไม่ถูกต้อง');
  }
  const cleanReason = (reason ?? '').trim() || 'วันหยุดร้าน';

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('closed_dates')
      .upsert(
        {
          closed_date: date,
          reason: cleanReason,
        },
        { onConflict: 'closed_date' },
      )
      .select()
      .single();

    if (error) {
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`บันทึกวันปิดรับคิวไม่สำเร็จ: ${error.message}`);
    }
    return data as ClosedDate;
  }

  const store = loadDemoStore();
  const existingIndex = store.closed_dates.findIndex((item) => item.closed_date === date);
  const record: ClosedDate = {
    id: existingIndex >= 0 ? store.closed_dates[existingIndex].id : createUuid(),
    closed_date: date,
    reason: cleanReason,
    created_at: new Date().toISOString(),
  };

  if (existingIndex >= 0) {
    store.closed_dates[existingIndex] = record;
  } else {
    store.closed_dates.push(record);
  }
  saveDemoStore(store);
  return record;
}

export async function removeClosedDate(date: string): Promise<void> {
  if (!isValidDateString(date)) {
    throw new Error('รูปแบบวันที่ไม่ถูกต้อง');
  }

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('closed_dates').delete().eq('closed_date', date);
    if (error) {
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`เปิดรับคิววันที่เลือกไม่สำเร็จ: ${error.message}`);
    }
    return;
  }

  const store = loadDemoStore();
  store.closed_dates = store.closed_dates.filter((item) => item.closed_date !== date);
  saveDemoStore(store);
}

// ============================================================================
// Gallery Showcase (Before / After & Accessories)
// ============================================================================

export async function listGalleryItems(): Promise<GalleryItem[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('gallery_items')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (error) {
      if (isMissingTableError(error)) return [];
      throw new Error(`โหลดแกลเลอรีผลงานไม่สำเร็จ: ${error.message}`);
    }
    return (data ?? []).map((row) => ({
      id: String(row.id),
      title: String(row.title),
      category: row.category === 'accessories' ? 'accessories' : 'carcare',
      description: String(row.description ?? ''),
      image_data: String(row.image_data),
      sort_order: Number(row.sort_order ?? 0),
      created_at: row.created_at ? String(row.created_at) : undefined,
    }));
  }

  const store = loadDemoStore();
  return [...store.gallery_items];
}

export async function createGalleryItem(input: {
  title: string;
  category: ServiceCategory;
  description: string;
  image_data: string;
}): Promise<GalleryItem> {
  const title = input.title.trim();
  const imageData = input.image_data.trim();
  if (!title) throw new Error('กรุณากรอกชื่อผลงาน');
  if (!imageData) throw new Error('กรุณาเลือกรูปภาพหรือวางลิงก์รูปภาพ');

  const payload = {
    title,
    category: input.category === 'accessories' ? 'accessories' : 'carcare',
    description: input.description.trim(),
    image_data: imageData,
    sort_order: 0,
  };

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('gallery_items')
      .insert(payload)
      .select()
      .single();

    if (error) {
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`เพิ่มรูปผลงานไม่สำเร็จ: ${error.message}`);
    }
    return data as GalleryItem;
  }

  const store = loadDemoStore();
  const item: GalleryItem = {
    id: createUuid(),
    ...payload,
    category: payload.category as ServiceCategory,
    created_at: new Date().toISOString(),
  };
  store.gallery_items.unshift(item);
  saveDemoStore(store);
  return item;
}

export async function deleteGalleryItem(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('gallery_items').delete().eq('id', id);
    if (error) {
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`ลบรูปผลงานไม่สำเร็จ: ${error.message}`);
    }
    return;
  }

  const store = loadDemoStore();
  store.gallery_items = store.gallery_items.filter((item) => item.id !== id);
  saveDemoStore(store);
}

// ============================================================================
// Multi-Slot Availability & Bookings
// ============================================================================

export async function getDailyAvailability(
  date: string,
  requestedDurationMinutes = 0,
): Promise<DailyAvailability> {
  if (!isValidDateString(date)) {
    throw new Error('รูปแบบวันที่ไม่ถูกต้อง');
  }

  const [settings, closedDates] = await Promise.all([getShopSettings(), listClosedDates()]);
  const closedRecord = closedDates.find((c) => c.closed_date === date);
  const weekday = getWeekdayIndex(date);
  const isWeeklyClosed = settings.closed_weekdays.includes(weekday);
  const isClosed = Boolean(closedRecord) || isWeeklyClosed;
  const closedReason = closedRecord
    ? closedRecord.reason
    : isWeeklyClosed
      ? `ร้านหยุดประจำสัปดาห์ (ทุกวัน${THAI_WEEKDAYS_FULL[weekday]})`
      : null;

  let bookedRows: Array<{ time_slot: string; duration_minutes?: number }> = [];

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const rpcRes = await supabase.rpc('get_slot_occupancy', { p_date: date });
    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      bookedRows = rpcRes.data as Array<{ time_slot: string; duration_minutes?: number }>;
    } else {
      const { data, error } = await supabase
        .from('bookings')
        .select('time_slot, duration_minutes')
        .eq('booking_date', date)
        .neq('status', 'cancelled');

      if (error) {
        if (isMissingTableError(error)) {
          bookedRows = [];
        } else {
          throw new Error(`ไม่สามารถตรวจสอบคิวว่างได้: ${error.message}`);
        }
      } else {
        bookedRows = (data ?? []) as Array<{ time_slot: string; duration_minutes?: number }>;
      }
    }
  } else {
    const store = loadDemoStore();
    bookedRows = store.bookings
      .filter((b) => b.booking_date === date && b.status !== 'cancelled')
      .map((b) => ({ time_slot: b.time_slot, duration_minutes: b.duration_minutes }));
  }

  const slotList = generateTimeSlots(
    settings.slot_start_time,
    settings.slot_end_time,
    settings.slot_interval_minutes,
  );
  const slotInterval = settings.slot_interval_minutes;
  const capacity = settings.capacity_per_slot;
  const maxBookingsPerDay = Math.max(0, Number(settings.max_bookings_per_day ?? 0));
  const dailyBookedCount = bookedRows.length;
  const isDailyCapReached = maxBookingsPerDay > 0 && dailyBookedCount >= maxBookingsPerDay;

  // Multi-slot occupancy using exact minute overlap (works cleanly even after interval changes)
  const countBySlotIndex = new Array<number>(slotList.length).fill(0);
  for (const row of bookedRows) {
    if (!isValidTimeString(row.time_slot)) continue;
    const bStart = slotToMinutes(row.time_slot);
    const duration = Math.max(15, Number(row.duration_minutes ?? slotInterval));
    const bSpanMin = Math.max(1, Math.ceil(duration / slotInterval)) * slotInterval;
    const bEnd = bStart + bSpanMin;
    for (let idx = 0; idx < slotList.length; idx += 1) {
      const sMin = slotToMinutes(slotList[idx]);
      if (sMin >= bStart && sMin < bEnd) {
        countBySlotIndex[idx] += 1;
      }
    }
  }

  const neededSpan =
    requestedDurationMinutes > 0
      ? Math.max(1, Math.ceil(requestedDurationMinutes / slotInterval))
      : 1;

  const effectiveIsClosed = isClosed || isDailyCapReached;
  const effectiveClosedReason = isClosed
    ? closedReason
    : isDailyCapReached
      ? `คิววันนี้เต็มครบโควตาแล้ว (รับครบ ${maxBookingsPerDay}/${maxBookingsPerDay} คัน)`
      : null;

  const slots: TimeSlotAvailability[] = slotList.map((time, idx) => {
    const bookedCount = countBySlotIndex[idx] ?? 0;
    const directRemaining = Math.max(0, capacity - bookedCount);

    let minSpanRemaining = directRemaining;
    const hasEnoughConsecutiveSlots = idx + neededSpan <= slotList.length;
    if (hasEnoughConsecutiveSlots && neededSpan > 1) {
      for (let offset = 1; offset < neededSpan; offset += 1) {
        const nextRemaining = Math.max(0, capacity - (countBySlotIndex[idx + offset] ?? 0));
        minSpanRemaining = Math.min(minSpanRemaining, nextRemaining);
      }
    } else if (!hasEnoughConsecutiveSlots) {
      minSpanRemaining = 0;
    }

    let status: TimeSlotAvailability['status'] = 'available';
    if (isClosed) {
      status = 'closed';
    } else if (isPastSlotBangkok(date, time)) {
      status = 'past';
    } else if (isDailyCapReached || !hasEnoughConsecutiveSlots || minSpanRemaining <= 0) {
      status = 'full';
    }

    return {
      time,
      bookedCount,
      capacity,
      remaining: status === 'closed' || isDailyCapReached ? 0 : minSpanRemaining,
      status,
    };
  });

  return {
    date,
    isClosed: effectiveIsClosed,
    closedReason: effectiveClosedReason,
    capacityPerSlot: capacity,
    maxBookingsPerDay,
    dailyBookedCount,
    slotIntervalMinutes: slotInterval,
    closedWeekdays: settings.closed_weekdays,
    slots,
  };
}

export interface CreateBookingInput {
  customerName: string;
  customerPhone: string;
  licensePlate?: string;
  carModel?: string;
  carType: CarType;
  serviceId?: string;
  serviceIds?: string[];
  bookingDate: string;
  timeSlot: string;
  customerNote?: string;
  bookingSource?: BookingSource;
  paymentMethod?: PaymentMethod;
  paymentSlipData?: string;
  promoCode?: string;
  washPassId?: string;
  redeemFreeWash?: boolean;
  customPrice?: number;
  bypassLeadTime?: boolean;
}

export async function createBooking(input: CreateBookingInput): Promise<Booking> {
  if (!isValidDateString(input.bookingDate)) {
    throw new Error('กรุณาเลือกวันที่ให้ถูกต้อง');
  }
  if (!input.bypassLeadTime && isPastDateBangkok(input.bookingDate)) {
    throw new Error('ไม่สามารถจองคิวย้อนหลังได้ กรุณาเลือกวันอื่น');
  }

  const settings = await getShopSettings();
  const validSlots = generateTimeSlots(
    settings.slot_start_time,
    settings.slot_end_time,
    settings.slot_interval_minutes,
  );

  if (!validSlots.includes(input.timeSlot)) {
    throw new Error('ช่วงเวลาที่เลือกไม่ถูกต้อง');
  }
  if (!input.bypassLeadTime && isPastSlotBangkok(input.bookingDate, input.timeSlot)) {
    throw new Error('ช่วงเวลานี้เลยกำหนดเวลาจองแล้ว กรุณาเลือกเวลาถัดไป');
  }

  const requestedIds = Array.from(
    new Set(
      (input.serviceIds && input.serviceIds.length > 0
        ? input.serviceIds
        : input.serviceId
          ? [input.serviceId]
          : []
      ).filter(Boolean),
    ),
  );

  if (requestedIds.length === 0) {
    throw new Error('กรุณาเลือกอย่างน้อย 1 บริการ');
  }

  const activeServices = await listActiveServices();
  const allServices = activeServices.length > 0 ? activeServices : INITIAL_SERVICES;
  const selectedServices: ServicePackage[] = [];

  for (const id of requestedIds) {
    const found =
      allServices.find((s) => s.id === id) ?? INITIAL_SERVICES.find((s) => s.id === id);
    if (!found) {
      throw new Error('ไม่พบแพ็กเกจบริการที่เลือก หรือบริการถูกปิดชั่วคราว');
    }
    if (!input.bypassLeadTime && !isServiceAvailableForCarType(found, input.carType)) {
      throw new Error(`บริการ "${found.name}" ไม่เปิดให้บริการสำหรับประเภทรถที่เลือก`);
    }
    selectedServices.push(found);
  }

  const computedTotalPrice = selectedServices.reduce(
    (sum, svc) => sum + getServicePrice(svc, input.carType),
    0,
  );
  let totalPrice =
    input.customPrice !== undefined && Number.isFinite(input.customPrice) && input.customPrice >= 0
      ? Math.round(input.customPrice)
      : computedTotalPrice;
  let appliedPromoCode = '';
  let discountAmount = 0;

  if (input.redeemFreeWash && settings.loyalty_enabled) {
    const loyalty = await getLoyaltySummaryByPhone(input.customerPhone);
    if (!loyalty || loyalty.availableFreeWashes <= 0) {
      throw new Error('สิทธิ์ล้างรถฟรีของคุณไม่เพียงพอ หรือถูกใช้ไปแล้ว');
    }
    appliedPromoCode = 'LOYALTY-FREE';
    discountAmount = totalPrice;
    totalPrice = 0;
  } else if (input.promoCode?.trim() && input.customPrice === undefined) {
    const validated = await validatePromoCode(input.promoCode, totalPrice);
    appliedPromoCode = validated.promo.code;
    discountAmount = validated.discountAmount;
    totalPrice = Math.max(0, totalPrice - discountAmount);
  }

  const totalDuration = selectedServices.reduce((sum, svc) => sum + svc.duration_minutes, 0);
  const combinedServiceName = selectedServices.map((s) => s.name).join(' + ');

  const availability = await getDailyAvailability(input.bookingDate, totalDuration);
  if (availability.isClosed && !input.bypassLeadTime) {
    throw new Error(
      `วันที่เลือกปิดให้บริการ (${availability.closedReason ?? 'วันหยุดร้าน'}) กรุณาเลือกวันอื่น`,
    );
  }

  const targetSlot = availability.slots.find((s) => s.time === input.timeSlot);
  if (
    !input.bypassLeadTime &&
    (!targetSlot || targetSlot.status !== 'available')
  ) {
    throw new Error('ช่วงเวลานี้เต็มหรือเวลาต่อเนื่องไม่พอ กรุณาเลือกช่วงเวลาอื่น');
  }

  const cleanPhone = normalizePhone(input.customerPhone);
  const cleanName = input.customerName.trim();
  const cleanPlate = (input.licensePlate ?? '').trim();
  const cleanCarModel = (input.carModel ?? '').trim();
  const cleanNote = (input.customerNote ?? '').trim();
  const bookingSource: BookingSource = input.bookingSource === 'walkin' ? 'walkin' : 'online';
  const paymentMethod: PaymentMethod = input.paymentMethod === 'promptpay' ? 'promptpay' : 'cash';
  const paymentSlipData = (input.paymentSlipData ?? '').trim();
  const paymentStatus: PaymentStatus =
    paymentMethod === 'promptpay' && paymentSlipData ? 'slip_uploaded' : 'unpaid';
  const bookingCode = generateBookingCode(input.bookingDate);

  let createdBooking: Booking;
  let usedAtomicRpc = false;

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();

    // 1) Try Atomic Server-Side RPC first (prevents race-condition double booking & locks price server-side)
    const rpcRes = await supabase.rpc('create_booking_atomic', {
      p_booking_code: bookingCode,
      p_customer_name: cleanName,
      p_customer_phone: cleanPhone,
      p_license_plate: cleanPlate,
      p_car_model: cleanCarModel,
      p_car_type: input.carType,
      p_service_ids: requestedIds,
      p_booking_date: input.bookingDate,
      p_time_slot: input.timeSlot,
      p_customer_note: cleanNote,
      p_booking_source: bookingSource,
      p_payment_method: paymentMethod,
      p_payment_slip_data: paymentSlipData,
      p_promo_code: appliedPromoCode && appliedPromoCode !== 'LOYALTY-FREE' ? appliedPromoCode : '',
      p_wash_pass_id: input.washPassId ?? null,
      p_custom_price: input.customPrice !== undefined ? Math.round(input.customPrice) : null,
      p_bypass_lead_time: Boolean(input.bypassLeadTime),
    });

    if (!rpcRes.error && rpcRes.data) {
      usedAtomicRpc = true;
      createdBooking = normalizeBookingRow(rpcRes.data as Record<string, unknown>);
    } else {
      const rpcErrCode = String((rpcRes.error as { code?: string } | null)?.code ?? '');
      const rpcErrMsg = String(rpcRes.error?.message ?? '');
      const isMissingRpc =
        rpcErrCode === 'PGRST202' ||
        rpcErrCode === '42883' ||
        rpcErrMsg.toLowerCase().includes('create_booking_atomic');

      // If the atomic RPC exists and rejected the booking (e.g. slot full / invalid promo / pass expired), surface that error!
      if (rpcRes.error && !isMissingRpc) {
        throw new Error(rpcErrMsg || 'ไม่สามารถบันทึกการจองได้');
      }

      // Fallback to direct insert if Section 18 SQL hasn't been applied yet
      const fullRow = {
        booking_code: bookingCode,
        customer_name: cleanName,
        customer_phone: cleanPhone,
        license_plate: cleanPlate,
        car_model: cleanCarModel,
        car_type: input.carType,
        service_id: selectedServices[0].id,
        service_ids: requestedIds,
        service_name: combinedServiceName,
        total_price: input.washPassId ? 0 : totalPrice,
        duration_minutes: totalDuration,
        booking_date: input.bookingDate,
        time_slot: input.timeSlot,
        customer_note: cleanNote,
        booking_source: bookingSource,
        payment_method: input.washPassId ? 'cash' : paymentMethod,
        payment_status: input.washPassId ? 'paid' : paymentStatus,
        payment_slip_data: paymentSlipData,
        promo_code: input.washPassId ? 'WASH-PASS' : appliedPromoCode,
        discount_amount: input.washPassId ? totalPrice : discountAmount,
        assigned_staff: '',
        status: 'pending',
      };

      const { error: insertErr } = await supabase
        .from('bookings')
        .insert(fullRow);

      if (insertErr) {
        if (isMissingColumnError(insertErr)) {
          const {
            car_model: _cm,
            service_ids: _sids,
            customer_note: _cn,
            booking_source: _bs,
            payment_method: _pm,
            payment_status: _ps,
            payment_slip_data: _psd,
            promo_code: _pc,
            discount_amount: _da,
            assigned_staff: _as,
            ...legacyRow
          } = fullRow;
          void _cm;
          void _sids;
          void _cn;
          void _bs;
          void _pm;
          void _ps;
          void _psd;
          void _pc;
          void _da;
          void _as;
          const retry = await supabase.from('bookings').insert(legacyRow);
          if (retry.error) {
            throw new Error(`ไม่สามารถบันทึกการจองได้: ${retry.error.message}`);
          }
        } else {
          if (isMissingTableError(insertErr)) throw new Error(MISSING_SCHEMA_MESSAGE);
          throw new Error(`ไม่สามารถบันทึกการจองได้: ${insertErr.message}`);
        }
      }

      const fetched = await findBookingsByPhoneOrCode({ code: bookingCode }).catch(() => [] as Booking[]);
      if (fetched.length > 0) {
        createdBooking = fetched[0];
      } else {
        const nowIso = new Date().toISOString();
        createdBooking = {
          id: createUuid(),
          booking_code: bookingCode,
          customer_name: cleanName,
          customer_phone: cleanPhone,
          license_plate: cleanPlate,
          car_model: cleanCarModel,
          car_type: input.carType,
          service_id: selectedServices[0].id,
          service_ids: requestedIds,
          service_name: combinedServiceName,
          total_price: input.washPassId ? 0 : totalPrice,
          duration_minutes: totalDuration,
          booking_date: input.bookingDate,
          time_slot: input.timeSlot,
          bay_number: null,
          customer_note: cleanNote,
          admin_note: '',
          booking_source: bookingSource,
          payment_method: input.washPassId ? 'cash' : paymentMethod,
          payment_status: input.washPassId ? 'paid' : paymentStatus,
          payment_slip_data: paymentSlipData,
          paid_at: input.washPassId ? nowIso : null,
          promo_code: input.washPassId ? 'WASH-PASS' : appliedPromoCode,
          discount_amount: input.washPassId ? totalPrice : discountAmount,
          wash_pass_id: input.washPassId ?? null,
          assigned_staff: '',
          status: 'pending',
          created_at: nowIso,
          updated_at: nowIso,
        };
      }
    }
  } else {
    const store = loadDemoStore();
    const nowIso = new Date().toISOString();
    const usedPass = Boolean(input.washPassId);
    createdBooking = {
      id: createUuid(),
      booking_code: bookingCode,
      customer_name: cleanName,
      customer_phone: cleanPhone,
      license_plate: cleanPlate,
      car_model: cleanCarModel,
      car_type: input.carType,
      service_id: selectedServices[0].id,
      service_ids: requestedIds,
      service_name: combinedServiceName,
      total_price: usedPass ? 0 : totalPrice,
      duration_minutes: totalDuration,
      booking_date: input.bookingDate,
      time_slot: input.timeSlot,
      bay_number: null,
      customer_note: cleanNote,
      admin_note: '',
      booking_source: bookingSource,
      payment_method: usedPass ? 'cash' : paymentMethod,
      payment_status: usedPass ? 'paid' : paymentStatus,
      payment_slip_data: paymentSlipData,
      paid_at: usedPass ? nowIso : null,
      promo_code: usedPass ? 'WASH-PASS' : appliedPromoCode,
      discount_amount: usedPass ? totalPrice : discountAmount,
      wash_pass_id: input.washPassId ?? null,
      assigned_staff: '',
      status: 'pending',
      created_at: nowIso,
      updated_at: nowIso,
    };
    store.bookings.push(createdBooking);
    saveDemoStore(store);
  }

  if (input.redeemFreeWash && appliedPromoCode === 'LOYALTY-FREE') {
    void redeemLoyaltyReward({
      phone: cleanPhone,
      pointsUsed: Math.max(3, settings.loyalty_target || 10),
      bookingCode: createdBooking.booking_code,
      note: 'ใช้สิทธิ์ล้างรถฟรีตอนจองคิว',
      redeemedBy: cleanName || cleanPhone,
    }).catch(() => { });
  } else if (appliedPromoCode && !usedAtomicRpc && !input.washPassId) {
    void incrementPromoUsage(appliedPromoCode).catch(() => { });
  }

  void recordAuditLog({
    category: paymentSlipData ? 'payment' : 'booking',
    action: bookingSource === 'walkin' ? 'walkin_booking_created' : 'online_booking_created',
    actor: bookingSource === 'walkin' ? 'เจ้าของร้าน (Walk-in)' : `${cleanName} (${cleanPhone})`,
    targetRef: createdBooking.booking_code,
    summary:
      paymentMethod === 'promptpay'
        ? `จองคิว ${createdBooking.booking_code} (${combinedServiceName}) • PromptPay ${paymentSlipData ? 'แนบสลิปแล้ว' : 'ยังไม่แนบสลิป'}`
        : `จองคิว ${createdBooking.booking_code} (${combinedServiceName}) • ชำระเงินสดหน้าร้าน`,
    amount: totalPrice,
    details: {
      booking_date: input.bookingDate,
      time_slot: input.timeSlot,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
    },
  });

  // Non-blocking Telegram notification
  if (
    settings.telegram_enabled &&
    settings.telegram_bot_token?.trim() &&
    settings.telegram_chat_id?.trim()
  ) {
    const text = formatBookingTelegramMessage(createdBooking, settings.shop_name);
    void sendTelegramMessage(
      settings.telegram_bot_token,
      settings.telegram_chat_id,
      text,
    ).catch(() => {
      // Never block customer booking if Telegram fails
    });
  }

  return createdBooking;
}

export async function findBookingsByPhoneOrCode(params: {
  phone?: string;
  code?: string;
}): Promise<Booking[]> {
  const cleanPhone = params.phone ? normalizePhone(params.phone) : '';
  const cleanCode = (params.code ?? '').trim().toUpperCase();

  if (!cleanPhone && !cleanCode) {
    return [];
  }

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const rpcRes = await supabase.rpc('lookup_customer_bookings', {
      p_phone: cleanPhone || null,
      p_code: cleanCode || null,
    });
    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      return (rpcRes.data as Record<string, unknown>[]).map((r) => normalizeBookingRow(r));
    }

    let query = supabase
      .from('bookings')
      .select('*')
      .order('booking_date', { ascending: false })
      .order('time_slot', { ascending: false });

    if (cleanCode) {
      query = query.eq('booking_code', cleanCode);
    } else {
      query = query.eq('customer_phone', cleanPhone);
    }

    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error)) return [];
      throw new Error(`ไม่สามารถค้นหาสถานะคิวได้: ${error.message}`);
    }
    return (data ?? []).map((r) => normalizeBookingRow(r as Record<string, unknown>));
  }

  const store = loadDemoStore();
  return store.bookings
    .filter((b) => {
      if (cleanCode) {
        return b.booking_code.toUpperCase() === cleanCode;
      }
      return normalizePhone(b.customer_phone) === cleanPhone;
    })
    .sort((a, b) => {
      const dateCmp = b.booking_date.localeCompare(a.booking_date);
      if (dateCmp !== 0) return dateCmp;
      return b.time_slot.localeCompare(a.time_slot);
    });
}

export async function getLoyaltySummaryByPhone(phone: string): Promise<LoyaltySummary | null> {
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone) return null;

  const settings = await getShopSettings();
  if (!settings.loyalty_enabled) return null;

  const [bookings, redemptions] = await Promise.all([
    findBookingsByPhoneOrCode({ phone: cleanPhone }),
    listLoyaltyRedemptionsByPhone(cleanPhone),
  ]);
  const completedCount = bookings.filter((b) => b.status === 'completed').length;
  const target = Math.max(3, settings.loyalty_target || 10);
  const freeWashesEarned = Math.floor(completedCount / target);
  const totalPointsUsed = redemptions.reduce((sum, r) => sum + Number(r.points_used || target), 0);
  const redeemedCount = Math.floor(totalPointsUsed / target);
  const availableFreeWashes = Math.max(0, freeWashesEarned - redeemedCount);
  const currentStamps = completedCount % target;
  const remainingForFree = target - currentStamps;

  return {
    phone: cleanPhone,
    completedCount,
    target,
    currentStamps,
    freeWashesEarned,
    redeemedCount,
    availableFreeWashes,
    remainingForFree,
  };
}

export async function cancelBookingByCustomer(
  bookingId: string,
  phone: string,
): Promise<Booking> {
  const cleanPhone = normalizePhone(phone);
  const bookings = await findBookingsByPhoneOrCode({ phone: cleanPhone });
  const target = bookings.find((b) => b.id === bookingId);

  if (!target) {
    throw new Error('ไม่พบรายการจองที่ตรงกับเบอร์โทรศัพท์นี้');
  }
  if (target.status !== 'pending') {
    throw new Error('สามารถยกเลิกได้เฉพาะคิวที่ยังรอรับบริการเท่านั้น');
  }
  if (!canCustomerCancelBooking(target.booking_date, target.time_slot)) {
    throw new Error('กรุณายกเลิกล่วงหน้าอย่างน้อย 2 ชั่วโมงก่อนเวลานัด (หรือโทรแจ้งทางร้านโดยตรง)');
  }

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('customer_cancel_booking', {
      p_booking_code: target.booking_code,
      p_phone: cleanPhone,
    });
    if (!error && data) {
      const updated = normalizeBookingRow(data as Record<string, unknown>);
      void recordAuditLog({
        category: 'booking',
        action: 'booking_cancelled_by_customer',
        actor: updated.customer_name,
        targetRef: updated.booking_code,
        summary: `ลูกค้ายกเลิกคิว ${updated.booking_code} (${updated.customer_name})`,
        amount: updated.total_price,
      });
      return updated;
    }
  }

  return updateBookingStatus(bookingId, 'cancelled');
}

export function buildBookingsSummary(bookings: Booking[]): AdminBookingsSummary {
  const summary: AdminBookingsSummary = {
    total: bookings.length,
    pending: 0,
    washing: 0,
    completed: 0,
    cancelled: 0,
    estimatedRevenue: 0,
  };

  for (const booking of bookings) {
    summary[booking.status] += 1;
    if (booking.status !== 'cancelled') {
      summary.estimatedRevenue += Number(booking.total_price ?? 0);
    }
  }

  return summary;
}

export async function getBookingsByDate(date: string): Promise<{
  bookings: Booking[];
  summary: AdminBookingsSummary;
}> {
  if (!isValidDateString(date)) {
    throw new Error('รูปแบบวันที่ไม่ถูกต้อง');
  }

  let bookings: Booking[] = [];

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('bookings')
      .select('*')
      .eq('booking_date', date)
      .order('time_slot', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      if (isMissingTableError(error)) {
        bookings = [];
      } else {
        throw new Error(`ไม่สามารถโหลดรายการคิวได้: ${error.message}`);
      }
    } else {
      bookings = (data ?? []).map((r) => normalizeBookingRow(r as Record<string, unknown>));
    }
  } else {
    const store = loadDemoStore();
    bookings = store.bookings
      .filter((b) => b.booking_date === date)
      .sort((a, b) => {
        const slotCmp = a.time_slot.localeCompare(b.time_slot);
        if (slotCmp !== 0) return slotCmp;
        return a.created_at.localeCompare(b.created_at);
      });
  }

  return {
    bookings,
    summary: buildBookingsSummary(bookings),
  };
}

export async function updateBookingDetails(
  id: string,
  updates: {
    status?: BookingStatus;
    bay_number?: number | null;
    admin_note?: string;
    assigned_staff?: string;
    booking_date?: string;
    time_slot?: string;
    payment_method?: PaymentMethod;
    payment_status?: PaymentStatus;
    payment_slip_data?: string;
    paid_at?: string | null;
    total_price?: number;
    extra_items?: BookingExtraItem[];
    inspection_photos?: InspectionPhoto[];
    slip_verification?: SlipVerificationResult | null;
  },
): Promise<Booking> {
  const payload: Record<string, unknown> = {};
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.bay_number !== undefined) payload.bay_number = updates.bay_number;
  if (updates.admin_note !== undefined) payload.admin_note = updates.admin_note.trim();
  if (updates.assigned_staff !== undefined) payload.assigned_staff = updates.assigned_staff.trim();
  if (updates.booking_date !== undefined) payload.booking_date = updates.booking_date;
  if (updates.time_slot !== undefined) payload.time_slot = updates.time_slot;
  if (updates.payment_method !== undefined) payload.payment_method = updates.payment_method;
  if (updates.payment_status !== undefined) payload.payment_status = updates.payment_status;
  if (updates.payment_slip_data !== undefined) payload.payment_slip_data = updates.payment_slip_data;
  if (updates.paid_at !== undefined) payload.paid_at = updates.paid_at;
  if (updates.total_price !== undefined) payload.total_price = Math.max(0, Math.round(updates.total_price));
  if (updates.extra_items !== undefined) payload.extra_items = updates.extra_items;
  if (updates.inspection_photos !== undefined) payload.inspection_photos = updates.inspection_photos;
  if (updates.slip_verification !== undefined) payload.slip_verification = updates.slip_verification;

  let updatedBooking: Booking;

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('bookings')
      .update(payload)
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) {
      if (isMissingColumnError(error)) {
        throw new Error(MISSING_SCHEMA_MESSAGE);
      }
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`อัปเดตรายการไม่สำเร็จ: ${error.message}`);
    }
    if (!data) {
      throw new Error('ไม่พบรายการจองที่ต้องการแก้ไข');
    }
    updatedBooking = normalizeBookingRow(data as Record<string, unknown>);
  } else {
    const store = loadDemoStore();
    const idx = store.bookings.findIndex((b) => b.id === id);
    if (idx < 0) {
      throw new Error('ไม่พบรายการจองที่ต้องการแก้ไข');
    }

    store.bookings[idx] = {
      ...store.bookings[idx],
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.bay_number !== undefined ? { bay_number: updates.bay_number } : {}),
      ...(updates.admin_note !== undefined ? { admin_note: updates.admin_note.trim() } : {}),
      ...(updates.assigned_staff !== undefined ? { assigned_staff: updates.assigned_staff.trim() } : {}),
      ...(updates.booking_date !== undefined ? { booking_date: updates.booking_date } : {}),
      ...(updates.time_slot !== undefined ? { time_slot: updates.time_slot } : {}),
      ...(updates.payment_method !== undefined ? { payment_method: updates.payment_method } : {}),
      ...(updates.payment_status !== undefined ? { payment_status: updates.payment_status } : {}),
      ...(updates.payment_slip_data !== undefined
        ? { payment_slip_data: updates.payment_slip_data }
        : {}),
      ...(updates.paid_at !== undefined ? { paid_at: updates.paid_at } : {}),
      ...(updates.total_price !== undefined ? { total_price: Math.max(0, Math.round(updates.total_price)) } : {}),
      ...(updates.extra_items !== undefined ? { extra_items: updates.extra_items } : {}),
      ...(updates.inspection_photos !== undefined ? { inspection_photos: updates.inspection_photos } : {}),
      ...(updates.slip_verification !== undefined ? { slip_verification: updates.slip_verification } : {}),
      updated_at: new Date().toISOString(),
    };
    saveDemoStore(store);
    updatedBooking = store.bookings[idx];
  }

  if (updates.payment_status !== undefined) {
    const actionLabel =
      updates.payment_status === 'paid'
        ? 'ยืนยันรับเงินแล้ว'
        : updates.payment_status === 'rejected'
          ? 'ปฏิเสธสลิปโอนเงิน'
          : updates.payment_status === 'slip_uploaded'
            ? 'ลูกค้าแนบสลิปโอนเงิน'
            : 'รีเซ็ตสถานะการชำระเงิน';
    void recordAuditLog({
      category: 'payment',
      action: `payment_${updates.payment_status}`,
      actor: updates.payment_status === 'slip_uploaded' ? updatedBooking.customer_name : 'เจ้าของร้าน',
      targetRef: updatedBooking.booking_code,
      summary: `${actionLabel} • ${updatedBooking.customer_name} (${updatedBooking.payment_method === 'promptpay' ? 'PromptPay' : 'เงินสด'})`,
      amount: updatedBooking.total_price,
      details: {
        payment_method: updatedBooking.payment_method,
        payment_status: updatedBooking.payment_status,
      },
    });
  } else if (updates.status !== undefined) {
    void recordAuditLog({
      category: 'booking',
      action: `booking_status_${updates.status}`,
      actor: 'เจ้าของร้าน',
      targetRef: updatedBooking.booking_code,
      summary: `เปลี่ยนสถานะคิว ${updatedBooking.booking_code} (${updatedBooking.customer_name}) → ${updates.status}`,
      amount: updatedBooking.total_price,
      details: { status: updates.status },
    });
  } else if (updates.bay_number !== undefined || updates.admin_note !== undefined) {
    void recordAuditLog({
      category: 'booking',
      action: 'booking_details_updated',
      actor: 'เจ้าของร้าน',
      targetRef: updatedBooking.booking_code,
      summary: `อัปเดตคิว ${updatedBooking.booking_code}${updates.bay_number !== undefined ? ` • ช่อง ${updates.bay_number ?? '-'}` : ''}${updates.admin_note !== undefined ? ` • โน้ต: "${updates.admin_note.trim()}"` : ''}`,
      amount: updatedBooking.total_price,
    });
  }

  return updatedBooking;
}

export async function submitBookingPaymentSlip(
  bookingId: string,
  slipDataUrl: string,
  options?: {
    bookingCode?: string;
    customerPhone?: string;
    verification?: SlipVerificationResult | null;
  },
): Promise<Booking> {
  const validSource =
    slipDataUrl.startsWith('data:image/') ||
    slipDataUrl.startsWith('https://') ||
    slipDataUrl.startsWith('http://');
  if (!validSource) {
    throw new Error('ไฟล์สลิปไม่ถูกต้อง กรุณาเลือกรูปภาพใหม่');
  }

  if (isSupabaseConfigured() && options?.bookingCode && options?.customerPhone) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('customer_submit_slip', {
      p_booking_code: options.bookingCode,
      p_phone: normalizePhone(options.customerPhone),
      p_slip_url: slipDataUrl,
      p_verification: options.verification ?? null,
    });
    if (!error && data) {
      const updated = normalizeBookingRow(data as Record<string, unknown>);
      void recordAuditLog({
        category: 'payment',
        action: 'payment_slip_uploaded',
        actor: updated.customer_name,
        targetRef: updated.booking_code,
        summary: `ลูกค้าแนบสลิปโอนเงิน • ${updated.customer_name} (PromptPay)`,
        amount: updated.total_price,
      });
      return updated;
    }
  }

  return updateBookingDetails(bookingId, {
    payment_method: 'promptpay',
    payment_status: 'slip_uploaded',
    payment_slip_data: slipDataUrl,
    ...(options?.verification !== undefined ? { slip_verification: options.verification } : {}),
  });
}

export async function updateBookingPaymentStatus(
  bookingId: string,
  paymentStatus: PaymentStatus,
  paymentMethod?: PaymentMethod,
): Promise<Booking> {
  return updateBookingDetails(bookingId, {
    payment_status: paymentStatus,
    ...(paymentMethod ? { payment_method: paymentMethod } : {}),
    paid_at: paymentStatus === 'paid' ? new Date().toISOString() : null,
  });
}

export async function updateBookingStatus(id: string, status: BookingStatus): Promise<Booking> {
  return updateBookingDetails(id, { status });
}

export function subscribeBookingsRealtime(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => { };

  if (!isSupabaseConfigured()) {
    const handler = () => onChange();
    window.addEventListener('lek-carcare-bookings-change', handler);
    return () => window.removeEventListener('lek-carcare-bookings-change', handler);
  }

  const supabase = getSupabaseClient();
  const channelName = `lek-bookings-rt-${Math.random().toString(36).slice(2, 8)}`;
  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'bookings' },
      () => onChange(),
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function getTodayLiveSnapshot(): Promise<TodayLiveSnapshot> {
  const todayDate = getTodayBangkok();
  const availability = await getDailyAvailability(todayDate);

  let washingCount = 0;
  let pendingCount = 0;

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const rpcRes = await supabase.rpc('get_slot_occupancy', { p_date: todayDate });
    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      for (const row of rpcRes.data as Array<{ status?: string }>) {
        if (row.status === 'washing') washingCount += 1;
        else if (row.status === 'pending') pendingCount += 1;
      }
    } else {
      const todayData = await getBookingsByDate(todayDate).catch(() => null);
      if (todayData) {
        washingCount = todayData.summary.washing;
        pendingCount = todayData.summary.pending;
      }
    }
  } else {
    const todayData = await getBookingsByDate(todayDate);
    washingCount = todayData.summary.washing;
    pendingCount = todayData.summary.pending;
  }

  const availableSlots = availability.slots.filter((s) => s.status === 'available');
  return {
    todayDate,
    isClosed: availability.isClosed,
    closedReason: availability.closedReason,
    capacityPerSlot: availability.capacityPerSlot,
    washingCount,
    pendingCount,
    availableSlotsCount: availableSlots.length,
    nextAvailableSlot: availableSlots[0]?.time ?? null,
  };
}

// ============================================================================
// Analytics & CSV Export Data
// ============================================================================

export async function getAnalyticsReport(
  preset: 'today' | '7d' | 'month' | 'all',
): Promise<{ report: AnalyticsReport; bookings: Booking[] }> {
  const { fromDate } = getDateRangeBangkok(preset);
  let bookings: Booking[] = [];

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('bookings')
      .select('*')
      .order('booking_date', { ascending: false })
      .order('time_slot', { ascending: false });

    if (fromDate) {
      query = query.gte('booking_date', fromDate);
    }

    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error)) {
        bookings = [];
      } else {
        throw new Error(`ไม่สามารถโหลดรายงานยอดขายได้: ${error.message}`);
      }
    } else {
      bookings = (data ?? []).map((r) => normalizeBookingRow(r as Record<string, unknown>));
    }
  } else {
    const store = loadDemoStore();
    bookings = store.bookings
      .filter((b) => (!fromDate ? true : b.booking_date >= fromDate))
      .sort((a, b) => b.booking_date.localeCompare(a.booking_date));
  }

  const validBookings = bookings.filter((b) => b.status !== 'cancelled');
  const completedCount = bookings.filter((b) => b.status === 'completed').length;
  const activeCount = bookings.filter(
    (b) => b.status === 'pending' || b.status === 'washing',
  ).length;
  const cancelledCount = bookings.filter((b) => b.status === 'cancelled').length;
  const totalRevenue = validBookings.reduce((sum, b) => sum + Number(b.total_price ?? 0), 0);
  const avgTicket = validBookings.length > 0 ? Math.round(totalRevenue / validBookings.length) : 0;

  // Repeat customers (by normalized phone)
  const phoneCounts = new Map<string, number>();
  for (const b of validBookings) {
    const p = normalizePhone(b.customer_phone);
    if (p) phoneCounts.set(p, (phoneCounts.get(p) ?? 0) + 1);
  }
  const repeatCustomers = Array.from(phoneCounts.values()).filter((c) => c >= 2).length;

  // Daily series (sorted ascending, up to 14 recent days)
  const dailyMap = new Map<string, { revenue: number; count: number }>();
  for (const b of validBookings) {
    const entry = dailyMap.get(b.booking_date) ?? { revenue: 0, count: 0 };
    entry.revenue += Number(b.total_price ?? 0);
    entry.count += 1;
    dailyMap.set(b.booking_date, entry);
  }
  const dailySeries = Array.from(dailyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-14)
    .map(([date, val]) => {
      const { day, month } = parseDateParts(date);
      return {
        date,
        label: `${day} ${THAI_MONTHS_SHORT[month - 1] ?? ''}`,
        revenue: val.revenue,
        count: val.count,
      };
    });

  // Top services
  const svcMap = new Map<string, { count: number; revenue: number }>();
  for (const b of validBookings) {
    const entry = svcMap.get(b.service_name) ?? { count: 0, revenue: 0 };
    entry.count += 1;
    entry.revenue += Number(b.total_price ?? 0);
    svcMap.set(b.service_name, entry);
  }
  const topServices = Array.from(svcMap.entries())
    .map(([name, val]) => ({ name, ...val }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  // Peak slots
  const slotMap = new Map<string, number>();
  for (const b of validBookings) {
    slotMap.set(b.time_slot, (slotMap.get(b.time_slot) ?? 0) + 1);
  }
  const peakSlots = Array.from(slotMap.entries())
    .map(([slot, count]) => ({ slot, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // Per-staff performance
  const staffMap = new Map<string, { count: number; revenue: number }>();
  for (const b of validBookings) {
    const staffName = b.assigned_staff?.trim();
    if (!staffName) continue;
    const entry = staffMap.get(staffName) ?? { count: 0, revenue: 0 };
    entry.count += 1;
    entry.revenue += Number(b.total_price ?? 0);
    staffMap.set(staffName, entry);
  }
  const staffStats = Array.from(staffMap.entries())
    .map(([name, val]) => ({ name, ...val }))
    .sort((a, b) => b.revenue - a.revenue);

  return {
    report: {
      totalBookings: validBookings.length,
      completedCount,
      activeCount,
      cancelledCount,
      totalRevenue,
      avgTicket,
      repeatCustomers,
      dailySeries,
      topServices,
      peakSlots,
      staffStats,
    },
    bookings,
  };
}

// ============================================================================
// Reschedule Booking
// ============================================================================

export async function rescheduleBooking(params: {
  bookingId: string;
  bookingCode?: string;
  customerPhone?: string;
  newDate: string;
  newTimeSlot: string;
  actor?: string;
  bypassLeadTime?: boolean;
}): Promise<Booking> {
  const {
    bookingId,
    bookingCode,
    customerPhone,
    newDate,
    newTimeSlot,
    actor = 'เจ้าของร้าน',
    bypassLeadTime = false,
  } = params;
  if (!isValidDateString(newDate)) {
    throw new Error('รูปแบบวันที่ใหม่ไม่ถูกต้อง');
  }
  if (!bypassLeadTime && isPastDateBangkok(newDate)) {
    throw new Error('ไม่สามารถเลื่อนคิวไปวันที่ผ่านมาแล้วได้');
  }

  const settings = await getShopSettings();
  const validSlots = generateTimeSlots(
    settings.slot_start_time,
    settings.slot_end_time,
    settings.slot_interval_minutes,
  );
  if (!validSlots.includes(newTimeSlot)) {
    throw new Error('ช่วงเวลาที่เลือกไม่อยู่ในช่วงเวลาทำการของร้าน');
  }
  if (!bypassLeadTime && isPastSlotBangkok(newDate, newTimeSlot)) {
    throw new Error('ช่วงเวลาที่เลือกผ่านไปแล้ว กรุณาเลือกเวลาถัดไป');
  }

  let existing: Booking | null = null;
  if (isSupabaseConfigured()) {
    if (bookingCode) {
      const found = await findBookingsByPhoneOrCode({ code: bookingCode });
      existing = found.find((b) => b.id === bookingId) ?? found[0] ?? null;
    } else if (customerPhone) {
      const found = await findBookingsByPhoneOrCode({ phone: customerPhone });
      existing = found.find((b) => b.id === bookingId) ?? null;
    } else {
      const sb = getSupabaseClient();
      const { data, error } = await sb.from('bookings').select('*').eq('id', bookingId).maybeSingle();
      if (error) throw new Error(`ตรวจสอบรายการจองไม่สำเร็จ: ${error.message}`);
      if (data) existing = normalizeBookingRow(data as Record<string, unknown>);
    }
  } else {
    const store = loadDemoStore();
    existing = store.bookings.find((b) => b.id === bookingId) ?? null;
  }

  if (!existing) throw new Error('ไม่พบรายการจองที่ต้องการเลื่อนคิว');
  if (existing.status === 'cancelled' || existing.status === 'completed') {
    throw new Error('ไม่สามารถเลื่อนคิวที่เสร็จสิ้นหรือยกเลิกแล้วได้');
  }
  if (!bypassLeadTime && existing.status !== 'pending') {
    throw new Error('สามารถเลื่อนคิวได้เฉพาะรายการที่ยังรอรับบริการเท่านั้น');
  }

  if (existing.booking_date !== newDate || existing.time_slot !== newTimeSlot) {
    const availability = await getDailyAvailability(newDate, existing.duration_minutes);
    if (availability.isClosed && !bypassLeadTime) {
      throw new Error(`วันที่เลือกปิดให้บริการ (${availability.closedReason ?? 'วันหยุดร้าน'})`);
    }
    const slotInfo = availability.slots.find((s) => s.time === newTimeSlot);
    if (!bypassLeadTime && (!slotInfo || slotInfo.status !== 'available')) {
      throw new Error('ช่วงเวลาที่เลือกเต็มแล้ว กรุณาเลือกเวลาอื่น');
    }
  }

  let updated: Booking;
  if (isSupabaseConfigured() && !bypassLeadTime) {
    const sb = getSupabaseClient();
    const { data, error } = await sb.rpc('customer_reschedule_booking', {
      p_booking_code: existing.booking_code,
      p_phone: normalizePhone(existing.customer_phone),
      p_new_date: newDate,
      p_new_slot: newTimeSlot,
    });
    if (!error && data) {
      updated = normalizeBookingRow(data as Record<string, unknown>);
    } else {
      updated = await updateBookingDetails(bookingId, {
        booking_date: newDate,
        time_slot: newTimeSlot,
      });
    }
  } else {
    updated = await updateBookingDetails(bookingId, {
      booking_date: newDate,
      time_slot: newTimeSlot,
    });
  }

  void recordAuditLog({
    category: 'booking',
    action: 'booking_rescheduled',
    actor,
    targetRef: updated.booking_code,
    summary: `เลื่อนคิว ${updated.booking_code} (${updated.customer_name}) จาก ${existing.booking_date} ${existing.time_slot} → ${newDate} ${newTimeSlot}`,
    details: {
      old_date: existing.booking_date,
      old_slot: existing.time_slot,
      new_date: newDate,
      new_slot: newTimeSlot,
    },
  });

  return updated;
}

// ============================================================================
// Loyalty Redemptions
// ============================================================================

const LOCAL_REDEMPTIONS_KEY = 'lek_carcare_local_redemptions_v1';

function readLocalRedemptions(): LoyaltyRedemption[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_REDEMPTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LoyaltyRedemption[]) : [];
  } catch {
    return [];
  }
}

function writeLocalRedemptions(list: LoyaltyRedemption[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_REDEMPTIONS_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
}

export async function listLoyaltyRedemptionsByPhone(phone: string): Promise<LoyaltyRedemption[]> {
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone) return [];

  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('loyalty_redemptions')
      .select('*')
      .eq('customer_phone', cleanPhone)
      .order('created_at', { ascending: false });

    if (!error && data) {
      return data as LoyaltyRedemption[];
    }
    if (error && !isMissingTableError(error)) {
      return [];
    }
  }

  return readLocalRedemptions().filter((r) => normalizePhone(r.customer_phone) === cleanPhone);
}

export async function redeemLoyaltyReward(params: {
  phone: string;
  pointsUsed: number;
  bookingCode?: string;
  note?: string;
  redeemedBy?: string;
}): Promise<LoyaltyRedemption> {
  const cleanPhone = normalizePhone(params.phone);
  if (!cleanPhone) throw new Error('เบอร์โทรศัพท์ไม่ถูกต้อง');

  const summary = await getLoyaltySummaryByPhone(cleanPhone);
  if (!summary || summary.availableFreeWashes <= 0) {
    throw new Error('ลูกค้ายังไม่มีสิทธิ์ล้างรถฟรีคงเหลือสำหรับแลก');
  }

  const payload = {
    customer_phone: cleanPhone,
    points_used: Math.max(3, Math.round(params.pointsUsed)),
    booking_code: (params.bookingCode ?? '').trim(),
    note: (params.note ?? 'แลกสิทธิ์ล้างรถฟรี').trim(),
    redeemed_by: (params.redeemedBy ?? 'เจ้าของร้าน').trim(),
  };

  let created: LoyaltyRedemption;
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('loyalty_redemptions')
      .insert(payload)
      .select()
      .single();

    if (!error && data) {
      created = data as LoyaltyRedemption;
    } else if (error && !isMissingTableError(error)) {
      throw new Error(`บันทึกการแลกแต้มไม่สำเร็จ: ${error.message}`);
    } else {
      created = { id: createUuid(), ...payload, created_at: new Date().toISOString() };
      writeLocalRedemptions([created, ...readLocalRedemptions()]);
    }
  } else {
    created = { id: createUuid(), ...payload, created_at: new Date().toISOString() };
    writeLocalRedemptions([created, ...readLocalRedemptions()]);
  }

  void recordAuditLog({
    category: 'booking',
    action: 'loyalty_redeemed',
    actor: payload.redeemed_by,
    targetRef: cleanPhone,
    summary: `แลกสิทธิ์ล้างรถฟรี (-${payload.points_used} แต้ม) เบอร์ ${cleanPhone}`,
    details: payload,
  });

  return created;
}

// ============================================================================
// Promo Codes
// ============================================================================

const LOCAL_PROMOS_KEY = 'lek_carcare_local_promos_v1';

const DEFAULT_LOCAL_PROMOS: PromoCode[] = [
  {
    id: 'promo-carcare50',
    code: 'CARCARE50',
    description: 'ส่วนลดต้อนรับสมาชิกใหม่ 50 บาท',
    discount_type: 'fixed',
    discount_value: 50,
    min_spend: 200,
    is_active: true,
    usage_count: 0,
    created_at: new Date().toISOString(),
  },
];

function readLocalPromos(): PromoCode[] {
  if (typeof window === 'undefined') return [...DEFAULT_LOCAL_PROMOS];
  try {
    const raw = window.localStorage.getItem(LOCAL_PROMOS_KEY);
    if (!raw) return [...DEFAULT_LOCAL_PROMOS];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PromoCode[]) : [...DEFAULT_LOCAL_PROMOS];
  } catch {
    return [...DEFAULT_LOCAL_PROMOS];
  }
}

function writeLocalPromos(list: PromoCode[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_PROMOS_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
}

export async function listPromoCodes(): Promise<PromoCode[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('promo_codes')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      return data as PromoCode[];
    }
    if (error && !isMissingTableError(error)) {
      throw new Error(`โหลดโค้ดส่วนลดไม่สำเร็จ: ${error.message}`);
    }
  }
  return readLocalPromos();
}

export async function validatePromoCode(
  codeRaw: string,
  subtotal: number,
): Promise<{ promo: PromoCode; discountAmount: number }> {
  const code = codeRaw.trim().toUpperCase();
  if (!code) throw new Error('กรุณากรอกรหัสส่วนลด');

  const all = await listPromoCodes();
  const promo = all.find((p) => p.code.toUpperCase() === code);
  if (!promo) throw new Error(`ไม่พบโค้ดส่วนลด "${code}"`);
  if (!promo.is_active) throw new Error(`โค้ดส่วนลด "${code}" ปิดใช้งานแล้ว`);
  if (subtotal < promo.min_spend) {
    throw new Error(`โค้ด "${code}" ใช้ได้เมื่อยอดบริการขั้นต่ำ ฿${promo.min_spend} ขึ้นไป`);
  }

  const rawDiscount =
    promo.discount_type === 'percent'
      ? Math.round((subtotal * promo.discount_value) / 100)
      : promo.discount_value;
  const discountAmount = Math.min(subtotal, Math.max(0, rawDiscount));

  return { promo, discountAmount };
}

export async function incrementPromoUsage(codeRaw: string): Promise<void> {
  const code = codeRaw.trim().toUpperCase();
  if (!code) return;

  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { error } = await sb.rpc('increment_promo_usage', { p_code: code });
    if (!error) return;
  }

  const list = readLocalPromos().map((p) =>
    p.code.toUpperCase() === code ? { ...p, usage_count: (p.usage_count ?? 0) + 1 } : p,
  );
  writeLocalPromos(list);
}

export async function upsertPromoCode(input: {
  id?: string;
  code: string;
  description?: string;
  discount_type: 'fixed' | 'percent';
  discount_value: number;
  min_spend: number;
  is_active: boolean;
}): Promise<PromoCode> {
  const cleanCode = input.code.trim().toUpperCase().replace(/\s+/g, '');
  if (cleanCode.length < 3) throw new Error('รหัสโค้ดต้องมีอย่างน้อย 3 ตัวอักษร');
  const discountValue = Math.round(Number(input.discount_value));
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    throw new Error('มูลค่าส่วนลดต้องมากกว่า 0');
  }
  if (input.discount_type === 'percent' && discountValue > 100) {
    throw new Error('ส่วนลดเปอร์เซ็นต์ต้องไม่เกิน 100%');
  }
  const minSpend = Math.max(0, Math.round(Number(input.min_spend || 0)));

  const payload = {
    code: cleanCode,
    description: (input.description ?? '').trim(),
    discount_type: input.discount_type,
    discount_value: discountValue,
    min_spend: minSpend,
    is_active: Boolean(input.is_active),
  };

  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const res = input.id
      ? await sb.from('promo_codes').update(payload).eq('id', input.id).select().single()
      : await sb.from('promo_codes').insert(payload).select().single();

    if (!res.error && res.data) {
      return res.data as PromoCode;
    }
    if (res.error && !isMissingTableError(res.error)) {
      throw new Error(`บันทึกโค้ดส่วนลดไม่สำเร็จ: ${res.error.message}`);
    }
  }

  const list = readLocalPromos();
  if (input.id) {
    const next = list.map((p) => (p.id === input.id ? { ...p, ...payload } : p));
    writeLocalPromos(next);
    return next.find((p) => p.id === input.id)!;
  }
  const created: PromoCode = {
    id: createUuid(),
    ...payload,
    usage_count: 0,
    created_at: new Date().toISOString(),
  };
  writeLocalPromos([created, ...list]);
  return created;
}

export async function deletePromoCode(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { error } = await sb.from('promo_codes').delete().eq('id', id);
    if (!error) return;
    if (!isMissingTableError(error)) {
      throw new Error(`ลบโค้ดส่วนลดไม่สำเร็จ: ${error.message}`);
    }
  }
  writeLocalPromos(readLocalPromos().filter((p) => p.id !== id));
}

// ============================================================================
// Shop Expenses (รายจ่ายร้าน & กำไรสุทธิ)
// ============================================================================

const LOCAL_EXPENSES_KEY = 'lek_carcare_local_expenses_v1';

function readLocalExpenses(): ShopExpense[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_EXPENSES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ShopExpense[]) : [];
  } catch {
    return [];
  }
}

function writeLocalExpenses(list: ShopExpense[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_EXPENSES_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
}

export async function listShopExpenses(
  preset: 'today' | '7d' | 'month' | 'all',
): Promise<ShopExpense[]> {
  const { fromDate } = getDateRangeBangkok(preset);

  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    let query = sb
      .from('shop_expenses')
      .select('*')
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (fromDate) {
      query = query.gte('expense_date', fromDate);
    }
    const { data, error } = await query;
    if (!error && data) {
      return data as ShopExpense[];
    }
    if (error && !isMissingTableError(error)) {
      throw new Error(`โหลดรายการรายจ่ายไม่สำเร็จ: ${error.message}`);
    }
  }

  return readLocalExpenses()
    .filter((e) => (!fromDate ? true : e.expense_date >= fromDate))
    .sort((a, b) => b.expense_date.localeCompare(a.expense_date));
}

export async function addShopExpense(input: {
  expense_date: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  note?: string;
}): Promise<ShopExpense> {
  if (!isValidDateString(input.expense_date)) throw new Error('วันที่รายจ่ายไม่ถูกต้อง');
  const title = input.title.trim();
  if (!title) throw new Error('กรุณากรอกรายการรายจ่าย');
  const amount = Math.round(Number(input.amount));
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('จำนวนเงินต้องมากกว่า 0');

  const payload = {
    expense_date: input.expense_date,
    category: input.category,
    title,
    amount,
    note: (input.note ?? '').trim(),
  };

  let created: ShopExpense;
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb.from('shop_expenses').insert(payload).select().single();
    if (!error && data) {
      created = data as ShopExpense;
    } else if (error && !isMissingTableError(error)) {
      throw new Error(`บันทึกรายจ่ายไม่สำเร็จ: ${error.message}`);
    } else {
      created = { id: createUuid(), ...payload, created_at: new Date().toISOString() };
      writeLocalExpenses([created, ...readLocalExpenses()]);
    }
  } else {
    created = { id: createUuid(), ...payload, created_at: new Date().toISOString() };
    writeLocalExpenses([created, ...readLocalExpenses()]);
  }

  void recordAuditLog({
    category: 'settings',
    action: 'expense_added',
    actor: 'เจ้าของร้าน',
    targetRef: created.expense_date,
    summary: `บันทึกรายจ่าย "${created.title}"`,
    amount: created.amount,
    details: payload,
  });

  return created;
}

export async function deleteShopExpense(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { error } = await sb.from('shop_expenses').delete().eq('id', id);
    if (!error) return;
    if (!isMissingTableError(error)) {
      throw new Error(`ลบรายการรายจ่ายไม่สำเร็จ: ${error.message}`);
    }
  }
  writeLocalExpenses(readLocalExpenses().filter((e) => e.id !== id));
}


// ============================================================================
// Shop Staff (รายชื่อช่าง / พนักงาน)
// ============================================================================

const LOCAL_STAFF_KEY = 'lek_carcare_local_staff_v1';

const DEFAULT_STAFF_LIST: ShopStaff[] = [];

function readLocalStaff(): ShopStaff[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STAFF_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ShopStaff[]) : [];
  } catch {
    return [];
  }
}

function writeLocalStaff(list: ShopStaff[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STAFF_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export async function listShopStaff(): Promise<ShopStaff[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('shop_staff')
      .select('*')
      .order('created_at', { ascending: true });
    if (!error && data) {
      return (data as Record<string, unknown>[]).map((r) => ({
        id: String(r.id),
        name: String(r.name),
        role: String(r.role ?? 'ช่างล้างรถ'),
        phone: String(r.phone ?? ''),
        commission_rate: Number(r.commission_rate ?? 0),
        auth_email: String(r.auth_email ?? ''),
        can_login: Boolean(r.can_login ?? false),
        is_active: Boolean(r.is_active ?? true),
        created_at: r.created_at ? String(r.created_at) : undefined,
      }));
    }
    if (error && !isMissingTableError(error)) {
      throw new Error(`โหลดรายชื่อช่างไม่สำเร็จ: ${error.message}`);
    }
  }
  return readLocalStaff();
}

export async function upsertShopStaff(input: {
  id?: string;
  name: string;
  role?: string;
  phone?: string;
  commission_rate?: number;
  auth_email?: string;
  can_login?: boolean;
  is_active?: boolean;
}): Promise<ShopStaff> {
  const name = input.name.trim();
  if (!name) throw new Error('กรุณากรอกชื่อช่างหรือพนักงาน');
  const role = (input.role ?? 'ช่างล้างรถ').trim() || 'ช่างล้างรถ';
  const phone = normalizePhone(input.phone ?? '');
  const commission = Math.min(100, Math.max(0, Math.round(Number(input.commission_rate ?? 0))));
  const authEmail = (input.auth_email ?? '').trim().toLowerCase();
  const canLogin = Boolean(input.can_login && authEmail);
  const isActive = input.is_active ?? true;

  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const payload = {
      name,
      role,
      phone,
      commission_rate: commission,
      auth_email: authEmail,
      can_login: canLogin,
      is_active: isActive,
    };
    const query = input.id
      ? sb.from('shop_staff').update(payload).eq('id', input.id).select().single()
      : sb.from('shop_staff').insert(payload).select().single();
    let { data, error } = await query;
    if (error && isMissingColumnError(error)) {
      const legacyPayload = {
        name,
        role,
        phone,
        commission_rate: commission,
        is_active: isActive,
      };
      const retry = input.id
        ? await sb.from('shop_staff').update(legacyPayload).eq('id', input.id).select().single()
        : await sb.from('shop_staff').insert(legacyPayload).select().single();
      data = retry.data;
      error = retry.error;
    }
    if (!error && data) {
      return {
        id: String(data.id),
        name: String(data.name),
        role: String(data.role ?? role),
        phone: String(data.phone ?? ''),
        commission_rate: Number(data.commission_rate ?? 0),
        auth_email: String(data.auth_email ?? authEmail),
        can_login: Boolean(data.can_login ?? canLogin),
        is_active: Boolean(data.is_active ?? true),
        created_at: data.created_at ? String(data.created_at) : undefined,
      };
    }
    if (error && !isMissingTableError(error)) {
      throw new Error(`บันทึกรายชื่อช่างไม่สำเร็จ: ${error.message}`);
    }
  }

  const list = readLocalStaff();
  const idx = input.id
    ? list.findIndex((s) => s.id === input.id)
    : list.findIndex((s) => s.name === name);
  const item: ShopStaff = {
    id: input.id ?? `staff-${Date.now()}`,
    name,
    role,
    phone,
    commission_rate: commission,
    auth_email: authEmail,
    can_login: canLogin,
    is_active: isActive,
    created_at: idx >= 0 ? list[idx].created_at : new Date().toISOString(),
  };
  if (idx >= 0) list[idx] = item;
  else list.push(item);
  writeLocalStaff(list);
  return item;
}

export async function deleteShopStaff(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { error } = await sb.from('shop_staff').delete().eq('id', id);
    if (!error) return;
    if (!isMissingTableError(error)) {
      throw new Error(`ลบรายชื่อช่างไม่สำเร็จ: ${error.message}`);
    }
  }
  const list = readLocalStaff().filter((s) => s.id !== id);
  writeLocalStaff(list);
}

// ============================================================================
// Customer Reviews & Ratings (รีวิวหลังรับรถ)
// ============================================================================

const LOCAL_REVIEWS_KEY = 'lek_carcare_local_reviews_v1';

const DEFAULT_REVIEWS: BookingReview[] = [];

function readLocalReviews(): BookingReview[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_REVIEWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BookingReview[]) : [];
  } catch {
    return [];
  }
}

function writeLocalReviews(list: BookingReview[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_REVIEWS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export async function listBookingReviews(options?: {
  includeHidden?: boolean;
}): Promise<BookingReview[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    let query = sb
      .from('booking_reviews')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    if (!options?.includeHidden) {
      query = query.eq('is_published', true);
    }
    const { data, error } = await query;
    if (!error && data) {
      return (data as Record<string, unknown>[]).map((r) => ({
        id: String(r.id),
        booking_id: r.booking_id ? String(r.booking_id) : null,
        booking_code: String(r.booking_code),
        customer_name: String(r.customer_name),
        customer_phone: String(r.customer_phone ?? ''),
        car_model: String(r.car_model ?? ''),
        service_name: String(r.service_name ?? ''),
        rating: Number(r.rating ?? 5),
        comment: String(r.comment ?? ''),
        is_published: Boolean(r.is_published ?? true),
        created_at: String(r.created_at ?? new Date().toISOString()),
      }));
    }
    if (error && !isMissingTableError(error)) {
      throw new Error(`โหลดรีวิวไม่สำเร็จ: ${error.message}`);
    }
  }
  const list = readLocalReviews();
  return options?.includeHidden ? list : list.filter((r) => r.is_published);
}

export async function submitBookingReview(input: {
  booking: Booking;
  rating: number;
  comment: string;
}): Promise<BookingReview> {
  const rating = Math.min(5, Math.max(1, Math.round(input.rating)));
  const comment = input.comment.trim();
  if (input.booking.status !== 'completed') {
    throw new Error('สามารถรีวิวได้หลังจากรับบริการเสร็จสิ้นแล้วเท่านั้น');
  }

  const payload = {
    booking_id: input.booking.id,
    booking_code: input.booking.booking_code,
    customer_name: input.booking.customer_name,
    customer_phone: normalizePhone(input.booking.customer_phone),
    car_model: input.booking.car_model ?? '',
    service_name: input.booking.service_name,
    rating,
    comment,
    is_published: true,
  };

  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('booking_reviews')
      .insert(payload)
      .select()
      .single();
    if (!error && data) {
      return {
        id: String(data.id),
        booking_id: data.booking_id ? String(data.booking_id) : null,
        booking_code: String(data.booking_code),
        customer_name: String(data.customer_name),
        customer_phone: String(data.customer_phone ?? ''),
        car_model: String(data.car_model ?? ''),
        service_name: String(data.service_name ?? ''),
        rating: Number(data.rating ?? 5),
        comment: String(data.comment ?? ''),
        is_published: Boolean(data.is_published ?? true),
        created_at: String(data.created_at ?? new Date().toISOString()),
      };
    }
    if (error) {
      if (error.code === '23505') {
        throw new Error('คิวนี้ได้ส่งรีวิวไปแล้ว ขอบคุณมากครับ');
      }
      if (!isMissingTableError(error)) {
        throw new Error(`ส่งรีวิวไม่สำเร็จ: ${error.message}`);
      }
    }
  }

  const list = readLocalReviews();
  if (list.some((r) => r.booking_code === input.booking.booking_code)) {
    throw new Error('คิวนี้ได้ส่งรีวิวไปแล้ว ขอบคุณมากครับ');
  }
  const created: BookingReview = {
    id: `rev-${Date.now()}`,
    ...payload,
    created_at: new Date().toISOString(),
  };
  writeLocalReviews([created, ...list]);
  return created;
}

export async function toggleReviewPublished(id: string, isPublished: boolean): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { error } = await sb
      .from('booking_reviews')
      .update({ is_published: isPublished })
      .eq('id', id);
    if (!error) return;
    if (!isMissingTableError(error)) {
      throw new Error(`อัปเดตสถานะรีวิวไม่สำเร็จ: ${error.message}`);
    }
  }
  const list = readLocalReviews().map((r) =>
    r.id === id ? { ...r, is_published: isPublished } : r,
  );
  writeLocalReviews(list);
}

export async function deleteBookingReview(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { error } = await sb.from('booking_reviews').delete().eq('id', id);
    if (!error) return;
    if (!isMissingTableError(error)) {
      throw new Error(`ลบรีวิวไม่สำเร็จ: ${error.message}`);
    }
  }
  writeLocalReviews(readLocalReviews().filter((r) => r.id !== id));
}

// ============================================================================
// Booking On-Site Extra Items & Vehicle Inspection Photos
// ============================================================================

export async function updateBookingExtraItems(
  booking: Booking,
  nextItems: BookingExtraItem[],
): Promise<Booking> {
  const prevExtraSum = (booking.extra_items ?? []).reduce((s, i) => s + Number(i.price || 0), 0);
  const nextExtraSum = nextItems.reduce((s, i) => s + Number(i.price || 0), 0);
  const basePrice = Math.max(0, Number(booking.total_price ?? 0) - prevExtraSum);
  const nextTotal = Math.max(0, basePrice + nextExtraSum);

  const updated = await updateBookingDetails(booking.id, {
    extra_items: nextItems,
    total_price: nextTotal,
  });

  void recordAuditLog({
    category: 'booking',
    action: 'booking_extra_items_updated',
    actor: 'เจ้าของร้าน',
    targetRef: booking.booking_code,
    summary: `ปรับรายการเสริมหน้างานคิว ${booking.booking_code} (${nextItems.length} รายการ • ยอดรวมใหม่ ฿${nextTotal.toLocaleString('th-TH')})`,
    amount: nextTotal,
    details: { extra_items: nextItems },
  });

  return updated;
}

export async function addBookingInspectionPhoto(
  booking: Booking,
  photo: { stage: 'before' | 'after'; url: string; note?: string },
): Promise<Booking> {
  const nextPhotos: InspectionPhoto[] = [
    ...(booking.inspection_photos ?? []),
    {
      id: `insp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      stage: photo.stage,
      url: photo.url,
      note: (photo.note ?? '').trim(),
      created_at: new Date().toISOString(),
    },
  ];
  return updateBookingDetails(booking.id, {
    inspection_photos: nextPhotos,
  });
}

export async function removeBookingInspectionPhoto(
  booking: Booking,
  photoId: string,
): Promise<Booking> {
  const nextPhotos = (booking.inspection_photos ?? []).filter((p) => p.id !== photoId);
  return updateBookingDetails(booking.id, {
    inspection_photos: nextPhotos,
  });
}
