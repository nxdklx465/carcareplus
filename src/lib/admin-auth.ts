'use client';

import type { User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import type { AdminSessionInfo } from '@/types/booking';

// Stored as SHA-256 hash so the owner's email address is never exposed in client-side JS or UI
const OWNER_EMAIL_SHA256 = '28a24c27af18bc03d542b183cc0488e1c8ed06e6d68402a9a67a21a977ccdac7';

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

export function isAllowedOwnerEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return sha256Hex(normalized) === OWNER_EMAIL_SHA256;
}

export function isVerifiedOwnerUser(user: User | null | undefined): boolean {
  if (!user?.email) return false;
  const emailMatches = isAllowedOwnerEmail(user.email);
  const confirmed = Boolean(user.email_confirmed_at || user.confirmed_at);
  return emailMatches && confirmed;
}

export function getAdminRedirectUrl(): string {
  if (typeof window === 'undefined') return '';
  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
  return `${window.location.origin}${basePath}/admin/`;
}

export async function resolveAdminSessionFromUser(
  user: User | null | undefined,
): Promise<AdminSessionInfo | null> {
  if (!user?.email) return null;
  const confirmed = Boolean(user.email_confirmed_at || user.confirmed_at);
  if (!confirmed) return null;

  if (isAllowedOwnerEmail(user.email)) {
    return { role: 'owner', name: 'เจ้าของร้าน', email: user.email.toLowerCase() };
  }

  if (!isSupabaseConfigured()) return null;
  try {
    const sb = getSupabaseClient();
    const { data, error } = await sb.rpc('get_admin_access_role');
    if (!error && data && typeof data === 'object') {
      const rec = data as { role?: string; name?: string; email?: string };
      if (rec.role === 'owner' || rec.role === 'staff') {
        return {
          role: rec.role,
          name: String(rec.name ?? (rec.role === 'owner' ? 'เจ้าของร้าน' : 'พนักงาน')),
          email: String(rec.email ?? user.email).toLowerCase(),
        };
      }
    }
  } catch {
    // Fallback when Section 18 SQL hasn't been applied yet
  }
  return null;
}

export async function getAdminSessionInfo(): Promise<AdminSessionInfo | null> {
  if (!isSupabaseConfigured()) return null;
  const sb = getSupabaseClient();
  const { data, error } = await sb.auth.getSession();
  if (error || !data.session?.user) return null;

  const info = await resolveAdminSessionFromUser(data.session.user);
  if (!info) {
    await sb.auth.signOut().catch(() => {});
    return null;
  }
  return info;
}

export function subscribeAdminAuth(
  onSessionChange: (info: AdminSessionInfo | null) => void,
): () => void {
  if (!isSupabaseConfigured()) return () => {};
  const sb = getSupabaseClient();
  const {
    data: { subscription },
  } = sb.auth.onAuthStateChange((_event, session) => {
    const user = session?.user ?? null;
    if (!user) {
      onSessionChange(null);
      return;
    }
    void resolveAdminSessionFromUser(user).then((info) => {
      if (info) {
        onSessionChange(info);
      } else {
        void sb.auth.signOut().catch(() => {});
        onSessionChange(null);
      }
    });
  });
  return () => subscription.unsubscribe();
}

export async function getVerifiedOwnerUser(): Promise<User | null> {
  if (!isSupabaseConfigured()) return null;
  const sb = getSupabaseClient();
  const { data, error } = await sb.auth.getSession();
  if (error || !data.session?.user) return null;

  const user = data.session.user;
  if (!isVerifiedOwnerUser(user)) {
    const info = await resolveAdminSessionFromUser(user);
    if (info) return user;
    await sb.auth.signOut().catch(() => {});
    return null;
  }
  return user;
}

export function subscribeOwnerAuth(onUserChange: (user: User | null) => void): () => void {
  if (!isSupabaseConfigured()) return () => {};
  const sb = getSupabaseClient();
  const {
    data: { subscription },
  } = sb.auth.onAuthStateChange((_event, session) => {
    const user = session?.user ?? null;
    if (user && isVerifiedOwnerUser(user)) {
      onUserChange(user);
    } else {
      if (user && !isAllowedOwnerEmail(user.email ?? '')) {
        void sb.auth.signOut();
      }
      onUserChange(null);
    }
  });
  return () => subscription.unsubscribe();
}

export async function sendOwnerEmailOtp(emailInput: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth จึงไม่สามารถส่งอีเมลยืนยันได้');
  }
  const email = emailInput.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new Error('กรุณากรอกอีเมลให้ถูกต้อง');
  }

  const sb = getSupabaseClient();
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: getAdminRedirectUrl(),
    },
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes('rate limit') || msg.includes('429')) {
      throw new Error(
        'ระบบส่งอีเมลฟรีของ Supabase เต็มโควตาชั่วคราว (จำกัด 2 ฉบับ/ชั่วโมง) แนะนำให้เข้าสู่ระบบด้วยแท็บ "รหัสผ่าน" แทน หรือตั้งค่า Custom SMTP ใน Supabase ครับ',
      );
    }
    throw new Error(error.message);
  }
}

