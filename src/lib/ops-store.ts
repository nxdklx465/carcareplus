'use client';

import type {
  BookingStatus,
  CarType,
  DailyClosing,
  InventoryCategory,
  InventoryItem,
  QueueBoardItem,
  WashPass,
} from '@/types/booking';
import { recordAuditLog } from './audit-store';
import { getBookingsByDate } from './client-store';
import { getTodayBangkok, normalizePhone } from './date-utils';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';

const LOCAL_CLOSINGS_KEY = 'lek_carcare_daily_closings_v1';
const LOCAL_PASSES_KEY = 'lek_carcare_wash_passes_v1';
const LOCAL_INVENTORY_KEY = 'lek_carcare_inventory_v1';

function isMissingErr(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: string }).code ?? '');
  const msg = String((err as { message?: string }).message ?? '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function readLocal<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeLocal<T>(key: string, list: T[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

// ============================================================================
// 1. Live TV / Waiting Room Queue Board (/board)
// ============================================================================

export async function getPublicQueueBoard(dateStr = getTodayBangkok()): Promise<QueueBoardItem[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb.rpc('get_public_queue_board', { p_date: dateStr });
    if (!error && Array.isArray(data)) {
      return (data as Record<string, unknown>[]).map((r) => ({
        id: String(r.id),
        booking_code: String(r.booking_code),
        license_plate: String(r.license_plate ?? ''),
        car_model: String(r.car_model ?? ''),
        car_type: String(r.car_type ?? 'sedan') as CarType,
        service_name: String(r.service_name ?? ''),
        time_slot: String(r.time_slot ?? ''),
        bay_number:
          r.bay_number !== null && r.bay_number !== undefined ? Number(r.bay_number) : null,
        assigned_staff: String(r.assigned_staff ?? ''),
        status: String(r.status ?? 'pending') as BookingStatus,
      }));
    }
    if (error && !isMissingErr(error)) {
      throw new Error(`โหลดกระดานคิวสดไม่สำเร็จ: ${error.message}`);
    }
  }

  // Fallback for local mode or before running latest database.sql
  try {
    const { bookings } = await getBookingsByDate(dateStr);
    return bookings
      .filter((b) => b.status !== 'cancelled')
      .map((b) => ({
        id: b.id,
        booking_code: b.booking_code,
        license_plate: b.license_plate ?? '',
        car_model: b.car_model ?? '',
        car_type: b.car_type,
        service_name: b.service_name,
        time_slot: b.time_slot,
        bay_number: b.bay_number ?? null,
        assigned_staff: b.assigned_staff ?? '',
        status: b.status,
      }));
  } catch {
    return [];
  }
}

// ============================================================================
// 2. Daily Cash Closing (ปิดกะ / ปิดยอดเงินสดประจำวัน)
// ============================================================================

export async function listDailyClosings(limit = 14): Promise<DailyClosing[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('daily_closings')
      .select('*')
      .order('closing_date', { ascending: false })
      .limit(limit);

    if (!error && data) {
      return (data as Record<string, unknown>[]).map((r) => ({
        id: String(r.id),
        closing_date: String(r.closing_date),
        opening_cash: Number(r.opening_cash ?? 0),
        cash_sales: Number(r.cash_sales ?? 0),
        promptpay_sales: Number(r.promptpay_sales ?? 0),
        total_expenses: Number(r.total_expenses ?? 0),
        expected_cash: Number(r.expected_cash ?? 0),
        actual_cash: Number(r.actual_cash ?? 0),
        cash_diff: Number(r.cash_diff ?? 0),
        note: String(r.note ?? ''),
        closed_by: String(r.closed_by ?? 'เจ้าของร้าน'),
        created_at: String(r.created_at ?? new Date().toISOString()),
      }));
    }
    if (error && !isMissingErr(error)) {
      throw new Error(`โหลดประวัติปิดยอดไม่สำเร็จ: ${error.message}`);
    }
  }

  return readLocal<DailyClosing>(LOCAL_CLOSINGS_KEY)
    .sort((a, b) => b.closing_date.localeCompare(a.closing_date))
    .slice(0, limit);
}

