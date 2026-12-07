import type {
  AdminBookingsSummary,
  AnnouncementTheme,
  Booking,
  BookingStatus,
  CarType,
  ClosedDate,
  DailyAvailability,
  PublicShopSettings,
  ServiceCategory,
  ServicePackage,
  ShopSettings,
  StoreAnnouncement,
  TimeSlotAvailability,
} from '@/types/booking';
import { getServicePrice, isValidAnnouncementTheme } from '@/types/booking';
import {
  THAI_WEEKDAYS_FULL,
  generateBookingCode,
  generateTimeSlots,
  getWeekdayIndex,
  isPastDateBangkok,
  isPastSlotBangkok,
  isValidDateString,
  isValidTimeString,
  normalizePhone,
  slotToMinutes,
} from './date-utils';
import { createInitialDemoState, INITIAL_SERVICES, type DemoStoreState } from './demo-seed';
import { DEFAULT_ANNOUNCEMENT, DEFAULT_SHOP_SETTINGS } from './shop-info';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';

const LOCAL_STORAGE_KEY = 'lek_carcare_demo_store_v1';
const ADMIN_SESSION_KEY = 'lek_carcare_admin_session_v1';
const ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const DEFAULT_FALLBACK_PIN = '123456';

const MISSING_SCHEMA_MESSAGE =
  'ยังไม่ได้สร้างตารางใน Supabase กรุณานำไฟล์ database.sql ไปรันใน Supabase SQL Editor ก่อนใช้งาน';

let memoryDemoStore: DemoStoreState | null = null;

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
    } catch {
      // Ignore quota/storage errors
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
    duration_minutes: Number(row.duration_minutes ?? 45),
    features,
    price_eco: Number(row.price_eco ?? 0),
    price_sedan: Number(row.price_sedan ?? 0),
    price_suv: Number(row.price_suv ?? 0),
    price_pickup_van: Number(row.price_pickup_van ?? 0),
    is_active: Boolean(row.is_active ?? true),
    sort_order: Number(row.sort_order ?? 0),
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
  const slotInterval: 30 | 60 = intervalRaw === 30 ? 30 : 60;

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
    closed_weekdays:
      row.closed_weekdays !== undefined
        ? normalizeClosedWeekdays(row.closed_weekdays)
        : [...DEFAULT_SHOP_SETTINGS.closed_weekdays],
    admin_pin: row.admin_pin ? String(row.admin_pin) : null,
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export function stripSecretSettings(settings: ShopSettings): PublicShopSettings {
  const { admin_pin: _ignored, ...publicFields } = settings;
  void _ignored;
  return publicFields;
}

// ============================================================================
// Services CRUD
// ============================================================================

export async function listAllServices(): Promise<ServicePackage[]> {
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
  const priceFields = ['price_eco', 'price_sedan', 'price_suv', 'price_pickup_van'] as const;
  for (const field of priceFields) {
    if (requireAll || input[field] !== undefined) {
      const val = Number(input[field]);
      if (!Number.isFinite(val) || val < 0 || val > 100000) {
        throw new Error('ราคาบริการต้องเป็นตัวเลขตั้งแต่ 0 บาทขึ้นไป');
      }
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
    is_active: input.is_active ?? true,
    sort_order: maxOrder + 1,
  };

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('services')
      .insert(cleanPayload)
      .select()
      .single();

    if (error) {
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`เพิ่มบริการไม่สำเร็จ: ${error.message}`);
    }
    return normalizeServiceRow(data as Record<string, unknown>);
  }

  const store = loadDemoStore();
  store.services.push(cleanPayload);
  saveDemoStore(store);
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
  if (patch.is_active !== undefined) updates.is_active = Boolean(patch.is_active);

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('services')
      .update(updates)
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`แก้ไขบริการไม่สำเร็จ: ${error.message}`);
    }
    if (!data) {
      throw new Error('ไม่พบบริการที่ต้องการแก้ไข');
    }
    return normalizeServiceRow(data as Record<string, unknown>);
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
    return;
  }

  const store = loadDemoStore();
  const before = store.services.length;
  store.services = store.services.filter((s) => s.id !== id);
  if (store.services.length === before) {
    throw new Error('ไม่พบบริการที่ต้องการลบ');
  }
  saveDemoStore(store);
}