export async function verifyOwnerEmailOtp(emailInput: string, tokenInput: string): Promise<User> {
  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth');
  }
  const email = emailInput.trim().toLowerCase();
  const token = tokenInput.replace(/\s+/g, '').trim();

  if (!email || !email.includes('@')) {
    throw new Error('กรุณากรอกอีเมลให้ถูกต้อง');
  }
  if (token.length < 6) {
    throw new Error('กรุณากรอกรหัสยืนยันจากอีเมลให้ครบถ้วน');
  }

  const sb = getSupabaseClient();
  let lastError: string | null = null;
  for (const otpType of ['email', 'magiclink', 'signup'] as const) {
    const { data, error } = await sb.auth.verifyOtp({
      email,
      token,
      type: otpType,
    });
    if (!error && data.user) {
      const info = await resolveAdminSessionFromUser(data.user);
      if (info) return data.user;
      await sb.auth.signOut().catch(() => {});
      throw new Error('อีเมลนี้ไม่ได้รับอนุญาตให้เข้าจัดการร้าน (กรุณาให้เจ้าของร้านเพิ่มสิทธิ์พนักงานก่อน)');
    }
    if (error) lastError = error.message;
  }

  throw new Error(
    lastError?.toLowerCase().includes('expired')
      ? 'รหัสยืนยันหมดอายุแล้ว กรุณากดส่งรหัสเข้าอีเมลใหม่อีกครั้ง'
      : 'รหัสยืนยันไม่ถูกต้อง กรุณาตรวจสอบจากอีเมลล่าสุดหรือกดลิงก์ยืนยันในอีเมล',
  );
}

export async function signInOwnerWithPassword(
  emailInput: string,
  passwordInput: string,
): Promise<User> {
  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth');
  }
  const email = emailInput.trim().toLowerCase();
  const password = passwordInput.trim();

  if (!email || !email.includes('@')) {
    throw new Error('กรุณากรอกอีเมลให้ถูกต้อง');
  }
  if (password.length < 6) {
    throw new Error('กรุณากรอกรหัสผ่านอย่างน้อย 6 ตัวอักษร');
  }

  const sb = getSupabaseClient();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.message.toLowerCase().includes('email not confirmed')) {
      throw new Error('อีเมลนี้ยังไม่ได้กดยืนยัน กรุณาตรวจสอบกล่องจดหมายและกดยืนยันอีเมลก่อน');
    }
    throw new Error('รหัสผ่านไม่ถูกต้อง หรือยังไม่ได้ตั้งรหัสผ่าน (กรุณาเข้าสู่ระบบด้วยลิงก์/รหัสทางอีเมลก่อน)');
  }
  if (!data.user) {
    await sb.auth.signOut().catch(() => {});
    throw new Error('บัญชีนี้ยังไม่ได้รับการยืนยันอีเมล หรือไม่มีสิทธิ์เข้าจัดการร้าน');
  }
  const info = await resolveAdminSessionFromUser(data.user);
  if (!info) {
    await sb.auth.signOut().catch(() => {});
    throw new Error('อีเมลนี้ไม่มีสิทธิ์เจ้าของร้านหรือพนักงานที่ได้รับอนุญาต');
  }
  return data.user;
}

export async function updateOwnerPassword(newPassword: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth');
  }
  if (newPassword.trim().length < 6) {
    throw new Error('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
  }
  const sb = getSupabaseClient();
  const user = await getVerifiedOwnerUser();
  if (!user) {
    throw new Error('เซสชันเจ้าของร้านหมดอายุ กรุณาเข้าสู่ระบบใหม่');
  }
  const { error } = await sb.auth.updateUser({ password: newPassword.trim() });
  if (error) throw new Error(error.message);
}

export async function sendOwnerPasswordResetEmail(emailInput: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth');
  }
  const email = emailInput.trim().toLowerCase();
  if (!isAllowedOwnerEmail(email)) {
    throw new Error('อีเมลนี้ไม่ได้รับอนุญาตให้เข้าจัดการร้าน');
  }
  const sb = getSupabaseClient();
  const { error } = await sb.auth.resetPasswordForEmail(email, {
    redirectTo: getAdminRedirectUrl(),
  });
  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes('rate limit') || msg.includes('429')) {
      throw new Error(
        'ระบบส่งอีเมลฟรีของ Supabase เต็มโควตาชั่วคราว (จำกัด 2 ฉบับ/ชั่วโมง) กรุณาตั้งรหัสผ่านในหน้า Supabase Auth Users หรือรอประมาณ 1 ชั่วโมงครับ',
      );
    }
    throw new Error(error.message);
  }
}

export async function signInOwnerWithGoogle(): Promise<void> {
  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth จึงไม่สามารถเข้าสู่ระบบด้วย Google ได้');
  }
  const sb = getSupabaseClient();
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: getAdminRedirectUrl(),
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) {
    throw new Error(`เข้าสู่ระบบด้วย Google ไม่สำเร็จ: ${error.message}`);
  }
}

export async function signOutOwner(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const sb = getSupabaseClient();
  await sb.auth.signOut().catch(() => {});
}