export async function saveDailyClosing(input: {
  closing_date: string;
  opening_cash: number;
  cash_sales: number;
  promptpay_sales: number;
  total_expenses: number;
  actual_cash: number;
  note?: string;
}): Promise<DailyClosing> {
  const openingCash = Math.max(0, Math.round(input.opening_cash));
  const cashSales = Math.max(0, Math.round(input.cash_sales));
  const promptpaySales = Math.max(0, Math.round(input.promptpay_sales));
  const totalExpenses = Math.max(0, Math.round(input.total_expenses));
  const expectedCash = openingCash + cashSales - totalExpenses;
  const actualCash = Math.max(0, Math.round(input.actual_cash));
  const cashDiff = actualCash - expectedCash;

  const payload = {
    closing_date: input.closing_date,
    opening_cash: openingCash,
    cash_sales: cashSales,
    promptpay_sales: promptpaySales,
    total_expenses: totalExpenses,
    expected_cash: expectedCash,
    actual_cash: actualCash,
    cash_diff: cashDiff,
    note: (input.note ?? '').trim(),
    closed_by: 'เจ้าของร้าน',
  };

  let saved: DailyClosing;

  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('daily_closings')
      .upsert(payload, { onConflict: 'closing_date' })
      .select()
      .single();

    if (!error && data) {
      saved = {
        id: String(data.id),
        closing_date: String(data.closing_date),
        opening_cash: Number(data.opening_cash ?? 0),
        cash_sales: Number(data.cash_sales ?? 0),
        promptpay_sales: Number(data.promptpay_sales ?? 0),
        total_expenses: Number(data.total_expenses ?? 0),
        expected_cash: Number(data.expected_cash ?? 0),
        actual_cash: Number(data.actual_cash ?? 0),
        cash_diff: Number(data.cash_diff ?? 0),
        note: String(data.note ?? ''),
        closed_by: String(data.closed_by ?? 'เจ้าของร้าน'),
        created_at: String(data.created_at ?? new Date().toISOString()),
      };
    } else if (error && !isMissingErr(error)) {
      throw new Error(`บันทึกปิดยอดไม่สำเร็จ: ${error.message}`);
    } else {
      const list = readLocal<DailyClosing>(LOCAL_CLOSINGS_KEY).filter(
        (c) => c.closing_date !== payload.closing_date,
      );
      saved = { id: `close-${Date.now()}`, ...payload, created_at: new Date().toISOString() };
      writeLocal(LOCAL_CLOSINGS_KEY, [saved, ...list]);
    }
  } else {
    const list = readLocal<DailyClosing>(LOCAL_CLOSINGS_KEY).filter(
      (c) => c.closing_date !== payload.closing_date,
    );
    saved = { id: `close-${Date.now()}`, ...payload, created_at: new Date().toISOString() };
    writeLocal(LOCAL_CLOSINGS_KEY, [saved, ...list]);
  }

  void recordAuditLog({
    category: 'payment',
    action: 'daily_closing_saved',
    actor: 'เจ้าของร้าน',
    targetRef: payload.closing_date,
    summary: `ปิดยอดประจำวัน ${payload.closing_date} • เงินสดจริง ฿${actualCash.toLocaleString('th-TH')} (ต่าง ${cashDiff >= 0 ? '+' : ''}฿${cashDiff.toLocaleString('th-TH')}) • PromptPay ฿${promptpaySales.toLocaleString('th-TH')}`,
    amount: cashSales + promptpaySales,
    details: payload,
  });

  return saved;
}

// ============================================================================
// 3. Wash Passes (แพ็กเกจเหมาล้างรถล่วงหน้า / บุฟเฟต์)
// ============================================================================

function normalizePass(r: Record<string, unknown>): WashPass {
  return {
    id: String(r.id),
    customer_name: String(r.customer_name ?? ''),
    customer_phone: String(r.customer_phone ?? ''),
    license_plate: String(r.license_plate ?? ''),
    package_name: String(r.package_name ?? ''),
    total_credits: Number(r.total_credits ?? 6),
    used_credits: Number(r.used_credits ?? 0),
    price_paid: Number(r.price_paid ?? 0),
    expires_at: r.expires_at ? String(r.expires_at) : null,
    note: String(r.note ?? ''),
    is_active: Boolean(r.is_active ?? true),
    created_at: String(r.created_at ?? new Date().toISOString()),
  };
}

export async function listWashPasses(): Promise<WashPass[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('wash_passes')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && data) {
      return (data as Record<string, unknown>[]).map(normalizePass);
    }
    if (error && !isMissingErr(error)) {
      throw new Error(`โหลดแพ็กเกจเหมาไม่สำเร็จ: ${error.message}`);
    }
  }
  return readLocal<WashPass>(LOCAL_PASSES_KEY);
}

export async function lookupCustomerWashPasses(phoneRaw: string): Promise<WashPass[]> {
  const cleanPhone = normalizePhone(phoneRaw);
  if (cleanPhone.length < 9) return [];

  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb.rpc('lookup_customer_passes', { p_phone: cleanPhone });
    if (!error && Array.isArray(data)) {
      return (data as Record<string, unknown>[]).map(normalizePass);
    }
    if (error && !isMissingErr(error)) return [];
  }

  return readLocal<WashPass>(LOCAL_PASSES_KEY).filter(
    (p) => normalizePhone(p.customer_phone) === cleanPhone && p.is_active,
  );
}