// ============================================================================
// Shop Settings & Admin PIN
// ============================================================================

export async function getShopSettings(): Promise<ShopSettings> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('shop_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) return { ...DEFAULT_SHOP_SETTINGS, admin_pin: null };
      throw new Error(`ไม่สามารถโหลดการตั้งค่าร้านได้: ${error.message}`);
    }
    return normalizeShopSettingsRow(data as Record<string, unknown> | null);
  }

  const store = loadDemoStore();
  return normalizeShopSettingsRow(store.shop_settings as unknown as Record<string, unknown>);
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
    const current = await getShopSettings();
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('shop_settings').upsert(
      {
        ...stripSecretSettings(current),
        id: 1,
        admin_pin: cleanPin,
      },
      { onConflict: 'id' },
    );
    if (error) {
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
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

export type ShopSettingsUpdateInput = Partial<Omit<PublicShopSettings, 'id' | 'updated_at'>>;

export async function updateShopSettings(
  patch: ShopSettingsUpdateInput,
): Promise<PublicShopSettings> {
  const current = await getShopSettings();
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
    if (interval !== 30 && interval !== 60) {
      throw new Error('ระยะห่างต่อรอบต้องเป็น 30 หรือ 60 นาที');
    }
    next.slot_interval_minutes = interval;
  }
  if (patch.capacity_per_slot !== undefined) {
    const capacity = Math.round(Number(patch.capacity_per_slot));
    if (!Number.isFinite(capacity) || capacity < 1 || capacity > 20) {
      throw new Error('จำนวนช่องจอดต่อรอบต้องอยู่ระหว่าง 1 ถึง 20 คัน');
    }
    next.capacity_per_slot = capacity;
  }
  if (patch.closed_weekdays !== undefined) {
    next.closed_weekdays = normalizeClosedWeekdays(patch.closed_weekdays);
  }

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('shop_settings')
      .upsert(
        {
          ...stripSecretSettings(next),
          id: 1,
        },
        { onConflict: 'id' },
      )
      .select()
      .single();

    if (error) {
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`บันทึกการตั้งค่าร้านไม่สำเร็จ: ${error.message}`);
    }
    return stripSecretSettings(normalizeShopSettingsRow(data as Record<string, unknown>));
  }

  const store = loadDemoStore();
  store.shop_settings = {
    ...next,
    updated_at: new Date().toISOString(),
  };
  saveDemoStore(store);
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
// Availability & Bookings
// ============================================================================

export async function getDailyAvailability(date: string): Promise<DailyAvailability> {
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

  let bookedRows: Array<{ time_slot: string; status: BookingStatus }> = [];

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('bookings')
      .select('time_slot, status')
      .eq('booking_date', date)
      .neq('status', 'cancelled');

    if (error) {
      if (isMissingTableError(error)) {
        bookedRows = [];
      } else {
        throw new Error(`ไม่สามารถตรวจสอบคิวว่างได้: ${error.message}`);
      }
    } else {
      bookedRows = (data ?? []) as Array<{ time_slot: string; status: BookingStatus }>;
    }
  } else {
    const store = loadDemoStore();
    bookedRows = store.bookings
      .filter((b) => b.booking_date === date && b.status !== 'cancelled')
      .map((b) => ({ time_slot: b.time_slot, status: b.status }));
  }

  const countBySlot = new Map<string, number>();
  for (const row of bookedRows) {
    countBySlot.set(row.time_slot, (countBySlot.get(row.time_slot) ?? 0) + 1);
  }

  const slotList = generateTimeSlots(
    settings.slot_start_time,
    settings.slot_end_time,
    settings.slot_interval_minutes,
  );
  const capacity = settings.capacity_per_slot;

  const slots: TimeSlotAvailability[] = slotList.map((time) => {
    const bookedCount = countBySlot.get(time) ?? 0;
    const remaining = Math.max(0, capacity - bookedCount);

    let status: TimeSlotAvailability['status'] = 'available';
    if (isClosed) {
      status = 'closed';
    } else if (isPastSlotBangkok(date, time)) {
      status = 'past';
    } else if (remaining <= 0) {
      status = 'full';
    }

    return {
      time,
      bookedCount,
      capacity,
      remaining: status === 'closed' ? 0 : remaining,
      status,
    };
  });

  return {
    date,
    isClosed,
    closedReason,
    capacityPerSlot: capacity,
    slotIntervalMinutes: settings.slot_interval_minutes,
    closedWeekdays: settings.closed_weekdays,
    slots,
  };
}

