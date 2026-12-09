'use client';

import { recordAuditLog } from '@/lib/audit-store';
import { isValidThaiPhone, normalizePhone } from '@/lib/date-utils';
import { getEphemeralAuthClient, getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import type { CarType, MemberAccount, MemberVehicle } from '@/types/booking';

const SESSION_KEY = 'lek_carcare_member_session_v1';
const LOCAL_MEMBERS_KEY = 'lek_carcare_local_members_v1';
const LOCAL_VEHICLES_KEY = 'lek_carcare_local_member_vehicles_v1';
const AUTH_EVENT = 'lek-carcare-auth-change';

const AVATAR_COLORS = ['#1D4ED8', '#0F172A', '#0369A1', '#047857', '#B45309'];

interface StoredLocalMember extends MemberAccount {
  password_hash: string;
}

// Pure-JS SHA-256 so hashing works identically over HTTPS, localhost, and LAN HTTP
function sha256Hex(message: string): string {
  const utf8 = new TextEncoder().encode(message);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = utf8.length * 8;
  const paddedLen = Math.ceil((utf8.length + 9) / 64) * 64;
  const data = new Uint8Array(paddedLen);
  data.set(utf8);
  data[utf8.length] = 0x80;
  const view = new DataView(data.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

export function hashMemberPassword(phone: string, password: string): string {
  const cleanPhone = normalizePhone(phone);
  return sha256Hex(`lekcarcare-v1:${cleanPhone}:${password.trim()}`);
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `m-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isMissingTableErr(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: string }).code ?? '');
  const msg = String((err as { message?: string }).message ?? '').toLowerCase();
  return code === 'PGRST205' || code === '42P01' || msg.includes('member_accounts') || msg.includes('member_vehicles');
}

function emitAuthChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_EVENT));
  }
}

export function subscribeAuthChange(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => { };
  window.addEventListener(AUTH_EVENT, cb);
  return () => window.removeEventListener(AUTH_EVENT, cb);
}

function readLocalMembers(): StoredLocalMember[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_MEMBERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as StoredLocalMember[];
    }
  } catch {
    // Ignore parse error
  }
  return [];
}

function writeLocalMembers(list: StoredLocalMember[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_MEMBERS_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

function readLocalVehiclesRaw(): MemberVehicle[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_VEHICLES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MemberVehicle[]) : [];
  } catch {
    return [];
  }
}

function writeLocalVehicles(list: MemberVehicle[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_VEHICLES_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

function toPublicMember(row: Record<string, unknown>): MemberAccount {
  return {
    id: String(row.id),
    full_name: String(row.full_name ?? ''),
    phone: String(row.phone ?? ''),
    email: String(row.email ?? ''),
    email_verified: Boolean(row.email_verified ?? false),
    avatar_color: String(row.avatar_color ?? '#1D4ED8'),
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim().toLowerCase());
}

export function getMemberSession(): MemberAccount | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MemberAccount;
    if (!parsed?.id || !parsed?.phone) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setMemberSession(member: MemberAccount | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!member) {
      window.localStorage.removeItem(SESSION_KEY);
    } else {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(member));
    }
    emitAuthChange();
  } catch {
    // Ignore storage errors
  }
}

export interface RegisterMemberInput {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  initialVehicle?: {
    carType: CarType;
    carModel?: string;
    licensePlate?: string;
  };
}

function validateRegisterFields(input: RegisterMemberInput): {
  fullName: string;
  phone: string;
  email: string;
  password: string;
} {
  const fullName = input.fullName.trim();
  const phone = normalizePhone(input.phone);
  const email = (input.email ?? '').trim().toLowerCase();
  const password = input.password.trim();

  if (fullName.length < 2) throw new Error('กรุณากรอกชื่อ-นามสกุล อย่างน้อย 2 ตัวอักษร');
  if (!isValidThaiPhone(phone)) throw new Error('กรุณากรอกเบอร์โทรศัพท์ 9–10 หลักให้ถูกต้อง');
  if (!isValidEmail(email)) throw new Error('กรุณากรอกอีเมลให้ถูกต้องเพื่อรับรหัส OTP ยืนยันตัวตน');
  if (password.length < 4) throw new Error('กรุณาตั้งรหัสผ่านอย่างน้อย 4 ตัวอักษร');

  return { fullName, phone, email, password };
}

/**
 * Step 1 of Registration: Validate fields, verify phone/email are not taken,
 * then send a real Email OTP via Supabase Auth (using an isolated client so it
 * never disturbs any active owner /admin session).
 */
export async function sendMemberRegistrationOtp(input: RegisterMemberInput): Promise<void> {
  const { phone, email } = validateRegisterFields(input);

  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth จึงไม่สามารถส่งอีเมล OTP ได้');
  }

  const sb = getSupabaseClient();
  const dupRpc = await sb.rpc('member_check_duplicate', { p_phone: phone, p_email: email });
  if (!dupRpc.error && dupRpc.data && typeof dupRpc.data === 'object') {
    const d = dupRpc.data as { phone_exists?: boolean; email_exists?: boolean };
    if (d.phone_exists) {
      throw new Error('เบอร์โทรศัพท์นี้ลงทะเบียนสมาชิกไว้แล้ว กรุณาเข้าสู่ระบบ');
    }
    if (d.email_exists) {
      throw new Error('อีเมลนี้ลงทะเบียนสมาชิกไว้แล้ว กรุณาเข้าสู่ระบบ');
    }
  } else {
    const { data: existingPhone, error: phoneErr } = await sb
      .from('member_accounts')
      .select('id')
      .eq('phone', phone)
      .maybeSingle();

    if (!phoneErr && existingPhone) {
      throw new Error('เบอร์โทรศัพท์นี้ลงทะเบียนสมาชิกไว้แล้ว กรุณาเข้าสู่ระบบ');
    }
    if (!phoneErr) {
      const { data: existingEmail } = await sb
        .from('member_accounts')
        .select('id')
        .eq('email', email)
        .maybeSingle();
      if (existingEmail) {
        throw new Error('อีเมลนี้ลงทะเบียนสมาชิกไว้แล้ว กรุณาเข้าสู่ระบบ');
      }
    } else if (!isMissingTableErr(phoneErr)) {
      throw new Error(phoneErr.message);
    } else {
      const localMembers = readLocalMembers();
      if (localMembers.some((m) => m.phone === phone)) {
        throw new Error('เบอร์โทรศัพท์นี้ลงทะเบียนสมาชิกไว้แล้ว กรุณาเข้าสู่ระบบ');
      }
      if (localMembers.some((m) => m.email.toLowerCase() === email)) {
        throw new Error('อีเมลนี้ลงทะเบียนสมาชิกไว้แล้ว กรุณาเข้าสู่ระบบ');
      }
    }
  }

  const otpClient = getEphemeralAuthClient();
  const { error: otpErr } = await otpClient.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
    },
  });

  if (otpErr) {
    const msg = otpErr.message.toLowerCase();
    if (msg.includes('rate limit') || msg.includes('429')) {
      throw new Error(
        'RATE_LIMIT_EXCEEDED: ระบบส่งอีเมลฟรีของ Supabase เต็มโควตาชั่วคราว (จำกัด 2 ฉบับ/ชั่วโมง) สามารถกด "สมัครสมาชิกก่อน (ยืนยันอีเมลภายหลัง)" ด้านล่างได้ทันทีครับ',
      );
    }
    throw new Error(otpErr.message);
  }
}

export async function registerMemberDeferredVerification(
  input: RegisterMemberInput,
): Promise<MemberAccount> {
  const { fullName, phone, email, password } = validateRegisterFields(input);
  return createVerifiedMemberRecord(
    { ...input, fullName, phone, email, password },
    false,
  );
}

/**
 * Step 2 of Registration: Verify the real Email OTP with Supabase Auth,
 * then create the verified member account + optional first vehicle.
 */
export async function completeMemberRegistrationWithOtp(
  input: RegisterMemberInput,
  otpCodeRaw: string,
): Promise<MemberAccount> {
  const { fullName, phone, email, password } = validateRegisterFields(input);
  const otpCode = otpCodeRaw.replace(/\s+/g, '').trim();

  if (otpCode.length < 6) {
    throw new Error('กรุณากรอกรหัส OTP ที่ได้รับจากอีเมลให้ครบถ้วน');
  }
  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth');
  }

  const otpClient = getEphemeralAuthClient();
  let verified = false;
  let lastVerifyErr = '';

  for (const otpType of ['email', 'signup', 'magiclink'] as const) {
    const { data, error } = await otpClient.auth.verifyOtp({
      email,
      token: otpCode,
      type: otpType,
    });
    if (!error && data.user) {
      verified = true;
      break;
    }
    if (error) lastVerifyErr = error.message;
  }

  if (!verified) {
    throw new Error(
      lastVerifyErr.toLowerCase().includes('expired')
        ? 'รหัส OTP หมดอายุแล้ว กรุณากดส่งรหัส OTP ใหม่อีกครั้ง'
        : 'รหัส OTP ไม่ถูกต้อง กรุณาตรวจสอบตัวเลขจากอีเมลล่าสุดอีกครั้ง',
    );
  }

  return createVerifiedMemberRecord({ ...input, fullName, phone, email, password }, true);
}

/**
 * Send OTP to an already-registered member whose email is not yet verified.
 */
export async function sendExistingMemberEmailOtp(emailRaw: string): Promise<void> {
  const email = emailRaw.trim().toLowerCase();
  if (!isValidEmail(email)) {
    throw new Error('กรุณากรอกอีเมลให้ถูกต้องก่อนส่งรหัส OTP');
  }
  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth จึงไม่สามารถส่งอีเมล OTP ได้');
  }

  const otpClient = getEphemeralAuthClient();
  const { error: otpErr } = await otpClient.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
    },
  });

  if (otpErr) {
    const msg = otpErr.message.toLowerCase();
    if (msg.includes('rate limit') || msg.includes('429')) {
      throw new Error(
        'ระบบส่งอีเมลฟรีของ Supabase เต็มโควตาชั่วคราว (จำกัด 2 ฉบับ/ชั่วโมง) กรุณารอสักครู่แล้วลองใหม่ หรือให้แอดมินกดยืนยันอีเมลให้ได้ครับ',
      );
    }
    throw new Error(otpErr.message);
  }
}

/**
 * Verify Email OTP for an existing member and mark email_verified = true.
 */
export async function verifyExistingMemberEmailOtp(
  memberId: string,
  emailRaw: string,
  otpCodeRaw: string,
): Promise<MemberAccount> {
  const email = emailRaw.trim().toLowerCase();
  const otpCode = otpCodeRaw.replace(/\s+/g, '').trim();

  if (!isValidEmail(email)) {
    throw new Error('รูปแบบอีเมลไม่ถูกต้อง');
  }
  if (otpCode.length < 6) {
    throw new Error('กรุณากรอกรหัส OTP ที่ได้รับจากอีเมลให้ครบถ้วน');
  }
  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth');
  }

  const otpClient = getEphemeralAuthClient();
  let verified = false;
  let lastVerifyErr = '';

  for (const otpType of ['email', 'signup', 'magiclink'] as const) {
    const { data, error } = await otpClient.auth.verifyOtp({
      email,
      token: otpCode,
      type: otpType,
    });
    if (!error && data.user) {
      verified = true;
      break;
    }
    if (error) lastVerifyErr = error.message;
  }

  if (!verified) {
    throw new Error(
      lastVerifyErr.toLowerCase().includes('expired')
        ? 'รหัส OTP หมดอายุแล้ว กรุณากดส่งรหัส OTP ใหม่อีกครั้ง'
        : 'รหัส OTP ไม่ถูกต้อง กรุณาตรวจสอบตัวเลขจากอีเมลล่าสุดอีกครั้ง',
    );
  }

  const sb = getSupabaseClient();
  if (sb) {
    const { data, error } = await sb
      .from('member_accounts')
      .update({ email, email_verified: true })
      .eq('id', memberId)
      .select('id, full_name, phone, email, email_verified, avatar_color, created_at')
      .single();

    if (!error && data) {
      const updated = toPublicMember(data as Record<string, unknown>);
      setMemberSession(updated);
      void recordAuditLog({
        category: 'member',
        action: 'verify_email_otp',
        actor: updated.phone,
        targetRef: updated.phone,
        summary: `สมาชิก ${updated.full_name} ยืนยันอีเมล ${email} ด้วย OTP สำเร็จ`,
      });
      return updated;
    }
    if (error && !isMissingTableErr(error)) {
      throw new Error(error.message);
    }
  }

  const list = readLocalMembers();
  const idx = list.findIndex((m) => m.id === memberId);
  if (idx === -1) throw new Error('ไม่พบข้อมูลบัญชีสมาชิก');
  list[idx] = { ...list[idx], email, email_verified: true };
  writeLocalMembers(list);
  const pub = toPublicMember(list[idx] as unknown as Record<string, unknown>);
  setMemberSession(pub);
  return pub;
}

async function createVerifiedMemberRecord(
  input: RegisterMemberInput & { fullName: string; phone: string; email: string; password: string },
  emailVerified = true,
): Promise<MemberAccount> {
  const { fullName, phone, email, password } = input;
  const passwordHash = hashMemberPassword(phone, password);
  const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  const sb = getSupabaseClient();

  if (sb && isSupabaseConfigured()) {
    const regRpc = await sb.rpc('member_register', {
      p_full_name: fullName,
      p_phone: phone,
      p_email: email,
      p_password_hash: passwordHash,
      p_email_verified: emailVerified,
      p_avatar_color: avatarColor,
    });

    if (!regRpc.error && regRpc.data) {
      const member: MemberAccount = {
        ...toPublicMember(regRpc.data as Record<string, unknown>),
        email_verified: emailVerified,
      };
      setMemberSession(member);
      if (
        input.initialVehicle &&
        (input.initialVehicle.carModel?.trim() || input.initialVehicle.licensePlate?.trim())
      ) {
        await addMemberVehicle(member.id, {
          label: 'รถคันหลัก',
          carType: input.initialVehicle.carType,
          carModel: input.initialVehicle.carModel ?? '',
          licensePlate: input.initialVehicle.licensePlate ?? '',
          isDefault: true,
        });
      }
      return member;
    }

    if (regRpc.error && !String(regRpc.error.message ?? '').includes('member_register')) {
      throw new Error(regRpc.error.message);
    }

    const { data: existing, error: lookupErr } = await sb
      .from('member_accounts')
      .select('id')
      .eq('phone', phone)
      .maybeSingle();

    if (!lookupErr) {
      if (existing) {
        throw new Error('เบอร์โทรศัพท์นี้ลงทะเบียนสมาชิกไว้แล้ว กรุณาเข้าสู่ระบบ');
      }

      let insertRes = await sb
        .from('member_accounts')
        .insert({
          full_name: fullName,
          phone,
          email,
          email_verified: emailVerified,
          password_hash: passwordHash,
          avatar_color: avatarColor,
        })
        .select('id, full_name, phone, email, email_verified, avatar_color, created_at')
        .single();

      // Graceful fallback if email_verified column hasn't been migrated yet
      if (
        insertRes.error &&
        String(insertRes.error.message ?? '').toLowerCase().includes('email_verified')
      ) {
        insertRes = await sb
          .from('member_accounts')
          .insert({
            full_name: fullName,
            phone,
            email,
            password_hash: passwordHash,
            avatar_color: avatarColor,
          })
          .select('id, full_name, phone, email, avatar_color, created_at')
          .single();
      }

      if (insertRes.error) throw new Error(insertRes.error.message);

      const member: MemberAccount = {
        ...toPublicMember(insertRes.data as Record<string, unknown>),
        email_verified: emailVerified,
      };
      if (
        input.initialVehicle &&
        (input.initialVehicle.carModel?.trim() || input.initialVehicle.licensePlate?.trim())
      ) {
        await addMemberVehicle(member.id, {
          label: 'รถคันหลัก',
          carType: input.initialVehicle.carType,
          carModel: input.initialVehicle.carModel ?? '',
          licensePlate: input.initialVehicle.licensePlate ?? '',
          isDefault: true,
        });
      }
      setMemberSession(member);
      return member;
    }

    if (!isMissingTableErr(lookupErr)) {
      throw new Error(lookupErr.message);
    }
  }

  const localMembers = readLocalMembers();
  if (localMembers.some((m) => m.phone === phone)) {
    throw new Error('เบอร์โทรศัพท์นี้ลงทะเบียนสมาชิกไว้แล้ว กรุณาเข้าสู่ระบบ');
  }
  const newMember: StoredLocalMember = {
    id: makeUuid(),
    full_name: fullName,
    phone,
    email,
    email_verified: emailVerified,
    password_hash: passwordHash,
    avatar_color: avatarColor,
    created_at: new Date().toISOString(),
  };
  writeLocalMembers([newMember, ...localMembers]);

  if (
    input.initialVehicle &&
    (input.initialVehicle.carModel?.trim() || input.initialVehicle.licensePlate?.trim())
  ) {
    const vehicles = readLocalVehiclesRaw();
    writeLocalVehicles([
      {
        id: makeUuid(),
        member_id: newMember.id,
        label: 'รถคันหลัก',
        car_type: input.initialVehicle.carType,
        car_model: (input.initialVehicle.carModel ?? '').trim(),
        license_plate: (input.initialVehicle.licensePlate ?? '').trim(),
        is_default: true,
        created_at: new Date().toISOString(),
      },
      ...vehicles,
    ]);
  }

  const pub = toPublicMember(newMember as unknown as Record<string, unknown>);
  setMemberSession(pub);
  return pub;
}

export async function loginMember(identifierRaw: string, passwordRaw: string): Promise<MemberAccount> {
  const trimmed = identifierRaw.trim();
  const isEmailLogin = trimmed.includes('@');
  const email = trimmed.toLowerCase();
  const phone = normalizePhone(trimmed);
  const password = passwordRaw.trim();

  if (isEmailLogin) {
    if (!isValidEmail(email)) throw new Error('กรุณากรอกอีเมลให้ถูกต้อง');
  } else if (!isValidThaiPhone(phone)) {
    throw new Error('กรุณากรอกเบอร์โทรศัพท์ (9–10 หลัก) หรืออีเมลให้ถูกต้อง');
  }
  if (!password) throw new Error('กรุณากรอกรหัสผ่าน');

  const sb = getSupabaseClient();

  if (sb && isSupabaseConfigured()) {
    const loginRpc = await sb.rpc('member_login', {
      p_identifier: isEmailLogin ? email : phone,
      p_password_hash: isEmailLogin ? '' : hashMemberPassword(phone, password),
      p_plain_password: password,
    });

    if (!loginRpc.error) {
      if (!loginRpc.data) {
        throw new Error('เบอร์โทร/อีเมล หรือรหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
      }
      const member = toPublicMember(loginRpc.data as Record<string, unknown>);
      setMemberSession(member);
      return member;
    }

    const query = sb
      .from('member_accounts')
      .select('id, full_name, phone, email, email_verified, password_hash, avatar_color, created_at');

    let res = isEmailLogin
      ? await query.eq('email', email).maybeSingle()
      : await query.eq('phone', phone).maybeSingle();

    if (res.error && String(res.error.message ?? '').toLowerCase().includes('email_verified')) {
      const retryQuery = sb
        .from('member_accounts')
        .select('id, full_name, phone, email, password_hash, avatar_color, created_at');
      res = isEmailLogin
        ? await retryQuery.eq('email', email).maybeSingle()
        : await retryQuery.eq('phone', phone).maybeSingle();
    }

    if (!res.error) {
      const data = res.data;
      if (!data) {
        throw new Error('ไม่พบบัญชีสมาชิกนี้ กรุณาสมัครสมาชิกและยืนยัน OTP อีเมลก่อน');
      }
      const expectedHash = hashMemberPassword(String(data.phone), password);
      if (String(data.password_hash) !== expectedHash) {
        throw new Error('รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
      }
      const member = toPublicMember(data as Record<string, unknown>);
      setMemberSession(member);
      return member;
    }

    if (!isMissingTableErr(res.error)) {
      throw new Error(res.error.message);
    }
  }

  const localMembers = readLocalMembers();
  const found = isEmailLogin
    ? localMembers.find((m) => m.email.toLowerCase() === email)
    : localMembers.find((m) => m.phone === phone);

  if (!found) {
    throw new Error('ไม่พบบัญชีสมาชิกนี้ กรุณาสมัครสมาชิกก่อน');
  }
  const expectedHash = hashMemberPassword(found.phone, password);
  if (found.password_hash !== expectedHash) {
    throw new Error('รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
  }
  const pub = toPublicMember(found as unknown as Record<string, unknown>);
  setMemberSession(pub);
  return pub;
}

export async function updateMemberProfile(
  memberId: string,
  updates: { fullName?: string; email?: string; newPassword?: string; phone: string },
): Promise<MemberAccount> {
  const sb = getSupabaseClient();
  const payload: Record<string, unknown> = {};
  if (updates.fullName !== undefined) {
    if (updates.fullName.trim().length < 2) throw new Error('ชื่อต้องมีอย่างน้อย 2 ตัวอักษร');
    payload.full_name = updates.fullName.trim();
  }
  if (updates.email !== undefined) {
    payload.email = updates.email.trim().toLowerCase();
  }
  if (updates.newPassword !== undefined && updates.newPassword.trim() !== '') {
    if (updates.newPassword.trim().length < 4) throw new Error('รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร');
    payload.password_hash = hashMemberPassword(updates.phone, updates.newPassword.trim());
  }

  if (sb && isSupabaseConfigured()) {
    if (updates.fullName !== undefined || updates.email !== undefined) {
      const profRpc = await sb.rpc('member_update_profile', {
        p_member_id: memberId,
        p_phone: normalizePhone(updates.phone),
        p_full_name: updates.fullName?.trim() ?? getMemberSession()?.full_name ?? '',
        p_email: updates.email !== undefined ? updates.email.trim().toLowerCase() : null,
      });
      if (!profRpc.error && profRpc.data) {
        const updated = toPublicMember(profRpc.data as Record<string, unknown>);
        setMemberSession(updated);
        return updated;
      }
    }

    const { data, error } = await sb
      .from('member_accounts')
      .update(payload)
      .eq('id', memberId)
      .select('id, full_name, phone, email, avatar_color, created_at')
      .single();

    if (!error && data) {
      const updated = toPublicMember(data as Record<string, unknown>);
      setMemberSession(updated);
      return updated;
    }
    if (error && !isMissingTableErr(error)) {
      throw new Error(error.message);
    }
  }

  const list = readLocalMembers();
  const idx = list.findIndex((m) => m.id === memberId);
  if (idx === -1) throw new Error('ไม่พบข้อมูลบัญชีสมาชิก');
  const next: StoredLocalMember = {
    ...list[idx],
    full_name: typeof payload.full_name === 'string' ? payload.full_name : list[idx].full_name,
    email: typeof payload.email === 'string' ? payload.email : list[idx].email,
    password_hash:
      typeof payload.password_hash === 'string' ? payload.password_hash : list[idx].password_hash,
  };
  list[idx] = next;
  writeLocalMembers(list);
  const pub = toPublicMember(next as unknown as Record<string, unknown>);
  setMemberSession(pub);
  return pub;
}

export async function listMemberVehicles(memberId: string): Promise<MemberVehicle[]> {
  const sb = getSupabaseClient();
  const sessionPhone = getMemberSession()?.phone ?? '';
  if (sb && isSupabaseConfigured()) {
    if (sessionPhone) {
      const rpcRes = await sb.rpc('member_list_vehicles', {
        p_member_id: memberId,
        p_phone: normalizePhone(sessionPhone),
      });
      if (!rpcRes.error && Array.isArray(rpcRes.data)) {
        return rpcRes.data as MemberVehicle[];
      }
    }
    const { data, error } = await sb
      .from('member_vehicles')
      .select('*')
      .eq('member_id', memberId)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false });

    if (!error && data) {
      return data as MemberVehicle[];
    }
    if (error && !isMissingTableErr(error)) {
      throw new Error(error.message);
    }
  }

  return readLocalVehiclesRaw()
    .filter((v) => v.member_id === memberId)
    .sort((a, b) => Number(b.is_default) - Number(a.is_default));
}

export async function addMemberVehicle(
  memberId: string,
  input: {
    label?: string;
    carType: CarType;
    carModel: string;
    licensePlate: string;
    isDefault?: boolean;
  },
): Promise<MemberVehicle> {
  const carModel = input.carModel.trim();
  const licensePlate = input.licensePlate.trim();
  if (!carModel && !licensePlate) {
    throw new Error('กรุณาระบุรุ่นรถหรือทะเบียนรถอย่างน้อย 1 ช่อง');
  }

  const sb = getSupabaseClient();
  const sessionPhone = getMemberSession()?.phone ?? '';
  if (sb && isSupabaseConfigured()) {
    if (sessionPhone) {
      const rpcRes = await sb.rpc('member_add_vehicle', {
        p_member_id: memberId,
        p_phone: normalizePhone(sessionPhone),
        p_label: (input.label ?? '').trim() || carModel || licensePlate,
        p_car_type: input.carType,
        p_car_model: carModel,
        p_license_plate: licensePlate,
        p_is_default: Boolean(input.isDefault),
      });
      if (!rpcRes.error && rpcRes.data) {
        return rpcRes.data as MemberVehicle;
      }
    }
    if (input.isDefault) {
      await sb.from('member_vehicles').update({ is_default: false }).eq('member_id', memberId);
    }
    const { data, error } = await sb
      .from('member_vehicles')
      .insert({
        member_id: memberId,
        label: (input.label ?? '').trim() || carModel || licensePlate,
        car_type: input.carType,
        car_model: carModel,
        license_plate: licensePlate,
        is_default: Boolean(input.isDefault),
      })
      .select('*')
      .single();

    if (!error && data) {
      return data as MemberVehicle;
    }
    if (error && !isMissingTableErr(error)) {
      throw new Error(error.message);
    }
  }

  const existing = readLocalVehiclesRaw();
  const nextList = input.isDefault
    ? existing.map((v) => (v.member_id === memberId ? { ...v, is_default: false } : v))
    : existing;
  const created: MemberVehicle = {
    id: makeUuid(),
    member_id: memberId,
    label: (input.label ?? '').trim() || carModel || licensePlate,
    car_type: input.carType,
    car_model: carModel,
    license_plate: licensePlate,
    is_default: Boolean(input.isDefault) || !existing.some((v) => v.member_id === memberId),
    created_at: new Date().toISOString(),
  };
  writeLocalVehicles([created, ...nextList]);
  return created;
}

export async function setDefaultMemberVehicle(memberId: string, vehicleId: string): Promise<void> {
  const sb = getSupabaseClient();
  const sessionPhone = getMemberSession()?.phone ?? '';
  if (sb && isSupabaseConfigured()) {
    if (sessionPhone) {
      const rpcRes = await sb.rpc('member_set_default_vehicle', {
        p_member_id: memberId,
        p_phone: normalizePhone(sessionPhone),
        p_vehicle_id: vehicleId,
      });
      if (!rpcRes.error) return;
    }
    const { error } = await sb
      .from('member_vehicles')
      .update({ is_default: false })
      .eq('member_id', memberId);
    if (!error) {
      await sb
        .from('member_vehicles')
        .update({ is_default: true })
        .eq('id', vehicleId)
        .eq('member_id', memberId);
      return;
    }
    if (!isMissingTableErr(error)) throw new Error(error.message);
  }

  const updated = readLocalVehiclesRaw().map((v) =>
    v.member_id === memberId ? { ...v, is_default: v.id === vehicleId } : v,
  );
  writeLocalVehicles(updated);
}

export async function removeMemberVehicle(memberId: string, vehicleId: string): Promise<void> {
  const sb = getSupabaseClient();
  const sessionPhone = getMemberSession()?.phone ?? '';
  if (sb && isSupabaseConfigured()) {
    if (sessionPhone) {
      const rpcRes = await sb.rpc('member_delete_vehicle', {
        p_member_id: memberId,
        p_phone: normalizePhone(sessionPhone),
        p_vehicle_id: vehicleId,
      });
      if (!rpcRes.error) return;
    }
    const { error } = await sb
      .from('member_vehicles')
      .delete()
      .eq('id', vehicleId)
      .eq('member_id', memberId);
    if (!error) return;
    if (!isMissingTableErr(error)) throw new Error(error.message);
  }

  writeLocalVehicles(
    readLocalVehiclesRaw().filter((v) => !(v.member_id === memberId && v.id === vehicleId)),
  );
}

// ============================================================================
// Admin Member Management (Manage Emails, Reset Passwords, Delete Accounts)
// ============================================================================

export interface AdminMemberRow extends MemberAccount {
  vehicle_count: number;
}

export async function adminListAllMembers(): Promise<AdminMemberRow[]> {
  const sb = getSupabaseClient();
  if (sb && isSupabaseConfigured()) {
    const [membersRes, vehiclesRes] = await Promise.all([
      sb
        .from('member_accounts')
        .select('id, full_name, phone, email, email_verified, avatar_color, created_at')
        .order('created_at', { ascending: false }),
      sb.from('member_vehicles').select('member_id'),
    ]);

    let rows = membersRes.data as Array<Record<string, unknown>> | null;
    let err = membersRes.error;

    if (err && String(err.message ?? '').toLowerCase().includes('email_verified')) {
      const retry = await sb
        .from('member_accounts')
        .select('id, full_name, phone, email, avatar_color, created_at')
        .order('created_at', { ascending: false });
      rows = retry.data as Array<Record<string, unknown>> | null;
      err = retry.error;
    }

    if (!err && rows) {
      const countMap = new Map<string, number>();
      for (const v of (vehiclesRes.data ?? []) as Array<{ member_id: string }>) {
        countMap.set(v.member_id, (countMap.get(v.member_id) ?? 0) + 1);
      }
      return rows.map((row) => {
        const pub = toPublicMember(row);
        return { ...pub, vehicle_count: countMap.get(pub.id) ?? 0 };
      });
    }

    if (err && !isMissingTableErr(err)) {
      throw new Error(`โหลดรายชื่อสมาชิกไม่สำเร็จ: ${err.message}`);
    }
  }

  const localVehicles = readLocalVehiclesRaw();
  return readLocalMembers().map((m) => ({
    ...toPublicMember(m as unknown as Record<string, unknown>),
    vehicle_count: localVehicles.filter((v) => v.member_id === m.id).length,
  }));
}

export async function adminUpdateMember(
  memberId: string,
  updates: { fullName?: string; email?: string; emailVerified?: boolean; phoneLabel?: string },
): Promise<MemberAccount> {
  const payload: Record<string, unknown> = {};
  if (updates.fullName !== undefined) {
    if (updates.fullName.trim().length < 2) throw new Error('ชื่อต้องมีอย่างน้อย 2 ตัวอักษร');
    payload.full_name = updates.fullName.trim();
  }
  if (updates.email !== undefined) {
    const cleanEmail = updates.email.trim().toLowerCase();
    if (cleanEmail && !isValidEmail(cleanEmail)) {
      throw new Error('รูปแบบอีเมลไม่ถูกต้อง');
    }
    payload.email = cleanEmail;
  }
  if (updates.emailVerified !== undefined) {
    payload.email_verified = Boolean(updates.emailVerified);
  }

  let updatedMember: MemberAccount;
  const sb = getSupabaseClient();
  if (sb && isSupabaseConfigured()) {
    let res = await sb
      .from('member_accounts')
      .update(payload)
      .eq('id', memberId)
      .select('id, full_name, phone, email, email_verified, avatar_color, created_at')
      .single();

    if (res.error && String(res.error.message ?? '').toLowerCase().includes('email_verified')) {
      const { email_verified: _ev, ...legacyPayload } = payload;
      void _ev;
      res = await sb
        .from('member_accounts')
        .update(legacyPayload)
        .eq('id', memberId)
        .select('id, full_name, phone, email, avatar_color, created_at')
        .single();
    }

    if (!res.error && res.data) {
      updatedMember = toPublicMember(res.data as Record<string, unknown>);
      void recordAuditLog({
        category: 'member',
        action: 'member_updated_by_admin',
        actor: 'เจ้าของร้าน',
        targetRef: updatedMember.phone,
        summary: `แก้ไขข้อมูลสมาชิก "${updatedMember.full_name}" (อีเมล: ${updatedMember.email || '-'})`,
        details: { email: updatedMember.email, email_verified: updatedMember.email_verified },
      });
      return updatedMember;
    }

    if (res.error && !isMissingTableErr(res.error)) {
      throw new Error(res.error.message);
    }
  }

  const list = readLocalMembers();
  const idx = list.findIndex((m) => m.id === memberId);
  if (idx === -1) throw new Error('ไม่พบบัญชีสมาชิก');
  list[idx] = {
    ...list[idx],
    full_name: typeof payload.full_name === 'string' ? payload.full_name : list[idx].full_name,
    email: typeof payload.email === 'string' ? payload.email : list[idx].email,
    email_verified:
      typeof payload.email_verified === 'boolean'
        ? payload.email_verified
        : list[idx].email_verified,
  };
  writeLocalMembers(list);
  updatedMember = toPublicMember(list[idx] as unknown as Record<string, unknown>);
  void recordAuditLog({
    category: 'member',
    action: 'member_updated_by_admin',
    actor: 'เจ้าของร้าน',
    targetRef: updatedMember.phone,
    summary: `แก้ไขข้อมูลสมาชิก "${updatedMember.full_name}" (อีเมล: ${updatedMember.email || '-'})`,
  });
  return updatedMember;
}

export async function adminResetMemberPassword(
  memberId: string,
  phone: string,
  newPasswordRaw: string,
  memberName = '',
): Promise<void> {
  const newPassword = newPasswordRaw.trim();
  if (newPassword.length < 4) {
    throw new Error('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 4 ตัวอักษร');
  }
  const passwordHash = hashMemberPassword(phone, newPassword);

  const sb = getSupabaseClient();
  if (sb && isSupabaseConfigured()) {
    const { error } = await sb
      .from('member_accounts')
      .update({ password_hash: passwordHash })
      .eq('id', memberId);

    if (!error) {
      void recordAuditLog({
        category: 'security',
        action: 'member_password_reset_by_admin',
        actor: 'เจ้าของร้าน',
        targetRef: phone,
        summary: `รีเซ็ตรหัสผ่านให้สมาชิก ${memberName || phone} เรียบร้อย`,
      });
      return;
    }
    if (!isMissingTableErr(error)) {
      throw new Error(`รีเซ็ตรหัสผ่านไม่สำเร็จ: ${error.message}`);
    }
  }

  const list = readLocalMembers();
  const idx = list.findIndex((m) => m.id === memberId);
  if (idx === -1) throw new Error('ไม่พบบัญชีสมาชิก');
  list[idx] = { ...list[idx], password_hash: passwordHash };
  writeLocalMembers(list);
  void recordAuditLog({
    category: 'security',
    action: 'member_password_reset_by_admin',
    actor: 'เจ้าของร้าน',
    targetRef: phone,
    summary: `รีเซ็ตรหัสผ่านให้สมาชิก ${memberName || phone} เรียบร้อย`,
  });
}

export async function adminDeleteMember(
  memberId: string,
  memberLabel: string,
): Promise<void> {
  const sb = getSupabaseClient();
  if (sb && isSupabaseConfigured()) {
    const { error } = await sb.from('member_accounts').delete().eq('id', memberId);
    if (!error) {
      void recordAuditLog({
        category: 'member',
        action: 'member_deleted_by_admin',
        actor: 'เจ้าของร้าน',
        targetRef: memberId,
        summary: `ลบบัญชีสมาชิก ${memberLabel}`,
      });
      return;
    }
    if (!isMissingTableErr(error)) {
      throw new Error(`ลบสมาชิกไม่สำเร็จ: ${error.message}`);
    }
  }

  writeLocalMembers(readLocalMembers().filter((m) => m.id !== memberId));
  writeLocalVehicles(readLocalVehiclesRaw().filter((v) => v.member_id !== memberId));
  void recordAuditLog({
    category: 'member',
    action: 'member_deleted_by_admin',
    actor: 'เจ้าของร้าน',
    targetRef: memberId,
    summary: `ลบบัญชีสมาชิก ${memberLabel}`,
  });
}


// ============================================================================
// Google OAuth Login for Members (ฟรี 100% ผ่าน Supabase Auth)
// ============================================================================

export function getMemberLoginRedirectUrl(): string {
  if (typeof window === 'undefined') return '';
  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
  return `${window.location.origin}${basePath}/login/`;
}

export async function signInMemberWithGoogle(): Promise<void> {
  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth จึงไม่สามารถใช้ Google Login ได้');
  }
  const sb = getSupabaseClient();
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: getMemberLoginRedirectUrl(),
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) {
    throw new Error(`เข้าสู่ระบบด้วย Google ไม่สำเร็จ: ${error.message}`);
  }
}

export type GoogleSessionResolution =
  | { status: 'none' }
  | { status: 'signed_in'; member: MemberAccount }
  | { status: 'needs_phone'; email: string; fullName: string };

export async function resolveGoogleMemberSession(): Promise<GoogleSessionResolution> {
  if (!isSupabaseConfigured() || typeof window === 'undefined') {
    return { status: 'none' };
  }
  const sb = getSupabaseClient();
  const { data, error } = await sb.auth.getSession();
  if (error || !data.session?.user) {
    return { status: 'none' };
  }

  const user = data.session.user;
  const provider = String(user.app_metadata?.provider ?? '');
  const providers = Array.isArray(user.app_metadata?.providers)
    ? (user.app_metadata.providers as string[])
    : [];
  const isGoogle = provider === 'google' || providers.includes('google');
  if (!isGoogle || !user.email) {
    return { status: 'none' };
  }

  const cleanEmail = user.email.trim().toLowerCase();
  const displayName = String(
    user.user_metadata?.full_name ??
      user.user_metadata?.name ??
      cleanEmail.split('@')[0] ??
      'สมาชิกใหม่',
  ).trim();

  // Look up existing member via secure RPC (verified server-side via JWT email)
  const rpcRes = await sb.rpc('member_google_resolve');
  if (!rpcRes.error && rpcRes.data) {
    const member = toPublicMember(rpcRes.data as Record<string, unknown>);
    setMemberSession(member);
    return { status: 'signed_in', member };
  }

  // Fallback for legacy schema before re-running database.sql
  if (rpcRes.error) {
    const { data: existing, error: findErr } = await sb
      .from('member_accounts')
      .select('*')
      .ilike('email', cleanEmail)
      .maybeSingle();

    if (!findErr && existing) {
      const member = toPublicMember(existing as Record<string, unknown>);
      if (!member.email_verified) {
        await sb.from('member_accounts').update({ email_verified: true }).eq('id', member.id);
        member.email_verified = true;
      }
      setMemberSession(member);
      return { status: 'signed_in', member };
    }
  }

  return {
    status: 'needs_phone',
    email: cleanEmail,
    fullName: displayName,
  };
}

export function subscribeGoogleMemberAuth(
  onResolve: (res: GoogleSessionResolution) => void,
): () => void {
  if (!isSupabaseConfigured() || typeof window === 'undefined') return () => {};
  const sb = getSupabaseClient();
  const {
    data: { subscription },
  } = sb.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
      void resolveGoogleMemberSession().then(onResolve).catch(() => {});
    }
  });
  return () => subscription.unsubscribe();
}

export async function completeGoogleMemberRegistration(input: {
  email: string;
  fullName: string;
  phone: string;
}): Promise<MemberAccount> {
  const cleanPhone = normalizePhone(input.phone);
  if (!isValidThaiPhone(cleanPhone)) {
    throw new Error('กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลักให้ถูกต้อง');
  }
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.fullName.trim() || 'สมาชิกใหม่';

  const sb = getSupabaseClient();
  if (sb && isSupabaseConfigured()) {
    const { data: sessData } = await sb.auth.getSession();
    if (!sessData.session) {
      await sb.auth.refreshSession().catch(() => {});
    }
    const randomPass = hashMemberPassword(cleanPhone, `google-${Date.now()}-${Math.random()}`);
    const avatarColor = AVATAR_COLORS[cleanPhone.charCodeAt(cleanPhone.length - 1) % AVATAR_COLORS.length];

    const rpcRes = await sb.rpc('member_google_complete', {
      p_full_name: cleanName,
      p_phone: cleanPhone,
      p_password_hash: randomPass,
      p_avatar_color: avatarColor,
    });
    if (!rpcRes.error && rpcRes.data) {
      const member = toPublicMember(rpcRes.data as Record<string, unknown>);
      setMemberSession(member);
      void recordAuditLog({
        category: 'member',
        action: 'member_registered_google',
        actor: member.full_name,
        targetRef: member.phone,
        summary: `สมัครสมาชิกด้วย Google: ${member.full_name} (${member.email})`,
      });
      return member;
    }
    if (rpcRes.error && !String(rpcRes.error.message ?? '').includes('member_google_complete')) {
      throw new Error(rpcRes.error.message);
    }

    // Legacy fallback before re-running database.sql
    const { data: byPhone } = await sb
      .from('member_accounts')
      .select('*')
      .eq('phone', cleanPhone)
      .maybeSingle();

    if (byPhone) {
      const { data: updated, error: updErr } = await sb
        .from('member_accounts')
        .update({
          email: cleanEmail,
          email_verified: true,
          full_name: byPhone.full_name || cleanName,
        })
        .eq('id', byPhone.id)
        .select()
        .single();
      if (updErr) throw new Error(`เชื่อมต่อบัญชีไม่สำเร็จ: ${updErr.message}`);
      const member = toPublicMember(updated as Record<string, unknown>);
      setMemberSession(member);
      return member;
    }

    const { data: created, error: insErr } = await sb
      .from('member_accounts')
      .insert({
        full_name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        email_verified: true,
        password_hash: randomPass,
        avatar_color: avatarColor,
      })
      .select()
      .single();

    if (insErr) {
      throw new Error(`สร้างบัญชีสมาชิกไม่สำเร็จ: ${insErr.message}`);
    }

    const member = toPublicMember(created as Record<string, unknown>);
    setMemberSession(member);
    void recordAuditLog({
      category: 'member',
      action: 'member_registered_google',
      actor: member.full_name,
      targetRef: member.phone,
      summary: `สมัครสมาชิกด้วย Google: ${member.full_name} (${member.email})`,
    });
    return member;
  }

  throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase');
}

/**
 * Step 1 of Free Member Password Reset: sends an Email OTP via Supabase Auth
 * using an isolated ephemeral client (never disturbs owner /admin session).
 */
export async function sendMemberPasswordResetOtp(emailInput: string): Promise<void> {
  const cleanEmail = emailInput.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    throw new Error('กรุณากรอกอีเมลที่ใช้สมัครสมาชิกให้ถูกต้อง');
  }

  if (!isSupabaseConfigured()) {
    const localList = readLocalMembers();
    const exists = localList.some((m) => m.email.toLowerCase() === cleanEmail);
    if (!exists) {
      throw new Error('ไม่พบบัญชีสมาชิกที่ใช้อีเมลนี้ในโหมดทดสอบ');
    }
    return;
  }

  const sb = getEphemeralAuthClient();
  const { error } = await sb.auth.signInWithOtp({
    email: cleanEmail,
    options: { shouldCreateUser: true },
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes('rate limit') || msg.includes('429')) {
      throw new Error(
        'ระบบส่งอีเมลฟรีของ Supabase ถึงโควตาชั่วคราว (2 ฉบับ/ชม.) แนะนำเข้าสู่ระบบด้วยปุ่ม Google ด้านบนแทน หรือรอสักครู่ครับ',
      );
    }
    throw new Error(`ส่งรหัส OTP ไม่สำเร็จ: ${error.message}`);
  }
}

/**
 * Step 2 of Free Member Password Reset: verifies the Email OTP and invokes
 * `member_reset_password_by_email` RPC to update the member's password securely.
 */
export async function completeMemberPasswordResetWithOtp(
  emailInput: string,
  otpCode: string,
  newPassword: string,
): Promise<MemberAccount> {
  const cleanEmail = emailInput.trim().toLowerCase();
  const token = otpCode.replace(/\s+/g, '').trim();
  const cleanPass = newPassword.trim();

  if (!isValidEmail(cleanEmail)) {
    throw new Error('กรุณากรอกอีเมลให้ถูกต้อง');
  }
  if (token.length < 6) {
    throw new Error('กรุณากรอกรหัส OTP 6 หลักจากอีเมลให้ครบถ้วน');
  }
  if (cleanPass.length < 4) {
    throw new Error('กรุณาตั้งรหัสผ่านใหม่อย่างน้อย 4 ตัวอักษร');
  }

  if (!isSupabaseConfigured()) {
    const localList = readLocalMembers();
    const idx = localList.findIndex((m) => m.email.toLowerCase() === cleanEmail);
    if (idx < 0) throw new Error('ไม่พบบัญชีสมาชิกที่ใช้อีเมลนี้');
    localList[idx] = {
      ...localList[idx],
      password_hash: hashMemberPassword(localList[idx].phone, cleanPass),
      email_verified: true,
    };
    writeLocalMembers(localList);
    const pub = toPublicMember(localList[idx] as unknown as Record<string, unknown>);
    setMemberSession(pub);
    return pub;
  }

  const sb = getEphemeralAuthClient();
  let verified = false;
  let lastErr: string | null = null;

  for (const otpType of ['email', 'magiclink', 'signup'] as const) {
    const { data, error } = await sb.auth.verifyOtp({
      email: cleanEmail,
      token,
      type: otpType,
    });
    if (!error && data.session) {
      verified = true;
      break;
    }
    if (error) lastErr = error.message;
  }

  if (!verified) {
    throw new Error(
      lastErr?.toLowerCase().includes('expired')
        ? 'รหัส OTP หมดอายุแล้ว กรุณากดส่งรหัสใหม่อีกครั้ง'
        : 'รหัส OTP ไม่ถูกต้อง กรุณาตรวจสอบตัวเลข 6 หลักจากอีเมลล่าสุด',
    );
  }

  const { data: updated, error: rpcErr } = await sb.rpc('member_reset_password_by_email', {
    p_new_password: cleanPass,
  });

  await sb.auth.signOut().catch(() => {});

  if (rpcErr || !updated) {
    if (rpcErr && String(rpcErr.message ?? '').includes('member_reset_password_by_email')) {
      throw new Error('กรุณาให้เจ้าของร้านรัน SQL อัปเกรด Section 18 ก่อนใช้งานรีเซ็ตรหัสผ่าน หรือใช้ปุ่มเข้าสู่ระบบด้วย Google แทน');
    }
    throw new Error(rpcErr?.message || 'รีเซ็ตรหัสผ่านไม่สำเร็จ กรุณาตรวจสอบว่าอีเมลนี้สมัครสมาชิกไว้แล้ว');
  }

  const member = toPublicMember(updated as Record<string, unknown>);
  setMemberSession(member);
  void recordAuditLog({
    category: 'security',
    action: 'member_password_reset',
    actor: member.full_name,
    targetRef: member.phone,
    summary: `สมาชิกรีเซ็ตรหัสผ่านผ่าน Email OTP (${member.email})`,
  });
  return member;
}