export async function createWashPass(input: {
  customer_name: string;
  customer_phone: string;
  license_plate?: string;
  package_name: string;
  total_credits: number;
  price_paid: number;
  expires_at?: string | null;
  note?: string;
}): Promise<WashPass> {
  const name = input.customer_name.trim();
  const phone = normalizePhone(input.customer_phone);
  if (!name || phone.length < 9) {
    throw new Error('กรุณากรอกชื่อลูกค้าและเบอร์โทรศัพท์ 9–10 หลักให้ถูกต้อง');
  }
  const pkgName = input.package_name.trim();
  if (!pkgName) throw new Error('กรุณาระบุชื่อแพ็กเกจเหมา');

  const payload = {
    customer_name: name,
    customer_phone: phone,
    license_plate: (input.license_plate ?? '').trim(),
    package_name: pkgName,
    total_credits: Math.max(1, Math.round(input.total_credits)),
    used_credits: 0,
    price_paid: Math.max(0, Math.round(input.price_paid)),
    expires_at: input.expires_at?.trim() || null,
    note: (input.note ?? '').trim(),
    is_active: true,
  };

  let created: WashPass;

  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb.from('wash_passes').insert(payload).select().single();
    if (!error && data) {
      created = normalizePass(data as Record<string, unknown>);
    } else if (error && !isMissingErr(error)) {
      throw new Error(`สร้างแพ็กเกจเหมาไม่สำเร็จ: ${error.message}`);
    } else {
      created = { id: `pass-${Date.now()}`, ...payload, created_at: new Date().toISOString() };
      writeLocal(LOCAL_PASSES_KEY, [created, ...readLocal<WashPass>(LOCAL_PASSES_KEY)]);
    }
  } else {
    created = { id: `pass-${Date.now()}`, ...payload, created_at: new Date().toISOString() };
    writeLocal(LOCAL_PASSES_KEY, [created, ...readLocal<WashPass>(LOCAL_PASSES_KEY)]);
  }

  void recordAuditLog({
    category: 'payment',
    action: 'wash_pass_created',
    actor: 'เจ้าของร้าน',
    targetRef: phone,
    summary: `เปิดแพ็กเกจเหมา "${pkgName}" (${payload.total_credits} ครั้ง) ให้ ${name}`,
    amount: payload.price_paid,
  });

  return created;
}

export async function useWashPassCredit(pass: WashPass, delta = 1): Promise<WashPass> {
  const nextUsed = Math.min(pass.total_credits, Math.max(0, pass.used_credits + delta));
  let updated: WashPass = { ...pass, used_credits: nextUsed };

  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('wash_passes')
      .update({ used_credits: nextUsed })
      .eq('id', pass.id)
      .select()
      .single();
    if (!error && data) {
      updated = normalizePass(data as Record<string, unknown>);
    } else if (error && !isMissingErr(error)) {
      throw new Error(`อัปเดตสิทธิ์แพ็กเกจไม่สำเร็จ: ${error.message}`);
    } else {
      writeLocal(
        LOCAL_PASSES_KEY,
        readLocal<WashPass>(LOCAL_PASSES_KEY).map((p) => (p.id === pass.id ? updated : p)),
      );
    }
  } else {
    writeLocal(
      LOCAL_PASSES_KEY,
      readLocal<WashPass>(LOCAL_PASSES_KEY).map((p) => (p.id === pass.id ? updated : p)),
    );
  }

  void recordAuditLog({
    category: 'member',
    action: delta > 0 ? 'wash_pass_redeemed' : 'wash_pass_refunded',
    actor: 'เจ้าของร้าน',
    targetRef: pass.customer_phone,
    summary: `${delta > 0 ? 'ตัดสิทธิ์' : 'คืนสิทธิ์'}แพ็กเกจ "${pass.package_name}" ของ ${pass.customer_name} (ใช้ไป ${nextUsed}/${pass.total_credits})`,
  });

  return updated;
}

export async function deleteWashPass(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { error } = await sb.from('wash_passes').delete().eq('id', id);
    if (!error) return;
    if (!isMissingErr(error)) throw new Error(`ลบแพ็กเกจไม่สำเร็จ: ${error.message}`);
  }
  writeLocal(
    LOCAL_PASSES_KEY,
    readLocal<WashPass>(LOCAL_PASSES_KEY).filter((p) => p.id !== id),
  );
}

// ============================================================================
// 4. Accessories & Chemical Inventory (สต็อกน้ำยาและอะไหล่ประดับยนต์)
// ============================================================================