export interface CreateBookingInput {
  customerName: string;
  customerPhone: string;
  licensePlate?: string;
  carType: CarType;
  serviceId: string;
  bookingDate: string;
  timeSlot: string;
}

export async function createBooking(input: CreateBookingInput): Promise<Booking> {
  if (!isValidDateString(input.bookingDate)) {
    throw new Error('กรุณาเลือกวันที่ให้ถูกต้อง');
  }
  if (isPastDateBangkok(input.bookingDate)) {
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
  if (isPastSlotBangkok(input.bookingDate, input.timeSlot)) {
    throw new Error('ช่วงเวลานี้เลยกำหนดเวลาจองแล้ว กรุณาเลือกเวลาถัดไป');
  }

  const services = await listActiveServices();
  const service =
    services.find((s) => s.id === input.serviceId) ??
    INITIAL_SERVICES.find((s) => s.id === input.serviceId);

  if (!service) {
    throw new Error('ไม่พบแพ็กเกจบริการที่เลือก หรือบริการถูกปิดชั่วคราว');
  }

  const availability = await getDailyAvailability(input.bookingDate);
  if (availability.isClosed) {
    throw new Error(
      `วันที่เลือกปิดให้บริการ (${availability.closedReason ?? 'วันหยุดร้าน'}) กรุณาเลือกวันอื่น`,
    );
  }

  const targetSlot = availability.slots.find((s) => s.time === input.timeSlot);
  if (!targetSlot || targetSlot.status !== 'available') {
    throw new Error('ช่วงเวลานี้เต็มแล้ว กรุณาเลือกช่วงเวลาอื่น');
  }

  const totalPrice = getServicePrice(service, input.carType);
  const cleanPhone = normalizePhone(input.customerPhone);
  const cleanName = input.customerName.trim();
  const cleanPlate = (input.licensePlate ?? '').trim();
  const bookingCode = generateBookingCode(input.bookingDate);

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('bookings')
      .insert({
        booking_code: bookingCode,
        customer_name: cleanName,
        customer_phone: cleanPhone,
        license_plate: cleanPlate,
        car_type: input.carType,
        service_id: service.id,
        service_name: service.name,
        total_price: totalPrice,
        duration_minutes: service.duration_minutes,
        booking_date: input.bookingDate,
        time_slot: input.timeSlot,
        status: 'pending',
      })
      .select()
      .single();

    if (error) {
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`ไม่สามารถบันทึกการจองได้: ${error.message}`);
    }
    return data as Booking;
  }

  const store = loadDemoStore();
  const nowIso = new Date().toISOString();
  const newBooking: Booking = {
    id: createUuid(),
    booking_code: bookingCode,
    customer_name: cleanName,
    customer_phone: cleanPhone,
    license_plate: cleanPlate,
    car_type: input.carType,
    service_id: service.id,
    service_name: service.name,
    total_price: totalPrice,
    duration_minutes: service.duration_minutes,
    booking_date: input.bookingDate,
    time_slot: input.timeSlot,
    status: 'pending',
    created_at: nowIso,
    updated_at: nowIso,
  };

  store.bookings.push(newBooking);
  saveDemoStore(store);
  return newBooking;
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
    return (data ?? []) as Booking[];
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
      bookings = (data ?? []) as Booking[];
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

export async function updateBookingStatus(id: string, status: BookingStatus): Promise<Booking> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('bookings')
      .update({ status })
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) throw new Error(MISSING_SCHEMA_MESSAGE);
      throw new Error(`อัปเดตสถานะไม่สำเร็จ: ${error.message}`);
    }
    if (!data) {
      throw new Error('ไม่พบรายการจองที่ต้องการแก้ไข');
    }
    return data as Booking;
  }

  const store = loadDemoStore();
  const idx = store.bookings.findIndex((b) => b.id === id);
  if (idx < 0) {
    throw new Error('ไม่พบรายการจองที่ต้องการแก้ไข');
  }

  store.bookings[idx] = {
    ...store.bookings[idx],
    status,
    updated_at: new Date().toISOString(),
  };
  saveDemoStore(store);
  return store.bookings[idx];
}