function normalizeInventory(r: Record<string, unknown>): InventoryItem {
  const cat = String(r.category ?? 'accessory');
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    sku: String(r.sku ?? ''),
    category: (cat === 'chemical' || cat === 'consumable' ? cat : 'accessory') as InventoryCategory,
    unit: String(r.unit ?? 'ชิ้น'),
    stock_qty: Number(r.stock_qty ?? 0),
    min_stock: Number(r.min_stock ?? 3),
    unit_price: Number(r.unit_price ?? 0),
    cost_price: Number(r.cost_price ?? 0),
    updated_at: r.updated_at ? String(r.updated_at) : undefined,
  };
}

export async function listInventoryItems(): Promise<InventoryItem[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('inventory_items')
      .select('*')
      .order('name', { ascending: true });
    if (!error && data) {
      return (data as Record<string, unknown>[]).map(normalizeInventory);
    }
    if (error && !isMissingErr(error)) {
      throw new Error(`โหลดสต็อกสินค้าไม่สำเร็จ: ${error.message}`);
    }
  }
  return readLocal<InventoryItem>(LOCAL_INVENTORY_KEY);
}

export async function upsertInventoryItem(input: {
  id?: string;
  name: string;
  sku?: string;
  category: InventoryCategory;
  unit?: string;
  stock_qty: number;
  min_stock: number;
  unit_price: number;
  cost_price?: number;
}): Promise<InventoryItem> {
  const name = input.name.trim();
  if (!name) throw new Error('กรุณากรอกชื่อสินค้า / น้ำยา / อะไหล่');

  const payload = {
    name,
    sku: (input.sku ?? '').trim(),
    category: input.category,
    unit: (input.unit ?? 'ชิ้น').trim() || 'ชิ้น',
    stock_qty: Math.max(0, Math.round(input.stock_qty)),
    min_stock: Math.max(0, Math.round(input.min_stock)),
    unit_price: Math.max(0, Math.round(input.unit_price)),
    cost_price: Math.max(0, Math.round(input.cost_price ?? 0)),
  };

  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const q = input.id
      ? sb.from('inventory_items').update(payload).eq('id', input.id).select().single()
      : sb.from('inventory_items').insert(payload).select().single();
    const { data, error } = await q;
    if (!error && data) {
      return normalizeInventory(data as Record<string, unknown>);
    }
    if (error && !isMissingErr(error)) {
      throw new Error(`บันทึกสต็อกไม่สำเร็จ: ${error.message}`);
    }
  }

  const list = readLocal<InventoryItem>(LOCAL_INVENTORY_KEY);
  const item: InventoryItem = {
    id: input.id ?? `inv-${Date.now()}`,
    ...payload,
    updated_at: new Date().toISOString(),
  };
  const idx = list.findIndex((i) => i.id === item.id);
  if (idx >= 0) list[idx] = item;
  else list.unshift(item);
  writeLocal(LOCAL_INVENTORY_KEY, list);
  return item;
}

export async function adjustInventoryStock(
  item: InventoryItem,
  delta: number,
  reason = '',
): Promise<InventoryItem> {
  const nextQty = Math.max(0, item.stock_qty + delta);
  let updated: InventoryItem = { ...item, stock_qty: nextQty, updated_at: new Date().toISOString() };

  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { data, error } = await sb
      .from('inventory_items')
      .update({ stock_qty: nextQty })
      .eq('id', item.id)
      .select()
      .single();
    if (!error && data) {
      updated = normalizeInventory(data as Record<string, unknown>);
    } else if (error && !isMissingErr(error)) {
      throw new Error(`ปรับจำนวนสต็อกไม่สำเร็จ: ${error.message}`);
    } else {
      writeLocal(
        LOCAL_INVENTORY_KEY,
        readLocal<InventoryItem>(LOCAL_INVENTORY_KEY).map((i) => (i.id === item.id ? updated : i)),
      );
    }
  } else {
    writeLocal(
      LOCAL_INVENTORY_KEY,
      readLocal<InventoryItem>(LOCAL_INVENTORY_KEY).map((i) => (i.id === item.id ? updated : i)),
    );
  }

  void recordAuditLog({
    category: 'service',
    action: delta < 0 ? 'inventory_deducted' : 'inventory_restocked',
    actor: 'เจ้าของร้าน',
    targetRef: item.name,
    summary: `ปรับสต็อก "${item.name}" (${delta > 0 ? `+${delta}` : delta} ${item.unit} → เหลือ ${nextQty})${reason ? ` • ${reason}` : ''}`,
  });

  return updated;
}

export async function deleteInventoryItem(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseClient();
    const { error } = await sb.from('inventory_items').delete().eq('id', id);
    if (!error) return;
    if (!isMissingErr(error)) throw new Error(`ลบรายการสต็อกไม่สำเร็จ: ${error.message}`);
  }
  writeLocal(
    LOCAL_INVENTORY_KEY,
    readLocal<InventoryItem>(LOCAL_INVENTORY_KEY).filter((i) => i.id !== id),
  );
}
